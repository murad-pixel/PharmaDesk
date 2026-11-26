"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserRole } from "@prisma/client";
import {
  BarChart3,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  X,
  KeyRound,
} from "lucide-react";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { uiStrings } from "@/lib/i18n/en";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isDemo: boolean;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: readonly UserRole[];
  primary?: boolean;
  children?: Array<{
    label: string;
    href: string;
    roles: readonly UserRole[];
  }>;
}

const ALL_ROLES: readonly UserRole[] = ["CASHIER", "MANAGER", "ADMIN"];
const MANAGER_ADMIN: readonly UserRole[] = ["MANAGER", "ADMIN"];
const ADMIN_ONLY: readonly UserRole[] = ["ADMIN"];

const NAV_ITEMS: NavItem[] = [
  {
    label: uiStrings.nav.dashboard,
    href: "/dashboard",
    icon: LayoutDashboard,
    roles: ALL_ROLES,
  },
  {
    label: uiStrings.nav.pos,
    href: "/pos",
    icon: ShoppingCart,
    roles: ALL_ROLES,
    primary: true,
  },
  {
    label: uiStrings.nav.sales,
    href: "/sales",
    icon: Receipt,
    roles: ALL_ROLES,
  },
  {
    label: uiStrings.nav.inventory,
    href: "/inventory",
    icon: Boxes,
    roles: ALL_ROLES,
    children: [
      { label: uiStrings.nav.batches, href: "/inventory", roles: ALL_ROLES },
      { label: uiStrings.nav.expiry, href: "/inventory/expiry", roles: ALL_ROLES },
      { label: uiStrings.nav.adjust, href: "/inventory/adjust", roles: MANAGER_ADMIN },
    ],
  },
  {
    label: uiStrings.nav.medicines,
    href: "/medicines",
    icon: Pill,
    roles: ALL_ROLES,
    children: [
      { label: uiStrings.nav.medicinesList, href: "/medicines", roles: ALL_ROLES },
      { label: uiStrings.nav.medicinesImport, href: "/medicines/import", roles: MANAGER_ADMIN },
    ],
  },
  {
    label: uiStrings.nav.purchases,
    href: "/purchases",
    icon: Truck,
    roles: MANAGER_ADMIN,
    children: [
      { label: uiStrings.nav.purchasesList, href: "/purchases", roles: MANAGER_ADMIN },
      { label: uiStrings.nav.purchasesNew, href: "/purchases/new", roles: MANAGER_ADMIN },
      { label: uiStrings.nav.suppliers, href: "/suppliers", roles: MANAGER_ADMIN },
    ],
  },
  {
    label: uiStrings.nav.reports,
    href: "/reports",
    icon: BarChart3,
    roles: MANAGER_ADMIN,
  },
  {
    label: uiStrings.nav.admin,
    href: "/admin/users",
    icon: ShieldCheck,
    roles: ADMIN_ONLY,
    children: [
      { label: uiStrings.nav.users, href: "/admin/users", roles: ADMIN_ONLY },
      { label: uiStrings.nav.settings, href: "/admin/settings", roles: ADMIN_ONLY },
      { label: uiStrings.nav.audit, href: "/admin/audit", roles: ADMIN_ONLY },
    ],
  },
];

export function AppShell({
  user,
  demoMode,
  children,
}: {
  user: ShellUser;
  demoMode: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [pwOpen, setPwOpen] = React.useState(false);
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [pwError, setPwError] = React.useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = React.useState<string | null>(null);
  const [pwSaving, setPwSaving] = React.useState(false);

  const visibleNav = React.useMemo(
    () =>
      NAV_ITEMS.filter((item) => item.roles.includes(user.role)).map((item) => ({
        ...item,
        children: item.children?.filter((child) =>
          child.roles.includes(user.role),
        ),
      })),
    [user.role],
  );

  async function handleLogout() {
    try {
      await apiFetch("/api/v1/auth/logout", {
        method: "POST",
        body: JSON.stringify({}),
      });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);
    setPwSaving(true);
    try {
      await apiFetch("/api/v1/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwSuccess(uiStrings.auth.passwordUpdated);
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      setPwError(
        err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      );
    } finally {
      setPwSaving(false);
    }
  }

  function renderNavLinks(onNavigate?: () => void) {
    return (
      <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
          return (
            <div key={item.href} className="space-y-1">
              <Link
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  item.primary
                    ? "bg-teal-700 text-white hover:bg-teal-800"
                    : active
                      ? "bg-teal-50 text-teal-900"
                      : "text-slate-700 hover:bg-slate-100",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
              {item.children && item.children.length > 0 ? (
                <div className="ml-7 flex flex-col space-y-0.5 border-l border-slate-200 pl-3">
                  {item.children.map((child) => {
                    const childActive = pathname === child.href;
                    return (
                      <Link
                        key={child.href}
                        href={child.href}
                        onClick={onNavigate}
                        className={cn(
                          "flex min-h-[36px] items-center rounded-md px-2 py-1 text-xs font-medium",
                          childActive
                            ? "bg-slate-100 text-teal-900"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                        )}
                      >
                        {child.label}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <Link href={user.role === "CASHIER" ? "/pos" : "/dashboard"} className="text-lg font-bold text-teal-800">
            {uiStrings.app.name}
          </Link>
          <Badge variant="primary">{uiStrings.auth.roles[user.role]}</Badge>
        </div>
        {renderNavLinks()}
        <div className="border-t border-slate-200 p-3 space-y-2">
          <div className="px-2 py-1">
            <p className="truncate text-sm font-medium text-slate-900">
              {user.name}
            </p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            onClick={() => {
              setPwError(null);
              setPwSuccess(null);
              setPwOpen(true);
            }}
          >
            <KeyRound className="h-4 w-4" />
            {uiStrings.nav.changePassword}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start text-red-700 hover:bg-red-50"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" />
            {uiStrings.nav.logout}
          </Button>
        </div>
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden print:hidden">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={uiStrings.nav.openMenu}
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <span className="font-bold text-teal-800">{uiStrings.app.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="primary">{uiStrings.auth.roles[user.role]}</Badge>
          <Button type="button" variant="outline" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            <span className="sr-only sm:not-sr-only">{uiStrings.nav.logout}</span>
          </Button>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <span className="font-bold text-teal-800">{uiStrings.app.name}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={uiStrings.nav.closeMenu}
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
          </div>
        </div>
      ) : null}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {demoMode ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 print:hidden">
            {uiStrings.app.demoNotice}
          </div>
        ) : null}
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>

      {/* Change Password Dialog */}
      {pwOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-pw-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 id="change-pw-title" className="text-lg font-semibold">
              {uiStrings.auth.changePasswordTitle}
            </h2>
            {demoMode && user.isDemo ? (
              <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {uiStrings.auth.demoRestrictedNote}
              </p>
            ) : null}
            <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
              {pwError ? (
                <p role="alert" className="rounded-md bg-red-50 p-2 text-xs text-red-700">
                  {pwError}
                </p>
              ) : null}
              {pwSuccess ? (
                <p role="status" className="rounded-md bg-emerald-50 p-2 text-xs text-emerald-700">
                  {pwSuccess}
                </p>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="cp-current">{uiStrings.auth.currentPassword}</Label>
                <Input
                  id="cp-current"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-new">{uiStrings.auth.newPassword}</Label>
                <Input
                  id="cp-new"
                  type="password"
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPwOpen(false)}
                >
                  {uiStrings.common.cancel}
                </Button>
                <Button type="submit" disabled={pwSaving}>
                  {pwSaving ? uiStrings.common.saving : uiStrings.common.save}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// Keep unused icon imports referenced cleanly if needed by future sub-nav
export { Users, Settings, ClipboardList };
