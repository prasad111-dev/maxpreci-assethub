"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "@/components/Icon";

type Item = {
  href: string;
  label: string;
  icon: "dashboard" | "asset" | "employees" | "assign" | "maintenance" | "reports" | "audit" | "admin";
  exact?: boolean;
};

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Overview",
    items: [{ href: "/", label: "Dashboard", icon: "dashboard", exact: true }],
  },
  {
    label: "Inventory",
    items: [
      { href: "/assets", label: "Assets", icon: "asset" },
      { href: "/employees", label: "Employees", icon: "employees" },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/assignments", label: "Assignments", icon: "assign" },
      { href: "/maintenance", label: "Maintenance", icon: "maintenance" },
    ],
  },
  {
    label: "Reporting",
    items: [
      { href: "/reports", label: "Reports", icon: "reports" },
      { href: "/audit", label: "Audit Trail", icon: "audit" },
    ],
  },
];

export default function NavLinks({ role }: { role: "ADMIN" | "ASSISTANT" | "EMPLOYEE" }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);

  // On mobile the navigation is a horizontal strip; keep the active item in view.
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>(".nav.active");
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth + 1) return;
    const navRect = nav.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const left = nav.scrollLeft + (activeRect.left - navRect.left) - (nav.clientWidth - activeRect.width) / 2;
    nav.scrollTo({ left, behavior: "smooth" });
  }, [pathname]);

  if (role === "EMPLOYEE") {
    const active = pathname.startsWith("/my");
    return (
      <nav aria-label="Main navigation" ref={navRef}>
        <div className="nav-group">
          <div className="nav-group-label">Self Service</div>
          <Link className={`nav${active ? " active" : ""}`} href="/my">
            <Icon name="asset" size={16} />
            <span>My Assets</span>
          </Link>
        </div>
      </nav>
    );
  }

  const groups =
    role === "ADMIN"
      ? [
          ...GROUPS,
          {
            label: "System",
            items: [{ href: "/admin", label: "Administration", icon: "admin" as const }],
          },
        ]
      : GROUPS;

  return (
    <nav aria-label="Main navigation" ref={navRef}>
      {groups.map((g) => (
        <div className="nav-group" key={g.label}>
          <div className="nav-group-label">{g.label}</div>
          {g.items.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link key={item.href} className={`nav${active ? " active" : ""}`} href={item.href}>
                <Icon name={item.icon} size={16} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
