"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  CreditCard,
  LogOut,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/format";
import { signOutAction } from "@/lib/actions";
import { MonthSelector } from "@/components/MonthSelector";
import type { UserProfile } from "@/types/finance";

interface AppShellProps {
  user: UserProfile;
  month: number;
  year: number;
  title: string;
  subtitle?: string;
  onQuickNewTransaction?: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/contas", label: "Contas", icon: Wallet },
  { href: "/transacoes", label: "Transações", icon: ArrowLeftRight },
  { href: "/cartoes", label: "Cartões", icon: CreditCard },
];

export function AppShell({
  user,
  month,
  year,
  title,
  subtitle,
  onQuickNewTransaction,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryStr = searchParams.toString();
  const suffix = queryStr ? `?${queryStr}` : "";

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-950 text-slate-200 lg:flex">
        <div className="flex items-center gap-3 px-6 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/30">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold text-white">FinancasPro</p>
            <p className="text-[11px] text-slate-400">Controle pessoal</p>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-1 px-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={`${item.href}${suffix}`}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/20"
                    : "text-slate-400 hover:bg-slate-900 hover:text-white"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 px-4 py-3 text-[11px] text-slate-400">
          <p className="mb-1.5 font-semibold uppercase tracking-wider text-slate-500">
            Atalhos rápidos
          </p>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span>Receita</span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                F1
              </kbd>
            </div>
            <div className="flex items-center justify-between">
              <span>Despesa</span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-rose-400">
                F2
              </kbd>
            </div>
            <div className="flex items-center justify-between">
              <span>Transferência</span>
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-400">
                F3
              </kbd>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800 p-4">
          <div className="mb-3 truncate">
            <p className="truncate text-sm font-medium text-white">
              {user.full_name}
            </p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        {/* Topbar */}
        <header className="sticky top-0 z-20 w-full border-b border-slate-200 bg-white/90 px-3 py-3 backdrop-blur sm:px-6 sm:py-3.5 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-slate-500">{subtitle}</p>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <MonthSelector month={month} year={year} />

              {onQuickNewTransaction ? (
                <button
                  type="button"
                  onClick={onQuickNewTransaction}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Novo Lançamento</span>
                </button>
              ) : (
                <Link
                  href={`/transacoes${suffix}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Novo Lançamento</span>
                </Link>
              )}
            </div>
          </div>

          {/* Mobile Nav */}
          <nav className="mt-3 flex gap-1 overflow-x-auto pb-0.5 lg:hidden">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={`${item.href}${suffix}`}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium",
                    active
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "text-slate-600 hover:bg-slate-100"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 p-3 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
