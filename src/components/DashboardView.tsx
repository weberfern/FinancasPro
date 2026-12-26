"use client";

import { useState, useTransition } from "react";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Sparkles,
  CheckCircle2,
  Clock,
  Receipt,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { TransactionModal } from "@/components/TransactionModal";
import { useFinance } from "@/components/FinanceContext";
import { toggleTransactionPaidAction } from "@/lib/actions";
import { formatCurrency, formatDateBR } from "@/lib/format";
import type {
  Account,
  Category,
  CreditCard,
  DashboardSummary,
  UserProfile,
} from "@/types/finance";

interface DashboardViewProps {
  user: UserProfile;
  month: number;
  year: number;
  summary: DashboardSummary;
  accounts: Account[];
  categories: Category[];
  creditCards: CreditCard[];
}

const RECURRENCE_LABELS: Record<string, string> = {
  fixed: "Fixa",
  installment: "Parcelada",
  variable: "Variável",
};

export function DashboardView({
  user,
  month,
  year,
  summary,
  accounts,
  categories,
  creditCards,
}: DashboardViewProps) {
  const { workspace } = useFinance();
  const [modalOpen, setModalOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  function handleQuickPay(id: string) {
    startTransition(async () => {
      await toggleTransactionPaidAction(id, true);
    });
  }

  const hasRecurrenceData = summary.recurrenceBreakdown.some((r) => r.total > 0);

  return (
    <AppShell
      user={user}
      month={month}
      year={year}
      title="Resumo Mensal"
      subtitle="Visão consolidada de entradas, saídas, saldos e compromissos"
      onQuickNewTransaction={() => setModalOpen(true)}
    >
      {/* 4 Cards Principais */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Entradas
            </span>
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-emerald-600">
            {formatCurrency(summary.totalIncome)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Receitas no mês</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Saídas
            </span>
            <div className="rounded-xl bg-rose-50 p-2 text-rose-600">
              <TrendingDown className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-rose-600">
            {formatCurrency(summary.totalExpense)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Despesas em conta e cartão
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Saldo Atual
            </span>
            <div className="rounded-xl bg-slate-100 p-2 text-slate-700">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-3 text-2xl font-bold ${
              summary.currentBalance >= 0 ? "text-slate-900" : "text-rose-600"
            }`}
          >
            {formatCurrency(summary.currentBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Apenas lançamentos efetivados
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Saldo Previsto
            </span>
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-3 text-2xl font-bold ${
              summary.projectedBalance >= 0 ? "text-indigo-700" : "text-rose-600"
            }`}
          >
            {formatCurrency(summary.projectedBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Inclui pendentes e faturas do mês
          </p>
        </div>
      </section>

      {/* Gráficos: Evolução 7 dias + Rosca por Recorrência */}
      <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Evolução dos Últimos 7 Dias
              </h2>
              <p className="text-xs text-slate-500">
                Entradas vs. Saídas diárias no período
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.last7Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="income"
                  name="Entradas"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="expense"
                  name="Saídas"
                  fill="#f43f5e"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Despesas por Recorrência
          </h2>
          <p className="text-xs text-slate-500">
            Fixas, Parceladas e Variáveis
          </p>

          {hasRecurrenceData ? (
            <>
              <div className="mt-3 h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.recurrenceBreakdown.filter((r) => r.total > 0)}
                      dataKey="total"
                      nameKey="label"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {summary.recurrenceBreakdown
                        .filter((r) => r.total > 0)
                        .map((entry) => (
                          <Cell key={entry.type} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => formatCurrency(value)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 space-y-2">
                {summary.recurrenceBreakdown.map((slice) => (
                  <div
                    key={slice.type}
                    className="flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="font-medium text-slate-700">
                        {slice.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(slice.total)}
                      </span>
                      <span className="w-9 text-right text-slate-400">
                        {slice.percentage}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex h-56 flex-col items-center justify-center text-center text-xs text-slate-400">
              <Receipt className="mb-2 h-8 w-8 text-slate-300" />
              Nenhuma despesa registrada neste mês.
            </div>
          )}
        </div>
      </section>

      {/* Listas: Despesas Pendentes + Últimas Despesas */}
      <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-bold text-slate-900">
                Despesas Pendentes
              </h2>
            </div>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
              {summary.pendingExpenses.length}
            </span>
          </div>

          {summary.pendingExpenses.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Nenhuma despesa pendente em conta neste mês.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {summary.pendingExpenses.map((tx) => {
                const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
                return (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {tx.description}
                        {tx.installment_current && tx.installment_total && (
                          <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {tx.installment_current}/{tx.installment_total}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatDateBR(tx.date)}
                        {cat ? ` · ${cat.name}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-rose-600">
                        {formatCurrency(tx.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleQuickPay(tx.id)}
                        title="Marcar como efetivada"
                        className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Últimas Despesas
            </h2>
            <span className="text-xs text-slate-400">Competência do mês</span>
          </div>

          {summary.recentExpenses.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Nenhuma despesa registrada neste mês.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {summary.recentExpenses.map((tx) => {
                const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
                return (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {tx.description}
                        {tx.installment_current && tx.installment_total && (
                          <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                            {tx.installment_current}/{tx.installment_total}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatDateBR(tx.date)}
                        {cat ? ` · ${cat.name}` : ""} ·{" "}
                        {RECURRENCE_LABELS[tx.recurrence_type]}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-semibold text-slate-900">
                        {formatCurrency(tx.amount)}
                      </p>
                      <span
                        className={`text-[10px] font-semibold ${
                          tx.is_paid ? "text-emerald-600" : "text-amber-600"
                        }`}
                      >
                        {tx.invoice_id
                          ? "Cartão"
                          : tx.is_paid
                            ? "Efetivada"
                            : "Pendente"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <TransactionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        accounts={accounts}
        categories={categories}
        creditCards={creditCards}
        transactions={workspace.transactions}
      />
    </AppShell>
  );
}
