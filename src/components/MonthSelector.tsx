"use client";

import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { addMonths, formatMonthYear } from "@/lib/format";

interface MonthSelectorProps {
  month: number;
  year: number;
}

export function MonthSelector({ month, year }: MonthSelectorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function navigate(offset: number) {
    const next = addMonths(year, month, offset);
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", String(next.month));
    params.set("year", String(next.year));
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 shadow-xs">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Mês anterior"
        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div className="flex min-w-[112px] items-center justify-center gap-1.5 px-1.5 text-xs font-semibold text-slate-800 sm:min-w-[140px] sm:px-2 sm:text-sm">
        <Calendar className="h-3.5 w-3.5 text-emerald-600" />
        <span>{formatMonthYear(month, year)}</span>
      </div>

      <button
        type="button"
        onClick={() => navigate(1)}
        aria-label="Próximo mês"
        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
