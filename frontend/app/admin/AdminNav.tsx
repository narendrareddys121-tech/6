"use client";

import Link from "next/link";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/bookings", label: "Bookings" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/partners", label: "Partners" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/support", label: "Support" }
];

export default function AdminNav() {
  return <nav className="admin-nav" aria-label="Administrator sections">{links.map((link) => <Link href={link.href} key={link.href}>{link.label}</Link>)}</nav>;
}
