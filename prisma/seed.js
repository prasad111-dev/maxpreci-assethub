/* eslint-disable @typescript-eslint/no-require-imports */
// Seed script: creates login accounts, policy, and optional demo inventory.
// Usage: npm run db:seed  (set ADMIN_PASSWORD to override the default demo password)
const { PrismaClient } = require("@prisma/client");
const { randomBytes, scryptSync } = require("node:crypto");

const prisma = new PrismaClient();

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

async function main() {
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
  const assistantPassword = process.env.ASSISTANT_PASSWORD || "assistant123";
  const employeePassword = process.env.EMPLOYEE_PASSWORD || "employee123";
  const admin = await prisma.user.upsert({
    where: { username: "admin" },
    update: { passwordHash: hashPassword(adminPassword), role: "ADMIN", active: true, fullName: "IT Administrator" },
    create: { username: "admin", fullName: "IT Administrator", passwordHash: hashPassword(adminPassword), role: "ADMIN" },
  });

  const assistant = await prisma.user.upsert({
    where: { username: "assistant" },
    update: { passwordHash: hashPassword(assistantPassword), role: "ASSISTANT", active: true, fullName: "IT Assistant" },
    create: { username: "assistant", fullName: "IT Assistant", passwordHash: hashPassword(assistantPassword), role: "ASSISTANT" },
  });

  await prisma.policy.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  if ((await prisma.asset.count()) === 0) {
    const employeesData = [
      { employeeCode: "EMP-0001", fullName: "Aarav Sharma", department: "IT", email: "aarav@maxpreci.example", location: "Pune HQ" },
      { employeeCode: "EMP-0002", fullName: "Meera Iyer", department: "Finance", email: "meera@maxpreci.example", location: "Pune HQ" },
      { employeeCode: "EMP-0003", fullName: "Rohan Patil", department: "Production", email: "rohan@maxpreci.example", location: "Chakan Plant" },
      { employeeCode: "EMP-0004", fullName: "Sneha Kulkarni", department: "HR", email: "sneha@maxpreci.example", location: "Pune HQ" },
    ];
    const employees = {};
    for (const e of employeesData) employees[e.employeeCode] = await prisma.employee.create({ data: e });

    // Link the demo employee login to EMP-0001 (Aarav Sharma).
    await prisma.user.upsert({
      where: { username: "aarav" },
      update: { passwordHash: hashPassword(employeePassword), role: "EMPLOYEE", active: true, fullName: "Aarav Sharma" },
      create: { username: "aarav", fullName: "Aarav Sharma", passwordHash: hashPassword(employeePassword), role: "EMPLOYEE" },
    }).then((u) => prisma.employee.update({ where: { id: employees["EMP-0001"].id }, data: { userId: u.id } }));

    const assetsData = [
      { assetCode: "AST-0001", name: "Dell Latitude 5540", category: "Laptop", brand: "Dell", model: "Latitude 5540", serialNumber: "DL5540-0001", location: "Pune HQ", status: "ASSIGNED", purchaseCost: "78500.00" },
      { assetCode: "AST-0002", name: "HP EliteBook 840", category: "Laptop", brand: "HP", model: "EliteBook 840", serialNumber: "HPE840-0002", location: "IT Store", status: "IN_STOCK", purchaseCost: "72000.00" },
      { assetCode: "AST-0003", name: "Dell UltraSharp 27", category: "Monitor", brand: "Dell", model: "U2723QE", serialNumber: "DU27-0003", location: "IT Store", status: "IN_STOCK", purchaseCost: "42000.00" },
      { assetCode: "AST-0004", name: "APC Smart-UPS 1500", category: "UPS", brand: "APC", model: "SMT1500", serialNumber: "APC1500-0004", location: "Server Room", status: "UNDER_REPAIR", purchaseCost: "31000.00" },
      { assetCode: "AST-0005", name: "Cisco Catalyst 2960", category: "Network Device", brand: "Cisco", model: "WS-C2960", serialNumber: "CSC2960-0005", location: "Server Room", status: "RETIRED", purchaseCost: "65000.00" },
      { assetCode: "AST-0006", name: "Lenovo ThinkCentre M70", category: "Desktop", brand: "Lenovo", model: "M70q", serialNumber: "LTC70-0006", location: "Pune HQ", status: "IN_STOCK", purchaseCost: "51000.00" },
      { assetCode: "AST-0007", name: "HP LaserJet Pro M404", category: "Printer", brand: "HP", model: "M404dn", serialNumber: "HPLJ404-0007", location: "Finance", status: "IN_STOCK", purchaseCost: "28500.00" },
      { assetCode: "AST-0008", name: "Dell PowerEdge R650", category: "Server", brand: "Dell", model: "PowerEdge R650", serialNumber: "DPE650-0008", location: "Server Room", status: "IN_STOCK", purchaseCost: "410000.00" },
    ];
    const assets = {};
    for (const a of assetsData) assets[a.assetCode] = await prisma.asset.create({ data: a });

    // Active assignment: AST-0001 -> Aarav Sharma
    await prisma.assignment.create({
      data: { assetId: assets["AST-0001"].id, employeeId: employees["EMP-0001"].id, issuedById: admin.id, issueCondition: "Excellent", issueNote: "Standard IT issue" },
    });
    // Historical returned assignment
    await prisma.assignment.create({
      data: {
        assetId: assets["AST-0006"].id,
        employeeId: employees["EMP-0002"].id,
        issuedById: assistant.id,
        issueCondition: "Good",
        assignedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
        returnedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        returnCondition: "Good",
        returnNote: "Returned after project completion",
      },
    });
    // Open maintenance record for AST-0004
    const maint = await prisma.maintenanceRecord.create({
      data: { assetId: assets["AST-0004"].id, openedById: admin.id, description: "Battery not holding charge; error LED blinking", vendor: "APC Authorised Service" },
    });

    await prisma.auditLog.createMany({
      data: [
        { userId: admin.id, action: "ASSET_CREATED", entityType: "Asset", entityId: assets["AST-0001"].id, details: { assetCode: "AST-0001", name: "Dell Latitude 5540" } },
        { userId: admin.id, action: "EMPLOYEE_CREATED", entityType: "Employee", entityId: employees["EMP-0001"].id, details: { employeeCode: "EMP-0001", fullName: "Aarav Sharma" } },
        { userId: admin.id, action: "ASSET_ASSIGNED", entityType: "Assignment", entityId: assets["AST-0001"].id, details: { assetCode: "AST-0001", employeeCode: "EMP-0001" } },
        { userId: admin.id, action: "ASSET_SENT_FOR_REPAIR", entityType: "Maintenance", entityId: maint.id, details: { assetCode: "AST-0004", description: "Battery not holding charge; error LED blinking" } },
      ],
    });
  }

  console.log("Seed complete.");
  console.log("Login accounts:");
  console.log(`  Admin     -> username: admin      password: ${process.env.ADMIN_PASSWORD ? "(ADMIN_PASSWORD env value)" : "admin123"}`);
  console.log(`  Assistant -> username: assistant  password: ${process.env.ASSISTANT_PASSWORD ? "(ASSISTANT_PASSWORD env value)" : "assistant123"}`);
  console.log(`  Employee  -> username: aarav      password: ${process.env.EMPLOYEE_PASSWORD ? "(EMPLOYEE_PASSWORD env value)" : "employee123"}`);
  console.log("Change these passwords before any real deployment.");
  void assistant;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
