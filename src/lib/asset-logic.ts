/**
 * Central business rules for Maxpreci AssetHub.
 * Every mutating function takes an Actor resolved from the verified server session.
 * Never pass a role or user ID from the browser.
 */
import { AssetStatus, MaintenanceStatus, Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { hashPassword } from "@/lib/password";

export type Actor = { id: string; role: Role; active?: boolean };

export const ASSET_CONDITIONS = ["Excellent", "Good", "Fair", "Damaged"] as const;

export class BusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BusinessRuleError";
  }
}

/* ------------------------------------------------------------------ */
/* Validation schemas                                                  */
/* ------------------------------------------------------------------ */

const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(max).optional(),
  );
const optionalDate = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.coerce.date().optional(),
);
const optionalMoney = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.coerce.number().nonnegative().max(1_000_000_000).optional(),
);

const assetInput = z.object({
  name: z.string().trim().min(2, "Asset name must be at least 2 characters.").max(120),
  category: z.string().trim().min(2, "Category is required.").max(80),
  brand: optionalText(80),
  model: optionalText(80),
  serialNumber: optionalText(100),
  location: z.string().trim().min(2, "Location is required.").max(120),
  purchaseDate: optionalDate,
  purchaseCost: optionalMoney,
  notes: optionalText(2000),
});

const employeeInput = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(120),
  department: z.string().trim().min(2, "Department is required.").max(100),
  email: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().email("Enter a valid email address.").optional(),
  ),
  location: optionalText(120),
});

const conditionEnum = z.enum(ASSET_CONDITIONS);

const assignInput = z.object({
  assetId: z.string().min(1, "Choose an asset."),
  employeeId: z.string().min(1, "Choose an employee."),
  issueCondition: conditionEnum.default("Good"),
  issueNote: optionalText(1000),
});

const returnInput = z
  .object({
    assignmentId: z.string().min(1),
    returnCondition: conditionEnum.default("Good"),
    returnNote: optionalText(1000),
    sendToRepair: z.boolean().default(false),
    faultDescription: optionalText(1000),
    vendor: optionalText(120),
    cost: optionalMoney,
  })
  .superRefine((val, ctx) => {
    if (val.sendToRepair && (!val.faultDescription || val.faultDescription.trim().length < 2)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["faultDescription"], message: "Describe the fault to send the asset for repair." });
    }
  });

const repairInput = z.object({
  assetId: z.string().min(1, "Choose an asset."),
  description: z.string().trim().min(2, "Describe the fault.").max(1000),
  vendor: optionalText(120),
  cost: optionalMoney,
});

const repairCompleteInput = z.object({
  maintenanceId: z.string().min(1),
  outcome: z.enum(["IN_STOCK", "RETIRED"]),
  resolutionNote: z.string().trim().min(2, "Add a short resolution note.").max(1000),
  cost: optionalMoney,
});

const statusInput = z.object({
  assetId: z.string().min(1),
  status: z.string().min(1).transform((s) => s as AssetStatus),
  note: optionalText(500),
});

const userCreateInput = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username may contain letters, numbers, dots, dashes and underscores."),
  fullName: optionalText(120),
  password: z.string().min(8, "Password must be at least 8 characters.").max(200),
  role: z.enum(["ADMIN", "ASSISTANT", "EMPLOYEE"]),
  employeeId: optionalText(60),
});

const userUpdateInput = z.object({
  userId: z.string().min(1),
  role: z.enum(["ADMIN", "ASSISTANT", "EMPLOYEE"]),
  active: z.boolean(),
  password: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().min(8, "New password must be at least 8 characters.").max(200).optional(),
  ),
});

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function isActive(actor: Actor) {
  return actor.active !== false;
}
function requireActiveActor(actor: Actor) {
  if (!isActive(actor)) throw new BusinessRuleError("Your account is inactive.");
}
function requireAdmin(actor: Actor) {
  requireActiveActor(actor);
  if (actor.role !== Role.ADMIN) throw new BusinessRuleError("Administrator permission required.");
}
function requireStaffActor(actor: Actor) {
  requireActiveActor(actor);
  if (actor.role === Role.EMPLOYEE) throw new BusinessRuleError("Staff permission required.");
}

export async function getPolicy() {
  return prisma.policy.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

async function assertCanAssign(actor: Actor) {
  requireActiveActor(actor);
  if (actor.role === Role.ADMIN) return;
  if (actor.role === Role.ASSISTANT) {
    const policy = await getPolicy();
    if (policy.assistantCanAssign) return;
    throw new BusinessRuleError("Your role does not have delegated permission to assign or return assets.");
  }
  throw new BusinessRuleError("You do not have permission to assign or return assets.");
}

async function assertCanMaintain(actor: Actor) {
  requireActiveActor(actor);
  if (actor.role === Role.ADMIN) return;
  if (actor.role === Role.ASSISTANT) {
    const policy = await getPolicy();
    if (policy.assistantCanRecordMaintenance) return;
    throw new BusinessRuleError("Your role does not have permission to record maintenance.");
  }
  throw new BusinessRuleError("You do not have permission to record maintenance.");
}

function code(prefix: string, n: number) {
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

function isRetryableTxError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2034") return true;
    if (e.code === "P2002") {
      const target = e.meta?.target;
      const fields = Array.isArray(target) ? (target as string[]) : [];
      return fields.includes("assetCode") || fields.includes("employeeCode");
    }
  }
  return false;
}

/** Serializable transaction with bounded retry for concurrent code generation / writes. */
async function serializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 15000,
      });
    } catch (e) {
      lastError = e;
      if (!isRetryableTxError(e) || attempt === 4) throw e;
      await new Promise((resolve) => setTimeout(resolve, 30 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function audit(
  tx: Prisma.TransactionClient,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  details?: Prisma.InputJsonValue,
) {
  await tx.auditLog.create({ data: { userId: actor.id, action, entityType, entityId, details } });
}

function serialConflictError(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    const target = e.meta?.target;
    const fields = Array.isArray(target) ? (target as string[]) : [];
    if (fields.includes("serialNumber")) throw new BusinessRuleError("That serial number is already registered to another asset.");
    if (fields.includes("assetCode")) throw new BusinessRuleError("Asset code conflict — please retry.");
    if (fields.includes("employeeCode")) throw new BusinessRuleError("Employee code conflict — please retry.");
    if (fields.includes("username")) throw new BusinessRuleError("That username is already taken.");
    if (fields.includes("email")) throw new BusinessRuleError("That email is already in use.");
  }
  throw e;
}

/* ------------------------------------------------------------------ */
/* Employee portal login (created together with the employee record)   */
/* ------------------------------------------------------------------ */

const portalLoginSchema = z.object({
  username: z
    .string()
    .min(3, "Portal username must be at least 3 characters.")
    .max(40, "Portal username must be at most 40 characters.")
    .regex(/^[a-zA-Z0-9._-]+$/, "Portal username may contain letters, numbers, dots, dashes and underscores (no spaces)."),
  password: z.string().min(8, "Portal password must be at least 8 characters.").max(200),
});

/**
 * Returns the portal login supplied with an employee form.
 * Registering an employee requires a portal login (required: true);
 * editing an existing employee may leave both fields blank (returns null).
 */
function parsePortalLogin(raw: unknown, opts: { required?: boolean } = {}): { username: string; password: string } | null {
  const data = (raw ?? {}) as Record<string, unknown>;
  const username = typeof data.portalUsername === "string" ? data.portalUsername.trim() : "";
  const password = typeof data.portalPassword === "string" ? data.portalPassword : "";
  if (!username && !password) {
    if (opts.required) {
      throw new BusinessRuleError(
        "Enter a portal username and temporary password — every new employee must be registered with a portal login.",
      );
    }
    return null;
  }
  if (!username) throw new BusinessRuleError("Enter a portal username for the employee portal login.");
  if (!password) throw new BusinessRuleError("Enter a temporary portal password (at least 8 characters).");
  return portalLoginSchema.parse({ username, password });
}

async function createEmployeePortalLogin(
  tx: Prisma.TransactionClient,
  actor: Actor,
  employee: { id: string; employeeCode: string; fullName: string },
  login: { username: string; password: string },
) {
  const dup = await tx.user.findUnique({ where: { username: login.username }, select: { id: true } });
  if (dup) throw new BusinessRuleError(`The username “${login.username}” is already taken. Choose another portal username.`);
  const user = await tx.user.create({
    data: {
      username: login.username,
      fullName: employee.fullName,
      passwordHash: hashPassword(login.password),
      role: Role.EMPLOYEE,
    },
  });
  await tx.employee.update({ where: { id: employee.id }, data: { userId: user.id } });
  await audit(tx, actor, "USER_CREATED", "User", user.id, {
    username: user.username,
    role: user.role,
    employeeCode: employee.employeeCode,
  });
  return user;
}

/* ------------------------------------------------------------------ */
/* Assets                                                              */
/* ------------------------------------------------------------------ */

export async function createAsset(actor: Actor, raw: unknown) {
  requireAdmin(actor);
  const input = assetInput.parse(raw);
  try {
    return await serializable(async (tx) => {
      if (input.serialNumber) {
        const dup = await tx.asset.findUnique({ where: { serialNumber: input.serialNumber }, select: { assetCode: true } });
        if (dup) throw new BusinessRuleError(`Serial number already exists on asset ${dup.assetCode}.`);
      }
      const latest = await tx.asset.findFirst({
        where: { assetCode: { startsWith: "AST-" } },
        orderBy: { assetCode: "desc" },
        select: { assetCode: true },
      });
      const lastNumber = latest ? Number(latest.assetCode.slice(4)) : 0;
      const assetCode = code("AST", (Number.isFinite(lastNumber) ? lastNumber : 0) + 1);
      const asset = await tx.asset.create({
        data: {
          assetCode,
          name: input.name,
          category: input.category,
          brand: input.brand || null,
          model: input.model || null,
          serialNumber: input.serialNumber || null,
          location: input.location,
          purchaseDate: input.purchaseDate,
          purchaseCost: input.purchaseCost === undefined ? undefined : new Prisma.Decimal(input.purchaseCost),
          notes: input.notes || null,
          status: AssetStatus.IN_STOCK,
        },
      });
      await audit(tx, actor, "ASSET_CREATED", "Asset", asset.id, { assetCode, name: asset.name });
      return asset;
    });
  } catch (e) {
    serialConflictError(e);
  }
}

export async function updateAsset(actor: Actor, assetId: string, raw: unknown) {
  requireAdmin(actor);
  const input = assetInput.parse(raw);
  try {
    return await serializable(async (tx) => {
      const existing = await tx.asset.findUnique({ where: { id: assetId } });
      if (!existing) throw new BusinessRuleError("Asset not found.");
      if (input.serialNumber) {
        const dup = await tx.asset.findFirst({
          where: { serialNumber: input.serialNumber, id: { not: assetId } },
          select: { assetCode: true },
        });
        if (dup) throw new BusinessRuleError(`Serial number already exists on asset ${dup.assetCode}.`);
      }
      const updated = await tx.asset.update({
        where: { id: assetId },
        data: {
          name: input.name,
          category: input.category,
          brand: input.brand || null,
          model: input.model || null,
          serialNumber: input.serialNumber || null,
          location: input.location,
          purchaseDate: input.purchaseDate ?? null,
          purchaseCost: input.purchaseCost === undefined ? null : new Prisma.Decimal(input.purchaseCost),
          notes: input.notes || null,
        },
      });
      await audit(tx, actor, "ASSET_UPDATED", "Asset", assetId, { assetCode: existing.assetCode, name: updated.name });
      return updated;
    });
  } catch (e) {
    serialConflictError(e);
  }
}

export async function listAssets(
  actor: Actor,
  filters: { q?: string; status?: string; category?: string; location?: string } = {},
) {
  requireStaffActor(actor);
  const q = filters.q?.trim();
  const statusValues = Object.values(AssetStatus) as string[];
  const where: Prisma.AssetWhereInput = {
    ...(filters.status && statusValues.includes(filters.status) ? { status: filters.status as AssetStatus } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.location ? { location: filters.location } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { assetCode: { contains: q, mode: "insensitive" } },
            { serialNumber: { contains: q, mode: "insensitive" } },
            { brand: { contains: q, mode: "insensitive" } },
            { model: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [assets, categories, locations] = await Promise.all([
    prisma.asset.findMany({
      where,
      orderBy: { assetCode: "asc" },
      include: { assignments: { where: { returnedAt: null }, take: 1, include: { employee: { select: { fullName: true, employeeCode: true } } } } },
    }),
    prisma.asset.findMany({ distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
    prisma.asset.findMany({ distinct: ["location"], select: { location: true }, orderBy: { location: "asc" } }),
  ]);
  return { assets, categories: categories.map((c) => c.category), locations: locations.map((l) => l.location) };
}

export async function getAsset(actor: Actor, assetId: string) {
  requireStaffActor(actor);
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: {
      assignments: {
        orderBy: { assignedAt: "desc" },
        include: {
          employee: { select: { id: true, fullName: true, employeeCode: true, department: true } },
          issuedBy: { select: { username: true, fullName: true } },
        },
      },
      maintenanceRecords: {
        orderBy: { openedAt: "desc" },
        include: {
          openedBy: { select: { username: true } },
          closedBy: { select: { username: true } },
        },
      },
    },
  });
  if (!asset) return null;
  const assignmentIds = asset.assignments.map((a) => a.id);
  const auditLogs = await prisma.auditLog.findMany({
    where: {
      OR: [
        { entityType: "Asset", entityId: assetId },
        ...(assignmentIds.length ? [{ entityType: "Assignment", entityId: { in: assignmentIds } }] : []),
        ...(asset.maintenanceRecords.length
          ? [{ entityType: "Maintenance", entityId: { in: asset.maintenanceRecords.map((m) => m.id) } }]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 40,
    include: { user: { select: { username: true } } },
  });
  return { asset, auditLogs };
}

export async function listInStockAssets(actor: Actor) {
  requireStaffActor(actor);
  return prisma.asset.findMany({
    where: { status: AssetStatus.IN_STOCK },
    orderBy: { assetCode: "asc" },
    select: { id: true, assetCode: true, name: true, category: true, location: true },
  });
}

/** Manual status changes are restricted to non-assignment lifecycle moves. */
const ALLOWED_STATUS_TRANSITIONS: Record<AssetStatus, AssetStatus[]> = {
  [AssetStatus.IN_STOCK]: [AssetStatus.RETIRED],
  [AssetStatus.ASSIGNED]: [],
  [AssetStatus.UNDER_REPAIR]: [],
  [AssetStatus.RETIRED]: [AssetStatus.DISPOSED],
  [AssetStatus.DISPOSED]: [],
};

export function allowedNextStatuses(current: AssetStatus): AssetStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[current] ?? [];
}

export async function changeAssetStatus(actor: Actor, raw: unknown) {
  requireAdmin(actor);
  const input = statusInput.parse(raw);
  const statusValues = Object.values(AssetStatus) as string[];
  if (!statusValues.includes(input.status)) throw new BusinessRuleError("Invalid asset status.");
  return serializable(async (tx) => {
    const asset = await tx.asset.findUnique({ where: { id: input.assetId } });
    if (!asset) throw new BusinessRuleError("Asset not found.");
    if (asset.status === input.status) throw new BusinessRuleError(`Asset is already ${input.status.replaceAll("_", " ").toLowerCase()}.`);
    const active = await tx.assignment.findFirst({ where: { assetId: asset.id, returnedAt: null } });
    if (active) throw new BusinessRuleError("Return the asset through the assignment workflow before changing its status.");
    const allowed = ALLOWED_STATUS_TRANSITIONS[asset.status];
    if (!allowed.includes(input.status)) {
      if (input.status === AssetStatus.ASSIGNED) throw new BusinessRuleError("Use the assignment workflow to assign an asset.");
      if (input.status === AssetStatus.UNDER_REPAIR) throw new BusinessRuleError("Use “Send for repair” to move an asset into repair.");
      if (asset.status === AssetStatus.UNDER_REPAIR) throw new BusinessRuleError("Complete the open maintenance record to release this asset from repair.");
      const options = allowed.length ? allowed.map((s) => s.replaceAll("_", " ").toLowerCase()).join(", ") : "none";
      throw new BusinessRuleError(`Cannot change status from ${asset.status.replaceAll("_", " ").toLowerCase()} to ${input.status.replaceAll("_", " ").toLowerCase()}. Allowed next: ${options}.`);
    }
    const updated = await tx.asset.update({ where: { id: asset.id }, data: { status: input.status } });
    await audit(tx, actor, "ASSET_STATUS_CHANGED", "Asset", asset.id, {
      assetCode: asset.assetCode,
      from: asset.status,
      to: input.status,
      note: input.note ?? null,
    });
    return updated;
  });
}

/* ------------------------------------------------------------------ */
/* Employees                                                           */
/* ------------------------------------------------------------------ */

export async function createEmployee(actor: Actor, raw: unknown) {
  requireAdmin(actor);
  const input = employeeInput.parse(raw);
  const portalLogin = parsePortalLogin(raw, { required: true });
  try {
    return await serializable(async (tx) => {
      const latest = await tx.employee.findFirst({
        where: { employeeCode: { startsWith: "EMP-" } },
        orderBy: { employeeCode: "desc" },
        select: { employeeCode: true },
      });
      const lastNumber = latest ? Number(latest.employeeCode.slice(4)) : 0;
      const employeeCode = code("EMP", (Number.isFinite(lastNumber) ? lastNumber : 0) + 1);
      const employee = await tx.employee.create({
        data: {
          employeeCode,
          fullName: input.fullName,
          department: input.department,
          email: input.email || null,
          location: input.location || null,
        },
      });
      await audit(tx, actor, "EMPLOYEE_CREATED", "Employee", employee.id, {
        employeeCode,
        fullName: employee.fullName,
        department: employee.department,
      });
      if (portalLogin) {
        await createEmployeePortalLogin(tx, actor, employee, portalLogin);
      }
      return employee;
    });
  } catch (e) {
    serialConflictError(e);
  }
}

export async function updateEmployee(actor: Actor, employeeId: string, raw: unknown) {
  requireAdmin(actor);
  const data = raw as Record<string, unknown>;
  const input = employeeInput.parse(raw);
  const active = data.active === true;
  const portalLogin = parsePortalLogin(raw);
  return serializable(async (tx) => {
    const existing = await tx.employee.findUnique({ where: { id: employeeId } });
    if (!existing) throw new BusinessRuleError("Employee not found.");
    if (portalLogin) {
      if (existing.userId) {
        throw new BusinessRuleError("This employee already has a portal login. Change its password in Administration → User accounts.");
      }
      if (!active) throw new BusinessRuleError("Reactivate the employee before creating a portal login.");
    }
    if (existing.active && !active) {
      const open = await tx.assignment.count({ where: { employeeId, returnedAt: null } });
      if (open > 0) throw new BusinessRuleError("Return this employee's open assets before marking them inactive.");
    }
    if (input.email) {
      const dup = await tx.employee.findFirst({ where: { email: input.email, id: { not: employeeId } }, select: { employeeCode: true } });
      if (dup) throw new BusinessRuleError(`Email is already used by employee ${dup.employeeCode}.`);
    }
    const updated = await tx.employee.update({
      where: { id: employeeId },
      data: {
        fullName: input.fullName,
        department: input.department,
        email: input.email || null,
        location: input.location || null,
        active,
      },
    });
    await audit(tx, actor, "EMPLOYEE_UPDATED", "Employee", employeeId, {
      employeeCode: existing.employeeCode,
      active,
      fullName: updated.fullName,
    });
    if (portalLogin) {
      await createEmployeePortalLogin(tx, actor, updated, portalLogin);
    }
    return updated;
  });
}

export async function listEmployees(actor: Actor) {
  requireStaffActor(actor);
  return prisma.employee.findMany({
    orderBy: { employeeCode: "asc" },
    include: {
      assignments: { where: { returnedAt: null }, include: { asset: { select: { assetCode: true, name: true, category: true } } } },
      user: { select: { username: true, role: true } },
    },
  });
}

export async function getEmployee(actor: Actor, employeeId: string) {
  requireStaffActor(actor);
  return prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      user: { select: { username: true, role: true, active: true } },
      assignments: {
        orderBy: { assignedAt: "desc" },
        include: { asset: { select: { id: true, assetCode: true, name: true, category: true, status: true } } },
      },
    },
  });
}

export async function listActiveEmployees(actor: Actor) {
  requireStaffActor(actor);
  return prisma.employee.findMany({
    where: { active: true },
    orderBy: { fullName: "asc" },
    select: { id: true, employeeCode: true, fullName: true, department: true },
  });
}

/* ------------------------------------------------------------------ */
/* Assignments                                                         */
/* ------------------------------------------------------------------ */

export async function assignAsset(actor: Actor, raw: unknown) {
  await assertCanAssign(actor);
  const input = assignInput.parse(raw);
  return serializable(async (tx) => {
    const asset = await tx.asset.findUnique({ where: { id: input.assetId } });
    if (!asset) throw new BusinessRuleError("Asset not found.");
    if (asset.status !== AssetStatus.IN_STOCK) {
      throw new BusinessRuleError(`Only an in-stock asset can be assigned (this asset is ${asset.status.replaceAll("_", " ").toLowerCase()}).`);
    }
    const employee = await tx.employee.findUnique({ where: { id: input.employeeId } });
    if (!employee || !employee.active) throw new BusinessRuleError("Choose an active employee.");
    const openAssignment = await tx.assignment.findFirst({ where: { assetId: asset.id, returnedAt: null } });
    if (openAssignment) throw new BusinessRuleError("This asset already has an active assignment.");
    const assignment = await tx.assignment.create({
      data: {
        assetId: asset.id,
        employeeId: employee.id,
        issuedById: actor.id,
        issueCondition: input.issueCondition,
        issueNote: input.issueNote || null,
      },
    });
    await tx.asset.update({ where: { id: asset.id }, data: { status: AssetStatus.ASSIGNED } });
    await audit(tx, actor, "ASSET_ASSIGNED", "Assignment", assignment.id, {
      assetCode: asset.assetCode,
      employeeCode: employee.employeeCode,
      issueCondition: input.issueCondition,
    });
    return assignment;
  });
}

export async function returnAsset(actor: Actor, raw: unknown) {
  await assertCanAssign(actor);
  const input = returnInput.parse(raw);
  return serializable(async (tx) => {
    const assignment = await tx.assignment.findUnique({
      where: { id: input.assignmentId },
      include: { asset: true, employee: { select: { employeeCode: true } } },
    });
    if (!assignment) throw new BusinessRuleError("Assignment not found.");
    if (assignment.returnedAt) throw new BusinessRuleError("This asset has already been returned.");
    if (assignment.asset.status !== AssetStatus.ASSIGNED) {
      throw new BusinessRuleError("This asset is not currently in the assigned state; refresh and check its history.");
    }
    const now = new Date();
    const updated = await tx.assignment.update({
      where: { id: assignment.id },
      data: {
        returnedAt: now,
        returnCondition: input.returnCondition,
        returnNote: input.returnNote || null,
      },
    });
    if (input.sendToRepair) {
      await tx.asset.update({ where: { id: assignment.assetId }, data: { status: AssetStatus.UNDER_REPAIR } });
      await tx.maintenanceRecord.create({
        data: {
          assetId: assignment.assetId,
          openedById: actor.id,
          description: input.faultDescription!,
          vendor: input.vendor || null,
          cost: input.cost === undefined ? null : new Prisma.Decimal(input.cost),
        },
      });
    } else {
      await tx.asset.update({ where: { id: assignment.assetId }, data: { status: AssetStatus.IN_STOCK } });
    }
    await audit(tx, actor, "ASSET_RETURNED", "Assignment", assignment.id, {
      assetCode: assignment.asset.assetCode,
      employeeCode: assignment.employee.employeeCode,
      returnCondition: input.returnCondition,
      sendToRepair: input.sendToRepair,
      returnNote: input.returnNote ?? null,
      ...(input.sendToRepair ? { faultDescription: input.faultDescription ?? null } : {}),
    });
    return updated;
  });
}

/** Employee self-service: request a return for one of their own open assignments. */
export async function requestReturn(actor: Actor, assignmentId: string, note = "") {
  requireActiveActor(actor);
  const trimmed = note.trim();
  if (trimmed.length > 1000) throw new BusinessRuleError("Return note must be 1000 characters or fewer.");
  const employee = await prisma.employee.findUnique({ where: { userId: actor.id } });
  if (!employee) throw new BusinessRuleError("Your account is not linked to an employee record.");
  const assignment = await prisma.assignment.findFirst({
    where: { id: assignmentId, employeeId: employee.id },
    include: { asset: true },
  });
  if (!assignment) throw new BusinessRuleError("Assignment not found.");
  if (assignment.returnedAt) throw new BusinessRuleError("This asset has already been returned.");
  if (assignment.returnRequestedAt) throw new BusinessRuleError("A return request is already pending for this asset.");
  const updated = await prisma.assignment.update({
    where: { id: assignment.id },
    data: { returnRequestedAt: new Date(), returnRequestNote: trimmed || null },
  });
  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      action: "ASSET_RETURN_REQUESTED",
      entityType: "Assignment",
      entityId: assignment.id,
      details: { assetCode: assignment.asset.assetCode, employeeCode: employee.employeeCode, note: trimmed || null },
    },
  });
  return updated;
}

export async function listActiveAssignments(actor: Actor) {
  requireStaffActor(actor);
  return prisma.assignment.findMany({
    where: { returnedAt: null },
    orderBy: { assignedAt: "asc" },
    include: {
      asset: { select: { id: true, assetCode: true, name: true, category: true, status: true, location: true } },
      employee: { select: { id: true, fullName: true, employeeCode: true, department: true } },
      issuedBy: { select: { username: true } },
    },
  });
}

export async function listAssignmentHistory(actor: Actor) {
  requireStaffActor(actor);
  return prisma.assignment.findMany({
    where: { returnedAt: { not: null } },
    orderBy: { returnedAt: "desc" },
    take: 100,
    include: {
      asset: { select: { id: true, assetCode: true, name: true } },
      employee: { select: { fullName: true, employeeCode: true, department: true } },
      issuedBy: { select: { username: true } },
    },
  });
}

/** Employee portal: own assignments only. */
export async function listMyAssignments(actor: Actor) {
  requireActiveActor(actor);
  const employee = await prisma.employee.findUnique({
    where: { userId: actor.id },
    include: {
      assignments: {
        orderBy: { assignedAt: "desc" },
        include: {
          asset: { select: { assetCode: true, name: true, category: true, brand: true, model: true, location: true, status: true } },
          issuedBy: { select: { username: true } },
        },
      },
    },
  });
  return employee;
}

/* ------------------------------------------------------------------ */
/* Maintenance                                                         */
/* ------------------------------------------------------------------ */

export async function sendForRepair(actor: Actor, raw: unknown) {
  await assertCanMaintain(actor);
  const input = repairInput.parse(raw);
  return serializable(async (tx) => {
    const asset = await tx.asset.findUnique({ where: { id: input.assetId } });
    if (!asset) throw new BusinessRuleError("Asset not found.");
    const active = await tx.assignment.findFirst({ where: { assetId: asset.id, returnedAt: null } });
    if (active || asset.status === AssetStatus.ASSIGNED) {
      throw new BusinessRuleError("Return the asset through the assignment workflow (choose “send for repair” on return) before sending it for repair.");
    }
    if (asset.status === AssetStatus.UNDER_REPAIR) throw new BusinessRuleError("This asset is already under repair.");
    if (asset.status !== AssetStatus.IN_STOCK) {
      throw new BusinessRuleError("Only an in-stock asset can be sent for repair.");
    }
    const open = await tx.maintenanceRecord.findFirst({ where: { assetId: asset.id, status: MaintenanceStatus.OPEN } });
    if (open) throw new BusinessRuleError("An open maintenance record already exists for this asset.");
    const record = await tx.maintenanceRecord.create({
      data: {
        assetId: asset.id,
        openedById: actor.id,
        description: input.description,
        vendor: input.vendor || null,
        cost: input.cost === undefined ? null : new Prisma.Decimal(input.cost),
      },
    });
    await tx.asset.update({ where: { id: asset.id }, data: { status: AssetStatus.UNDER_REPAIR } });
    await audit(tx, actor, "ASSET_SENT_FOR_REPAIR", "Maintenance", record.id, {
      assetId: asset.id,
      assetCode: asset.assetCode,
      description: input.description,
    });
    return record;
  });
}

export async function completeMaintenance(actor: Actor, raw: unknown) {
  await assertCanMaintain(actor);
  const input = repairCompleteInput.parse(raw);
  return serializable(async (tx) => {
    const record = await tx.maintenanceRecord.findUnique({ where: { id: input.maintenanceId }, include: { asset: true } });
    if (!record) throw new BusinessRuleError("Maintenance record not found.");
    if (record.status !== MaintenanceStatus.OPEN) throw new BusinessRuleError("This maintenance record is already closed.");
    if (record.asset.status !== AssetStatus.UNDER_REPAIR) {
      throw new BusinessRuleError("Asset is not in the under-repair state; refresh and check its history.");
    }
    const now = new Date();
    const closed = await tx.maintenanceRecord.update({
      where: { id: record.id },
      data: {
        status: MaintenanceStatus.COMPLETED,
        closedAt: now,
        closedById: actor.id,
        resolutionNote: input.resolutionNote,
        ...(input.cost === undefined ? {} : { cost: new Prisma.Decimal(input.cost) }),
      },
    });
    await tx.asset.update({ where: { id: record.assetId }, data: { status: input.outcome } });
    await audit(tx, actor, "MAINTENANCE_COMPLETED", "Maintenance", record.id, {
      assetId: record.assetId,
      assetCode: record.asset.assetCode,
      outcome: input.outcome,
      resolutionNote: input.resolutionNote,
    });
    return closed;
  });
}

export async function listMaintenance(actor: Actor) {
  requireStaffActor(actor);
  const [open, history] = await Promise.all([
    prisma.maintenanceRecord.findMany({
      where: { status: MaintenanceStatus.OPEN },
      orderBy: { openedAt: "asc" },
      include: {
        asset: { select: { id: true, assetCode: true, name: true, category: true, location: true, status: true } },
        openedBy: { select: { username: true } },
      },
    }),
    prisma.maintenanceRecord.findMany({
      where: { status: { not: MaintenanceStatus.OPEN } },
      orderBy: { closedAt: "desc" },
      take: 50,
      include: {
        asset: { select: { id: true, assetCode: true, name: true } },
        openedBy: { select: { username: true } },
        closedBy: { select: { username: true } },
      },
    }),
  ]);
  return { open, history };
}

/* ------------------------------------------------------------------ */
/* Dashboard / reports / audit                                         */
/* ------------------------------------------------------------------ */

export async function getDashboardSummary(actor: Actor) {
  requireStaffActor(actor);
  const overdueThreshold = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [totalAssets, activeEmployees, openAssignments, openMaintenance, returnRequests, overdueAssignments, byStatus, recentAudit] =
    await Promise.all([
      prisma.asset.count(),
      prisma.employee.count({ where: { active: true } }),
      prisma.assignment.count({ where: { returnedAt: null } }),
      prisma.maintenanceRecord.count({ where: { status: MaintenanceStatus.OPEN } }),
      prisma.assignment.count({ where: { returnedAt: null, returnRequestedAt: { not: null } } }),
      prisma.assignment.count({ where: { returnedAt: null, assignedAt: { lt: overdueThreshold } } }),
      prisma.asset.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { user: { select: { username: true } } },
      }),
    ]);
  const inStock = byStatus.find((x) => x.status === AssetStatus.IN_STOCK)?._count._all ?? 0;
  return { totalAssets, activeEmployees, openAssignments, openMaintenance, returnRequests, overdueAssignments, inStock, byStatus, recentAudit };
}

export async function getReports(actor: Actor) {
  requireStaffActor(actor);
  const [assets, openAssignments] = await Promise.all([
    prisma.asset.findMany({ select: { status: true, category: true, location: true, purchaseCost: true } }),
    prisma.assignment.findMany({
      where: { returnedAt: null },
      include: {
        asset: { select: { id: true, assetCode: true, name: true } },
        employee: { select: { fullName: true, employeeCode: true, department: true } },
        issuedBy: { select: { username: true } },
      },
      orderBy: { assignedAt: "asc" },
    }),
  ]);

  type Bucket = { key: string; total: number; inStock: number; assigned: number; repair: number; retired: number; disposed: number };
  const emptyBucket = (key: string): Bucket => ({ key, total: 0, inStock: 0, assigned: 0, repair: 0, retired: 0, disposed: 0 });
  const bump = (map: Map<string, Bucket>, key: string, status: AssetStatus) => {
    const b = map.get(key) ?? emptyBucket(key);
    b.total += 1;
    if (status === AssetStatus.IN_STOCK) b.inStock += 1;
    else if (status === AssetStatus.ASSIGNED) b.assigned += 1;
    else if (status === AssetStatus.UNDER_REPAIR) b.repair += 1;
    else if (status === AssetStatus.RETIRED) b.retired += 1;
    else if (status === AssetStatus.DISPOSED) b.disposed += 1;
    map.set(key, b);
  };
  const byStatus = new Map<string, Bucket>();
  const byCategory = new Map<string, Bucket>();
  const byLocation = new Map<string, Bucket>();
  for (const a of assets) {
    bump(byStatus, a.status, a.status);
    bump(byCategory, a.category, a.status);
    bump(byLocation, a.location, a.status);
  }
  const byDept = new Map<string, number>();
  for (const asg of openAssignments) {
    byDept.set(asg.employee.department, (byDept.get(asg.employee.department) ?? 0) + 1);
  }
  const overdueThreshold = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const overdue = openAssignments.filter((asg) => asg.assignedAt < overdueThreshold);

  return {
    byStatus: [...byStatus.values()].sort((a, b) => a.key.localeCompare(b.key)),
    byCategory: [...byCategory.values()].sort((a, b) => b.total - a.total || a.key.localeCompare(b.key)),
    byLocation: [...byLocation.values()].sort((a, b) => b.total - a.total || a.key.localeCompare(b.key)),
    byDepartment: [...byDept.entries()].map(([key, total]) => ({ key, total })).sort((a, b) => b.total - a.total),
    assignments: openAssignments,
    overdue,
  };
}

export async function listAuditLogs(actor: Actor, limit = 200) {
  requireStaffActor(actor);
  return prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 500),
    include: { user: { select: { username: true, role: true } } },
  });
}

/* ------------------------------------------------------------------ */
/* Administration                                                      */
/* ------------------------------------------------------------------ */

export async function updatePolicy(
  actor: Actor,
  raw: { assistantCanAssign: boolean; assistantCanRecordMaintenance: boolean },
) {
  requireAdmin(actor);
  const policy = await prisma.policy.upsert({
    where: { id: 1 },
    update: {
      assistantCanAssign: raw.assistantCanAssign === true,
      assistantCanRecordMaintenance: raw.assistantCanRecordMaintenance === true,
    },
    create: {
      id: 1,
      assistantCanAssign: raw.assistantCanAssign === true,
      assistantCanRecordMaintenance: raw.assistantCanRecordMaintenance === true,
    },
  });
  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      action: "POLICY_UPDATED",
      entityType: "Policy",
      entityId: "1",
      details: {
        assistantCanAssign: policy.assistantCanAssign,
        assistantCanRecordMaintenance: policy.assistantCanRecordMaintenance,
      },
    },
  });
  return policy;
}

export async function listUsers(actor: Actor) {
  requireAdmin(actor);
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      active: true,
      createdAt: true,
      employee: { select: { id: true, employeeCode: true, fullName: true } },
    },
  });
  return users;
}

export async function listUnlinkedEmployees(actor: Actor) {
  requireAdmin(actor);
  return prisma.employee.findMany({
    where: { userId: null, active: true },
    orderBy: { fullName: "asc" },
    select: { id: true, employeeCode: true, fullName: true, department: true },
  });
}

export async function createUser(actor: Actor, raw: unknown) {
  requireAdmin(actor);
  const input = userCreateInput.parse(raw);
  try {
    const created = await serializable(async (tx) => {
      const dup = await tx.user.findUnique({ where: { username: input.username }, select: { id: true } });
      if (dup) throw new BusinessRuleError("That username is already taken.");
      let employee: { id: string; employeeCode: string; userId: string | null } | null = null;
      if (input.employeeId) {
        employee = await tx.employee.findUnique({ where: { id: input.employeeId }, select: { id: true, employeeCode: true, userId: true } });

        if (!employee) throw new BusinessRuleError("Selected employee not found.");
        if (employee.userId) throw new BusinessRuleError("That employee already has a linked user account.");
      }
      const user = await tx.user.create({
        data: {
          username: input.username,
          fullName: input.fullName || null,
          passwordHash: hashPassword(input.password),
          role: input.role,
        },
      });
      if (employee) {
        await tx.employee.update({ where: { id: employee.id }, data: { userId: user.id } });
      }
      await audit(tx, actor, "USER_CREATED", "User", user.id, {
        username: user.username,
        role: user.role,
        ...(employee ? { employeeCode: employee.employeeCode } : {}),
      });
      return user;
    });
    return created;
  } catch (e) {
    serialConflictError(e);
  }
}

export async function updateUser(actor: Actor, raw: unknown) {
  requireAdmin(actor);
  const input = userUpdateInput.parse(raw);
  return serializable(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: input.userId } });
    if (!target) throw new BusinessRuleError("User not found.");
    if (target.id === actor.id) {
      if (!input.active) throw new BusinessRuleError("You cannot deactivate your own account.");
      if (input.role !== target.role) throw new BusinessRuleError("You cannot change your own role.");
    }
    if (target.role === Role.ADMIN && (!input.active || input.role !== Role.ADMIN)) {
      const otherAdmins = await tx.user.count({ where: { role: Role.ADMIN, active: true, id: { not: target.id } } });
      if (otherAdmins === 0) throw new BusinessRuleError("At least one active administrator must remain.");
    }
    const updated = await tx.user.update({
      where: { id: target.id },
      data: {
        role: input.role,
        active: input.active,
        ...(input.password ? { passwordHash: hashPassword(input.password) } : {}),
      },
      select: { id: true, username: true, role: true, active: true },
    });
    if (!input.active || input.password) {
      await tx.session.deleteMany({ where: { userId: target.id } });
    }
    await audit(tx, actor, "USER_UPDATED", "User", target.id, {
      username: target.username,
      role: input.role,
      active: input.active,
      passwordReset: Boolean(input.password),
    });
    return updated;
  });
}

/** Lightweight change token for the real-time SSE endpoint. */
export async function getRealtimeRevision(): Promise<string> {
  const rows = await prisma.$queryRaw<{ c: bigint; m: Date | null }[]>`
    SELECT count(*)::bigint AS c, max("createdAt") AS m FROM "AuditLog"
  `;
  const r = rows[0];
  const [assetCount, employeeCount] = await Promise.all([prisma.asset.count(), prisma.employee.count()]);
  return `${r?.c ?? 0}:${r?.m ? r.m.getTime() : 0}:${assetCount}:${employeeCount}`;
}
