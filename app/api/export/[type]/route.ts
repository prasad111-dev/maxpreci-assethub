import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listAssets, listAssignmentHistory, listActiveAssignments } from "@/lib/asset-logic";

export const dynamic = "force-dynamic";

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}
function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ type: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role === "EMPLOYEE") return new Response("Forbidden", { status: 403 });
  const actor = { id: user.id, role: user.role, active: user.active };
  const { type } = await ctx.params;
  let csv = "";
  let filename = "export.csv";

  try {
    if (type === "assets") {
      const { assets } = await listAssets(actor);
      filename = "assets.csv";
      csv = toCsv(
        ["Asset Code", "Name", "Category", "Brand", "Model", "Serial Number", "Location", "Status", "Purchase Date", "Purchase Cost", "Current Holder", "Created At"],
        assets.map((a) => [
          a.assetCode,
          a.name,
          a.category,
          a.brand ?? "",
          a.model ?? "",
          a.serialNumber ?? "",
          a.location,
          a.status,
          a.purchaseDate ? a.purchaseDate.toISOString().slice(0, 10) : "",
          a.purchaseCost?.toString() ?? "",
          a.assignments[0] ? `${a.assignments[0].employee.fullName} (${a.assignments[0].employee.employeeCode})` : "",
          a.createdAt.toISOString(),
        ]),
      );
    } else if (type === "assignments") {
      const [active, history] = await Promise.all([listActiveAssignments(actor), listAssignmentHistory(actor)]);
      filename = "assignments.csv";
      csv = toCsv(
        ["State", "Asset Code", "Asset Name", "Employee", "Employee Code", "Department", "Assigned At", "Issue Condition", "Returned At", "Return Condition", "Return Note", "Issued By"],
        [
          ...active.map((a) => [
            "Active",
            a.asset.assetCode,
            a.asset.name,
            a.employee.fullName,
            a.employee.employeeCode,
            a.employee.department,
            a.assignedAt.toISOString(),
            a.issueCondition ?? "",
            "",
            "",
            "",
            a.issuedBy.username,
          ]),
          ...history.map((a) => [
            "Returned",
            a.asset.assetCode,
            a.asset.name,
            a.employee.fullName,
            a.employee.employeeCode,
            a.employee.department,
            a.assignedAt.toISOString(),
            "",
            a.returnedAt ? a.returnedAt.toISOString() : "",
            a.returnCondition ?? "",
            a.returnNote ?? "",
            a.issuedBy.username,
          ]),
        ],
      );
    } else {
      return new Response("Unknown export type", { status: 404 });
    }
  } catch (e) {
    console.error("[export error]", e);
    return new Response("Export failed", { status: 500 });
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
