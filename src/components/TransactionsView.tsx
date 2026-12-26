"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  CheckCircle2,
  Clock,
  Trash2,
  Search,
  Tag,
  Plus,
  X,
  Loader2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TransactionModal } from "@/components/TransactionModal";
import { TransactionDetailModal } from "@/components/TransactionDetailModal";
import { ConfirmModal } from "@/components/ConfirmModal";
import { Pagination } from "@/components/Pagination";
import {
  createCategoryAction,
  deleteTransactionAction,
  toggleTransactionPaidAction,
} from "@/lib/actions";
import { isInMonth } from "@/lib/finance-engine";
import { formatCurrency, formatDateBR } from "@/lib/format";
import type {
  Account,
  Category,
  CategoryType,
  CreditCard,
  Invoice,
  Transaction,
  UserProfile,
} from "@/types/finance";

interface TransactionsViewProps {
  user: UserProfile;
  month: number;
  year: number;
  accounts: Account[];
  categories: Category[];
  creditCards: CreditCard[];
  invoices: Invoice[];
  transactions: Transaction[];
}

type TabId = "expenses" | "incomes" | "transfers" | "statement";

const RECURRENCE_LABELS: Record<string, string> = {
  fixed: "Fixa",
  installment: "Parcelada",
  variable: "Variável",
};

export function TransactionsView({
  user,
  month,
  year,
  accounts,
  categories,
  creditCards,
  invoices,
  transactions,
}: TransactionsViewProps) {
  const [tab, setTab] = useState<TabId>("expenses");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending">(
    "all"
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState<CategoryType>("expense");
  const [catParentId, setCatParentId] = useState("");
  const [isPending, startTransition] = useTransition();

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const cardMap = useMemo(
    () => new Map(creditCards.map((c) => [c.id, c])),
    [creditCards]
  );
  const invoiceMap = useMemo(
    () => new Map(invoices.map((i) => [i.id, i])),
    [invoices]
  );

  const selectedTx = useMemo(
    () => transactions.find((t) => t.id === selectedTxId) ?? null,
    [transactions, selectedTxId]
  );

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      // Competência por mês/ano
      let inPeriod = isInMonth(tx.date, month, year);
      if (tx.invoice_id) {
        const inv = invoiceMap.get(tx.invoice_id);
        if (inv) {
          inPeriod = inv.reference_month === month && inv.reference_year === year;
        }
      }
      if (!inPeriod) return false;

      if (tab === "expenses" && tx.type !== "expense") return false;
      if (tab === "incomes" && tx.type !== "income") return false;
      if (tab === "transfers" && tx.type !== "transfer") return false;

      if (statusFilter === "paid" && !tx.is_paid) return false;
      if (statusFilter === "pending" && tx.is_paid) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const catNameMatch = tx.category_id
          ? categoryMap.get(tx.category_id)?.name.toLowerCase().includes(q)
          : false;
        if (!tx.description.toLowerCase().includes(q) && !catNameMatch) {
          return false;
        }
      }
      return true;
    });
  }, [transactions, month, year, tab, statusFilter, search, invoiceMap, categoryMap]);

  useEffect(() => {
    setPage(1);
  }, [month, year, tab, statusFilter, search, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  );

  const tabTotal = filtered.reduce((sum, tx) => {
    if (tab === "statement") {
      if (tx.type === "income") return sum + Number(tx.amount);
      if (tx.type === "expense" && !tx.is_invoice_payment)
        return sum - Number(tx.amount);
      return sum;
    }
    return sum + Number(tx.amount);
  }, 0);

  function handleTogglePaid(tx: Transaction) {
    if (tx.invoice_id) return;
    startTransition(async () => {
      await toggleTransactionPaidAction(tx.id, !tx.is_paid);
    });
  }

  function executeDelete(includeFuture: boolean) {
    if (!txToDelete) return;
    startTransition(async () => {
      if (
        includeFuture &&
        txToDelete.installment_group_id &&
        txToDelete.installment_current
      ) {
        await deleteTransactionAction(txToDelete.id, {
          groupId: txToDelete.installment_group_id,
          fromInstallment: txToDelete.installment_current,
        });
      } else {
        await deleteTransactionAction(txToDelete.id);
      }
      setTxToDelete(null);
    });
  }

  function handleDelete(tx: Transaction) {
    setTxToDelete(tx);
  }

  function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    startTransition(async () => {
      const res = await createCategoryAction({
        name: catName,
        type: catType,
        color: catType === "income" ? "#10b981" : "#6366f1",
        parent_id: catParentId || null,
      });
      if (res.success) {
        setCatName("");
        setCatParentId("");
        setCatModalOpen(false);
      }
    });
  }

  return (
    <AppShell
      user={user}
      month={month}
      year={year}
      title="Transações"
      subtitle="Despesas, receitas, transferências e extrato geral por competência"
      onQuickNewTransaction={() => setModalOpen(true)}
    >
      {/* Abas + Filtros */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {(
            [
              { id: "expenses", label: "Despesas" },
              { id: "incomes", label: "Receitas" },
              { id: "transfers", label: "Transferências" },
              { id: "statement", label: "Extrato Geral" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar descrição ou categoria..."
              className="w-56 rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | "paid" | "pending")
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">Todos os status</option>
            <option value="paid">Efetivadas</option>
            <option value="pending">Pendentes</option>
          </select>

          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Tag className="h-3.5 w-3.5" />
            Nova Categoria
          </button>
        </div>
      </div>

      {/* Resumo da aba */}
      <div className="mb-4 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-xs">
        <span className="text-xs font-medium text-slate-500">
          {filtered.length} lançamento(s) exibido(s)
        </span>
        <span className="text-sm font-bold text-slate-900">
          Total: {formatCurrency(tabTotal)}
        </span>
      </div>

      {/* Lista de transações */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Data</th>
                <th className="px-4 py-3 font-semibold">Descrição</th>
                <th className="px-4 py-3 font-semibold">Categoria</th>
                <th className="px-4 py-3 font-semibold">Conta / Cartão</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Valor</th>
                <th className="px-4 py-3 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.map((tx) => {
                const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
                const acc = tx.account_id ? accountMap.get(tx.account_id) : null;
                const destAcc = tx.destination_account_id
                  ? accountMap.get(tx.destination_account_id)
                  : null;
                const inv = tx.invoice_id ? invoiceMap.get(tx.invoice_id) : null;
                const card = inv ? cardMap.get(inv.credit_card_id) : null;

                return (
                  <tr
                    key={tx.id}
                    onClick={() => setSelectedTxId(tx.id)}
                    className="cursor-pointer transition hover:bg-emerald-50/40"
                  >
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateBR(tx.date)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {tx.description}
                        {tx.installment_current && tx.installment_total && (
                          <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                            {tx.installment_current}/{tx.installment_total}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {tx.type === "transfer"
                          ? "Transferência"
                          : RECURRENCE_LABELS[tx.recurrence_type]}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {cat ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 font-medium">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.name}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {tx.type === "transfer"
                        ? `${acc?.name ?? "Origem"} → ${destAcc?.name ?? "Destino"}`
                        : card
                          ? `Cartão ${card.name}`
                          : (acc?.name ?? "—")}
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      {tx.invoice_id ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {tx.is_paid ? "Fatura Paga" : "Na Fatura"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleTogglePaid(tx)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                            tx.is_paid
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-amber-50 text-amber-700 hover:bg-amber-100"
                          }`}
                        >
                          {tx.is_paid ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Efetivada
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" /> Pendente
                            </>
                          )}
                        </button>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        tx.type === "income"
                          ? "text-emerald-600"
                          : tx.type === "transfer"
                            ? "text-sky-600"
                            : "text-rose-600"
                      }`}
                    >
                      {tx.type === "income" ? "+" : tx.type === "expense" ? "-" : ""}
                      {formatCurrency(tx.amount)}
                    </td>
                    <td
                      className="px-4 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDelete(tx)}
                        title="Excluir lançamento"
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-12 text-center text-xs text-slate-400"
                  >
                    Nenhum lançamento encontrado para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination
        page={safePage}
        pageSize={pageSize}
        totalItems={filtered.length}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[10, 15, 25, 50]}
      />

      <TransactionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        accounts={accounts}
        categories={categories}
        creditCards={creditCards}
        transactions={transactions}
        defaultType={
          tab === "incomes"
            ? "income"
            : tab === "transfers"
              ? "transfer"
              : "expense"
        }
      />

      <TransactionDetailModal
        transaction={selectedTx}
        onClose={() => setSelectedTxId(null)}
        accounts={accounts}
        categories={categories}
      />

      <ConfirmModal
        open={Boolean(txToDelete)}
        title="Excluir lançamento"
        description={
          txToDelete?.installment_group_id &&
          txToDelete.installment_current &&
          txToDelete.installment_total
            ? `Esta é a parcela ${txToDelete.installment_current}/${txToDelete.installment_total} de "${txToDelete.description}". Deseja excluir apenas esta parcela ou também as próximas?`
            : `Tem certeza que deseja excluir "${txToDelete?.description ?? ""}"? Esta ação não pode ser desfeita.`
        }
        confirmLabel={
          txToDelete?.installment_group_id ? "Esta e próximas" : "Excluir"
        }
        secondaryLabel={
          txToDelete?.installment_group_id ? "Apenas esta" : undefined
        }
        loading={isPending}
        onConfirm={() =>
          executeDelete(Boolean(txToDelete?.installment_group_id))
        }
        onSecondary={() => executeDelete(false)}
        onCancel={() => setTxToDelete(null)}
      />

      {/* Modal Nova Categoria */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Nova Categoria / Subcategoria
              </h2>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nome
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Ex.: Mercado, Academia..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tipo
                </label>
                <select
                  value={catType}
                  onChange={(e) => setCatType(e.target.value as CategoryType)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  <option value="expense">Despesa</option>
                  <option value="income">Receita</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Categoria Pai (opcional — para subcategoria)
                </label>
                <select
                  value={catParentId}
                  onChange={(e) => setCatParentId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Nenhuma (categoria principal)</option>
                  {categories
                    .filter((c) => c.type === catType && !c.parent_id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
