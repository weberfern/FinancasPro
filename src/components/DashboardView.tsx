"use client";

import { useMemo, useState, useTransition } from "react";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Sparkles,
  CheckCircle2,
  Clock,
  Receipt,
  Search,
  X,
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
import { TransactionDetailModal } from "@/components/TransactionDetailModal";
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
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const invoiceMap = useMemo(
    () => new Map(workspace.invoices.map((i) => [i.id, i])),
    [workspace.invoices]
  );
  const cardMap = useMemo(
    () => new Map(creditCards.map((c) => [c.id, c])),
    [creditCards]
  );

  const selectedTx = useMemo(
    () => workspace.transactions.find((t) => t.id === selectedTxId) ?? null,
    [workspace.transactions, selectedTxId]
  );

  // Busca global em todas as transações (contas + cartões, qualquer mês)
  const searchResults = useMemo(() => {
    const q = searchQuery
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (q.length < 2) return [];

    return workspace.transactions
      .filter((tx) => {
        const normDesc = tx.description
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const catName = tx.category_id
          ? (categoryMap.get(tx.category_id)?.name ?? "")
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
          : "";
        return normDesc.includes(q) || catName.includes(q);
      })
      .slice(0, 15);
  }, [searchQuery, workspace.transactions, categoryMap]);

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
      {/* Busca global rápida */}
      <section className="mb-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar qualquer lançamento ou categoria (ex.: Praia, Mercado, Salário)..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Limpar busca"
              className="absolute right-3 top-2.5 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {searchQuery.trim().length >= 2 && (
          <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600">
              <span>
                {searchResults.length === 0
                  ? "Nenhum lançamento encontrado"
                  : `${searchResults.length} resultado(s) encontrado(s) em todo o histórico`}
              </span>
              {searchResults.length === 15 && (
                <span className="text-[11px] font-normal text-slate-400">
                  Exibindo os 15 mais recentes
                </span>
              )}
            </div>

            {searchResults.length > 0 && (
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                {searchResults.map((tx) => {
                  const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
                  const inv = tx.invoice_id ? invoiceMap.get(tx.invoice_id) : null;
                  const card = inv ? cardMap.get(inv.credit_card_id) : null;
                  const acc = tx.account_id ? accountMap.get(tx.account_id) : null;

                  return (
                    <li key={tx.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedTxId(tx.id)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-emerald-50/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {tx.description}
                            {tx.installment_current && tx.installment_total && (
                              <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                {tx.installment_current}/{tx.installment_total}
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {formatDateBR(tx.date)} ·{" "}
                            {card ? `Cartão ${card.name}` : (acc?.name ?? "Conta")}
                            {cat ? ` · ${cat.name}` : ""}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p
                            className={`text-sm font-bold ${
                              tx.type === "income"
                                ? "text-emerald-600"
                                : tx.type === "transfer"
                                  ? "text-sky-600"
                                  : "text-rose-600"
                            }`}
                          >
                            {tx.type === "income" ? "+" : tx.type === "expense" ? "-" : ""}
                            {formatCurrency(tx.amount)}
                          </p>
                          <span
                            className={`text-[10px] font-semibold ${
                              tx.invoice_id
                                ? "text-indigo-600"
                                : tx.is_paid
                                  ? "text-emerald-600"
                                  : "text-amber-600"
                            }`}
                          >
                            {tx.invoice_id
                              ? inv
                                ? `Fatura ${inv.reference_month}/${inv.reference_year}`
                                : "Cartão"
                              : tx.is_paid
                                ? "Efetivada"
                                : "Pendente"}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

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

      <TransactionDetailModal
        transaction={selectedTx}
        onClose={() => setSelectedTxId(null)}
        accounts={accounts}
        categories={categories}
      />
    </AppShell>
  );
}
