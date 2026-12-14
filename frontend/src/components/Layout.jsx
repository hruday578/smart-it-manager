import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

const LINKS = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/assets", label: "IT Assets" },
  { to: "/subscriptions", label: "Subscriptions" },
  { to: "/employees", label: "Employees" },
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const linkClass = ({ isActive }) =>
    `block rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"}`;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">IT</span>
            <span className="font-semibold text-slate-900">Smart IT Manager</span>
          </div>
          <nav className="hidden gap-1 md:flex">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>{l.label}</NavLink>
            ))}
          </nav>
          <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
            {open ? "Close" : "Menu"}
          </button>
        </div>
        {open && (
          <nav className="space-y-1 border-t border-slate-100 px-4 py-2 md:hidden">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkClass} onClick={() => setOpen(false)}>{l.label}</NavLink>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
