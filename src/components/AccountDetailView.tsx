"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Landmark,
  Search,
  Receipt,
  Tag,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TransactionModal } from "@/components/TransactionModal";
import { useFinance } from "@/components/FinanceContext";
import { TransactionDetailModal } from "@/components/TransactionDetailModal";
import { Pagination } from "@/components/Pagination";
import { toggleTransactionPaidAction } from "@/lib/actions";
import { formatCurrency } from "@/lib/format";
import type { AccountDetailSummary } from "@/lib/finance-engine";
import type {
  Account,
  AccountType,
  Category,
  CreditCard,
  Transaction,
  UserProfile,
} from "@/types/finance";

interface AccountDetailViewProps {
  user: UserProfile;
  month: number;
  year: number;
  detail: AccountDetailSummary;
  accounts: Account[];
  categories: Category[];
  creditCards: CreditCard[];
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Conta Corrente",
  savings: "Poupança",
  investment: "Investimentos",
  wallet: "Carteira",
  purpose: "Finalidade",
};

export function AccountDetailView({
  user,
  month,
  year,
  detail,
  accounts,
  categories,
  creditCards,
}: AccountDetailViewProps) {
  const searchParams = useSearchParams();
  const queryStr = searchParams.toString();
  const suffix = queryStr ? `?${queryStr}` : "";

  const { workspace } = useFinance();
  const [movOpen, setMovOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedTx: Transaction | null = useMemo(() => {
    if (!selectedTxId) return null;
    for (const g of detail.dailyGroups) {
      const found = g.items.find((i) => i.transaction.id === selectedTxId);
      if (found) return found.transaction;
    }
    return null;
  }, [detail.dailyGroups, selectedTxId]);

  const categoryColorMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.color])),
    [categories]
  );

  const filteredGroups = useMemo(() => {
    if (!search.trim()) return detail.dailyGroups;
    const q = search.toLowerCase();
    return detail.dailyGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.transaction.description.toLowerCase().includes(q) ||
            item.subtitle.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [detail.dailyGroups, search]);

  useEffect(() => {
    setPage(1);
  }, [detail.account.id, month, year, search, pageSize]);

  const totalItems = useMemo(
    () => filteredGroups.reduce((s, g) => s + g.items.length, 0),
    [filteredGroups]
  );

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  // Pagina mantendo a ordem do mais recente → mais antigo e preservando o saldo diário
  const paginatedGroups = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    const end = start + pageSize;
    let cursor = 0;
    const result: typeof filteredGroups = [];

    for (const g of filteredGroups) {
      const gStart = cursor;
      const gEnd = cursor + g.items.length;
      cursor = gEnd;

      if (gEnd <= start || gStart >= end) continue;
      const sliceStart = Math.max(0, start - gStart);
      const sliceEnd = Math.min(g.items.length, end - gStart);
      result.push({ ...g, items: g.items.slice(sliceStart, sliceEnd) });
    }
    return result;
  }, [filteredGroups, safePage, pageSize]);

  function handleTogglePaid(txId: string, currentPaid: boolean) {
    startTransition(async () => {
      await toggleTransactionPaidAction(txId, !currentPaid);
    });
  }

  return (
    <AppShell
      user={user}
      month={month}
      year={year}
      title="Detalhes da Conta"
      subtitle={detail.account.name}
      onQuickNewTransaction={() => setTxModalOpen(true)}
    >
      {/* Botão Voltar */}
      <div className="mb-4">
        <Link
          href={`/contas${suffix}`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para Contas
        </Link>
      </div>

      {/* Layout 2 colunas inspirado no Minhas Finanças */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Coluna Esquerda: Resumo e Movimentação */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          {/* Cabeçalho da conta */}
          <div className="flex items-start gap-4">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs"
              style={{ backgroundColor: detail.account.color }}
            >
              <Landmark className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-xl font-bold text-slate-900">
                {detail.account.name}
              </h2>
              <p className="text-sm text-slate-500">
                {ACCOUNT_TYPE_LABELS[detail.account.type]}
              </p>
              {detail.account.include_in_total && (
                <span className="mt-1.5 inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Incluída no total
                </span>
              )}
            </div>
          </div>

          {/* Saldo Inicial */}
          <div className="mt-6 flex items-center justify-between border-b border-slate-100 pb-4">
            <span className="text-sm font-semibold text-slate-700">
              Saldo inicial
            </span>
            <span className="text-sm font-bold text-slate-900">
              {formatCurrency(detail.initialBalance)}
            </span>
          </div>

          {/* Seção MOVIMENTAÇÃO expansível */}
          <div className="border-b border-slate-100 py-4">
            <button
              type="button"
              onClick={() => setMovOpen((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Movimentação
              </span>
              {movOpen ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {movOpen && (
              <div className="mt-4 space-y-5">
                {/* Receitas */}
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <ArrowDown className="h-4 w-4" />
                  </div>
                  <div className="flex-1 text-xs">
                    <p className="font-semibold text-slate-800">Receitas</p>
                    <div className="mt-1 flex justify-between text-slate-600">
                      <span>Efetivadas</span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(detail.incomePaid)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex justify-between text-slate-400">
                      <span>Pendentes</span>
                      <span>{formatCurrency(detail.incomePending)}</span>
                    </div>
                  </div>
                </div>

                {/* Transf. creditadas */}
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <ArrowDownLeft className="h-4 w-4" />
                  </div>
                  <div className="flex-1 text-xs">
                    <p className="font-semibold text-slate-800">
                      Transf. creditadas
                    </p>
                    <div className="mt-1 flex justify-between text-slate-600">
                      <span>Efetivadas</span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(detail.transferCreditPaid)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex justify-between text-slate-400">
                      <span>Pendentes</span>
                      <span>{formatCurrency(detail.transferCreditPending)}</span>
                    </div>
                  </div>
                </div>

                {/* Transf. debitadas */}
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                    <ArrowUpRight className="h-4 w-4" />
                  </div>
                  <div className="flex-1 text-xs">
                    <p className="font-semibold text-slate-800">
                      Transf. debitadas
                    </p>
                    <div className="mt-1 flex justify-between text-slate-600">
                      <span>Efetivadas</span>
                      <span className="font-semibold text-rose-600">
                        {formatCurrency(detail.transferDebitPaid)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex justify-between text-slate-400">
                      <span>Pendentes</span>
                      <span>{formatCurrency(detail.transferDebitPending)}</span>
                    </div>
                  </div>
                </div>

                {/* Despesas */}
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                    <ArrowUp className="h-4 w-4" />
                  </div>
                  <div className="flex-1 text-xs">
                    <p className="font-semibold text-slate-800">Despesas</p>
                    <div className="mt-1 flex justify-between text-slate-600">
                      <span>Efetivadas</span>
                      <span className="font-semibold text-rose-600">
                        {formatCurrency(detail.expensePaid)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex justify-between text-slate-400">
                      <span>Pendentes</span>
                      <span>{formatCurrency(detail.expensePending)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Rodapé de Saldos */}
          <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-base font-bold text-slate-900">
                Saldo atual
              </span>
              <span
                className={`text-lg font-extrabold ${
                  detail.currentBalance >= 0
                    ? "text-slate-900"
                    : "text-rose-600"
                }`}
              >
                {formatCurrency(detail.currentBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Saldo previsto</span>
              <span className="font-semibold text-indigo-700">
                {formatCurrency(detail.projectedBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Saldo sem o inicial</span>
              <span className="font-semibold text-slate-700">
                {formatCurrency(detail.balanceWithoutInitial)}
              </span>
            </div>
          </div>
        </section>

        {/* Coluna Direita: Extrato agrupado por dia */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Extrato</h2>
              <p className="text-xs font-medium text-slate-500">
                {formatCurrency(detail.currentBalance)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {searchOpen && (
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar extrato..."
                  autoFocus
                  className="w-44 rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => !v);
                  if (searchOpen) setSearch("");
                }}
                title="Buscar no extrato"
                className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
          </div>

          {paginatedGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-xs text-slate-400">
              <Receipt className="mb-2 h-9 w-9 text-slate-300" />
              Nenhuma movimentação nesta conta para o mês selecionado.
            </div>
          ) : (
            <div className="space-y-6">
              {paginatedGroups.map((group) => (
                <div key={group.date}>
                  {/* Cabeçalho do dia */}
                  <div className="mb-3 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700">
                    {group.dayLabel}
                  </div>

                  {/* Timeline do dia */}
                  <div className="relative ml-4 space-y-3 border-l-2 border-slate-100 pl-5">
                    {group.items.map((item) => {
                      const tx = item.transaction;
                      const isTransfer = tx.type === "transfer";
                      const badgeColor = isTransfer
                        ? "#f59e0b"
                        : tx.category_id
                          ? (categoryColorMap.get(tx.category_id) ?? "#10b981")
                          : "#64748b";

                      return (
                        <div
                          key={tx.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedTxId(tx.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedTxId(tx.id);
                            }
                          }}
                          className="-mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-1.5 transition hover:bg-slate-50"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                              style={{ backgroundColor: badgeColor }}
                            >
                              {isTransfer ? (
                                <ArrowLeftRight className="h-4 w-4" />
                              ) : (
                                <Tag className="h-4 w-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {tx.description}
                                {tx.installment_current &&
                                  tx.installment_total && (
                                    <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                      {tx.installment_current}/
                                      {tx.installment_total}
                                    </span>
                                  )}
                              </p>
                              {item.subtitle && (
                                <p className="truncate text-xs text-slate-400">
                                  {item.subtitle}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2.5">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTogglePaid(tx.id, tx.is_paid);
                              }}
                              title={
                                tx.is_paid
                                  ? "Efetivada (clique para marcar como pendente)"
                                  : "Pendente (clique para efetivar)"
                              }
                              className={`h-2.5 w-2.5 rounded-full transition hover:scale-125 ${
                                tx.is_paid ? "bg-sky-500" : "bg-amber-400"
                              }`}
                            />
                            <span
                              className={`text-sm font-bold ${
                                item.isCredit
                                  ? "text-emerald-600"
                                  : "text-rose-600"
                              }`}
                            >
                              {item.signedAmount >= 0 ? "+" : "-"}
                              {formatCurrency(Math.abs(item.signedAmount)).replace(
                                /^R\$\s?/,
                                ""
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Resumo diário: Entradas / Saídas / Saldo */}
                    <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-medium text-slate-600">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          Entradas
                        </span>
                        <span className="font-semibold text-emerald-600">
                          {formatCurrency(group.dayIncome).replace(/^R\$\s?/, "")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-medium text-slate-600">
                          <span className="h-2 w-2 rounded-full bg-rose-500" />
                          Saídas
                        </span>
                        <span className="font-semibold text-rose-600">
                          {group.dayExpense > 0 ? "-" : ""}
                          {formatCurrency(group.dayExpense).replace(/^R\$\s?/, "")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-semibold text-slate-700">
                          <span className="h-2 w-2 rounded-full bg-sky-500" />
                          Saldo
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatCurrency(group.runningBalance).replace(
                            /^R\$\s?/,
                            ""
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <Pagination
                page={safePage}
                pageSize={pageSize}
                totalItems={totalItems}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                pageSizeOptions={[10, 20, 30, 50]}
              />
            </div>
          )}
        </section>
      </div>

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        accounts={accounts}
        categories={categories}
        creditCards={creditCards}
        transactions={workspace.transactions}
        defaultAccountId={detail.account.id}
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
