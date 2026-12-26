"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { ActionState } from "@/lib/action-types";
import { createSession, destroySession, requireUser } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import {
  BusinessRuleError,
  assignAsset,
  changeAssetStatus,
  completeMaintenance,
  createAsset,
  createEmployee,
  createUser,
  requestReturn,
  returnAsset,
  sendForRepair,
  updateAsset,
  updateEmployee,
  updatePolicy,
  updateUser,
} from "@/lib/asset-logic";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

function toError(e: unknown): string {
  if (e instanceof BusinessRuleError) return e.message;
  if (e instanceof z.ZodError) {
    const issue = e.issues[0];
    if (!issue) return "Invalid input.";
    const path = issue.path.filter((p) => typeof p === "string").join(" ");
    return path ? `${path}: ${issue.message}` : issue.message;
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return "A record with that unique value already exists.";
    if (e.code === "P2034") return "The record changed concurrently. Please retry.";
    if (e.code === "P2025") return "The record no longer exists. Refresh and try again.";
  }
  if (e instanceof Prisma.PrismaClientInitializationError || e instanceof Prisma.PrismaClientUnknownRequestError) {
    return "Database unavailable. Nothing was saved — please try again.";
  }
  console.error("[action error]", e);
  return "Something went wrong. Please try again.";
}

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: toError(e) };
  }
}

async function actor() {
  const user = await requireUser();
  return { id: user.id, role: user.role, active: user.active };
}

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

function refresh() {
  revalidatePath("/", "layout");
}

/* ----------------------------- Auth ----------------------------- */

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const username = str(formData, "username").trim();
  const password = str(formData, "password");
  if (!username || !password) return { error: "Enter your username and password." };
  const user = await prisma.user.findUnique({ where: { username } }).catch(() => null);
  if (!user || !verifyPassword(password, user.passwordHash) || !user.active) {
    return { error: "Invalid username or password." };
  }
  await createSession(user.id);
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

/* ----------------------------- Assets ----------------------------- */

export async function createAssetAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = {
    name: str(fd, "name"),
    category: str(fd, "category"),
    brand: str(fd, "brand"),
    model: str(fd, "model"),
    serialNumber: str(fd, "serialNumber"),
    location: str(fd, "location"),
    purchaseDate: str(fd, "purchaseDate"),
    purchaseCost: str(fd, "purchaseCost"),
    notes: str(fd, "notes"),
  };
  const res = await attempt(async () => createAsset(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  redirect(`/assets/${res.data.id}`);
}

export async function updateAssetAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const assetId = str(fd, "assetId");
  const raw = {
    name: str(fd, "name"),
    category: str(fd, "category"),
    brand: str(fd, "brand"),
    model: str(fd, "model"),
    serialNumber: str(fd, "serialNumber"),
    location: str(fd, "location"),
    purchaseDate: str(fd, "purchaseDate"),
    purchaseCost: str(fd, "purchaseCost"),
    notes: str(fd, "notes"),
  };
  const res = await attempt(async () => updateAsset(await actor(), assetId, raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: "Asset details updated." };
}

export async function changeStatusAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = { assetId: str(fd, "assetId"), status: str(fd, "status"), note: str(fd, "note") };
  const res = await attempt(async () => changeAssetStatus(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: "Asset status updated." };
}

/* ----------------------------- Employees ----------------------------- */

export async function createEmployeeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = {
    fullName: str(fd, "fullName"),
    department: str(fd, "department"),
    email: str(fd, "email"),
    location: str(fd, "location"),
    portalUsername: str(fd, "portalUsername"),
    portalPassword: str(fd, "portalPassword"),
  };
  const res = await attempt(async () => createEmployee(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  redirect(`/employees/${res.data.id}`);
}

export async function updateEmployeeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const employeeId = str(fd, "employeeId");
  const portalUsername = str(fd, "portalUsername").trim();
  const raw = {
    fullName: str(fd, "fullName"),
    department: str(fd, "department"),
    email: str(fd, "email"),
    location: str(fd, "location"),
    active: str(fd, "active") === "true",
    portalUsername,
    portalPassword: str(fd, "portalPassword"),
  };
  const res = await attempt(async () => updateEmployee(await actor(), employeeId, raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return {
    success: portalUsername
      ? `Employee updated. Portal login “${portalUsername}” created — they can now sign in to “My Assets”.`
      : "Employee updated.",
  };
}

/* ----------------------------- Assignments ----------------------------- */

export async function assignAssetAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = {
    assetId: str(fd, "assetId"),
    employeeId: str(fd, "employeeId"),
    issueCondition: str(fd, "issueCondition"),
    issueNote: str(fd, "issueNote"),
  };
  const res = await attempt(async () => assignAsset(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: "Asset assigned and assignment recorded." };
}

export async function returnAssetAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const sendToRepair = str(fd, "sendToRepair") === "on";
  const raw = {
    assignmentId: str(fd, "assignmentId"),
    returnCondition: str(fd, "returnCondition"),
    returnNote: str(fd, "returnNote"),
    sendToRepair,
    faultDescription: str(fd, "faultDescription"),
    vendor: str(fd, "vendor"),
    cost: str(fd, "cost"),
  };
  const res = await attempt(async () => returnAsset(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: sendToRepair ? "Asset returned and sent for repair." : "Asset returned to stock." };
}

export async function requestReturnAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const res = await attempt(async () => {
    const user = await actor();
    await requestReturn(user, str(fd, "assignmentId"), str(fd, "note"));
  });
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: "Return request submitted. IT will confirm the return." };
}

/* ----------------------------- Maintenance ----------------------------- */

export async function sendForRepairAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = {
    assetId: str(fd, "assetId"),
    description: str(fd, "description"),
    vendor: str(fd, "vendor"),
    cost: str(fd, "cost"),
  };
  const res = await attempt(async () => sendForRepair(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: "Asset sent for repair; maintenance record opened." };
}

export async function completeMaintenanceAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = {
    maintenanceId: str(fd, "maintenanceId"),
    outcome: str(fd, "outcome"),
    resolutionNote: str(fd, "resolutionNote"),
    cost: str(fd, "cost"),
  };
  const res = await attempt(async () => completeMaintenance(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: "Maintenance closed and asset status updated." };
}

/* ----------------------------- Administration ----------------------------- */

export async function updatePolicyAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = {
    assistantCanAssign: str(fd, "assistantCanAssign") === "on",
    assistantCanRecordMaintenance: str(fd, "assistantCanRecordMaintenance") === "on",
  };
  const res = await attempt(async () => updatePolicy(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: "Delegated permissions updated." };
}

export async function createUserAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = {
    username: str(fd, "username"),
    fullName: str(fd, "fullName"),
    password: str(fd, "password"),
    role: str(fd, "role"),
    employeeId: str(fd, "employeeId"),
  };
  const res = await attempt(async () => createUser(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: `User “${res.data.username}” created.` };
}

export async function updateUserAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = {
    userId: str(fd, "userId"),
    role: str(fd, "role"),
    active: str(fd, "active") === "true",
    password: str(fd, "password"),
  };
  const res = await attempt(async () => updateUser(await actor(), raw));
  if (!res.ok) return { error: res.error };
  refresh();
  return { success: "User account updated." };
}
