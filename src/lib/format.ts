const TZ = "Asia/Kolkata";

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-IN", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-IN", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
}

export function dateInputValue(d: Date | string | null | undefined): string {
  if (!d) return "";
  return new Date(d).toISOString().slice(0, 10);
}

export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function statusClass(status: string): string {
  const map: Record<string, string> = {
    IN_STOCK: "instock",
    ASSIGNED: "assigned",
    UNDER_REPAIR: "repair",
    RETIRED: "retired",
    DISPOSED: "disposed",
    OPEN: "repair",
    COMPLETED: "instock",
  };
  return map[status] ?? "retired";
}

export function money(value: string | number | { toString(): string } | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value.toString());
  if (!Number.isFinite(n)) return "—";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function daysOpen(from: Date | string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(from).getTime()) / (24 * 60 * 60 * 1000)));
}
