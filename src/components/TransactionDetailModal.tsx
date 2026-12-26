"use client";

import { useEffect, useState, useTransition } from "react";
import {
  X,
  Pencil,
  Trash2,
  MoreVertical,
  Check,
  Clock,
  Landmark,
  ChevronRight,
  Copy,
  RefreshCw,
  DollarSign,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import {
  deleteTransactionAction,
  duplicateTransactionAction,
  toggleTransactionPaidAction,
  transformTransactionTypeAction,
  updateTransactionAction,
  updateTransactionAmountAction,
} from "@/lib/actions";
import { formatCurrency, formatDateBR } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";
import type {
  Account,
  Category,
  RecurrenceType,
  Transaction,
} from "@/types/finance";

interface TransactionDetailModalProps {
  transaction: Transaction | null;
  onClose: () => void;
  accounts: Account[];
  categories: Category[];
}

const TYPE_TITLE: Record<Transaction["type"], string> = {
  expense: "Detalhes Despesa",
  income: "Detalhes Receita",
  transfer: "Detalhes Transferência",
};

const RECURRENCE_LABEL: Record<RecurrenceType, string> = {
  variable: "Variável",
  fixed: "Fixa",
  installment: "Parcelada",
};

function formatDateTimeBR(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateBR(iso);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function TransactionDetailModal({
  transaction,
  onClose,
  accounts,
  categories,
}: TransactionDetailModalProps) {
  const [mode, setMode] = useState<"view" | "edit" | "amount">("view");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Edit form states
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [isPaid, setIsPaid] = useState(false);
  const [recurrenceType, setRecurrenceType] =
    useState<RecurrenceType>("variable");
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [destinationAccountId, setDestinationAccountId] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!transaction) return;
    setMode("view");
    setMenuOpen(false);
    setConfirmDeleteOpen(false);
    setError(null);
    setDescription(transaction.description);
    setAmount(String(transaction.amount));
    setDate(transaction.date.slice(0, 10));
    setIsPaid(transaction.is_paid);
    setRecurrenceType(transaction.recurrence_type);
    setCategoryId(transaction.category_id ?? "");
    setAccountId(transaction.account_id ?? "");
    setDestinationAccountId(transaction.destination_account_id ?? "");
    setNotes(transaction.notes ?? "");
  }, [transaction]);

  if (!transaction) return null;

  const account = accounts.find((a) => a.id === transaction.account_id);
  const destAccount = accounts.find(
    (a) => a.id === transaction.destination_account_id
  );
  const selectedCat = categories.find((c) => c.id === transaction.category_id);
  const parentCat = selectedCat?.parent_id
    ? categories.find((c) => c.id === selectedCat.parent_id)
    : null;

  const mainCategory = parentCat ?? selectedCat ?? null;
  const subCategory = parentCat ? selectedCat : null;

  const filteredCategories = categories.filter((c) =>
    transaction.type === "income" ? c.type === "income" : c.type === "expense"
  );

  const accentColor =
    transaction.type === "income"
      ? "text-emerald-600"
      : transaction.type === "transfer"
        ? "text-sky-600"
        : "text-rose-600";

  function handleTogglePaid() {
    if (!transaction || transaction.invoice_id) return;
    const next = !isPaid;
    setIsPaid(next);
    startTransition(async () => {
      const res = await toggleTransactionPaidAction(transaction.id, next);
      if (res.error) {
        setIsPaid(!next);
        setError(res.error);
      }
    });
  }

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!transaction) return;
    setError(null);

    startTransition(async () => {
      const res = await updateTransactionAction({
        id: transaction.id,
        description,
        amount: Number(amount.replace(",", ".")),
        date,
        is_paid: isPaid,
        recurrence_type: recurrenceType,
        category_id: transaction.type === "transfer" ? null : categoryId || null,
        account_id: transaction.invoice_id ? null : accountId || null,
        destination_account_id:
          transaction.type === "transfer" ? destinationAccountId || null : null,
        notes: notes || null,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setMode("view");
        onClose();
      }
    });
  }

  function handleQuickAmountSave(e: React.FormEvent) {
    e.preventDefault();
    if (!transaction) return;
    setError(null);

    startTransition(async () => {
      const res = await updateTransactionAmountAction(
        transaction.id,
        Number(amount.replace(",", "."))
      );
      if (res.error) {
        setError(res.error);
      } else {
        setMode("view");
        onClose();
      }
    });
  }

  function executeDelete(includeFutureInstallments: boolean) {
    if (!transaction) return;
    startTransition(async () => {
      if (
        includeFutureInstallments &&
        transaction.installment_group_id &&
        transaction.installment_current
      ) {
        await deleteTransactionAction(transaction.id, {
          groupId: transaction.installment_group_id,
          fromInstallment: transaction.installment_current,
        });
      } else {
        await deleteTransactionAction(transaction.id);
      }
      setConfirmDeleteOpen(false);
      onClose();
    });
  }

  function handleDelete() {
    setConfirmDeleteOpen(true);
  }

  function handleDuplicate() {
    if (!transaction) return;
    setMenuOpen(false);
    startTransition(async () => {
      const res = await duplicateTransactionAction(transaction.id);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  function handleTransform() {
    if (!transaction || transaction.type === "transfer" || transaction.invoice_id)
      return;
    const nextType = transaction.type === "expense" ? "income" : "expense";
    setMenuOpen(false);
    startTransition(async () => {
      const res = await transformTransactionTypeAction(transaction.id, nextType);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-slate-50 shadow-2xl"
        onClick={(e) => {
          e.stopPropagation();
          if (menuOpen) setMenuOpen(false);
        }}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-base font-bold text-slate-900">
              {mode === "edit"
                ? "Editar Lançamento"
                : mode === "amount"
                  ? "Alterar Valor"
                  : TYPE_TITLE[transaction.type]}
            </h2>
          </div>

          {mode === "view" && (
            <div className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode("edit")}
                title="Editar"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500 text-white shadow-xs transition hover:bg-rose-600"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleDelete}
                title="Excluir"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((v) => !v);
                }}
                title="Mais opções"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <MoreVertical className="h-4 w-4" />
              </button>

              {/* Dropdown Menu ⋮ */}
              {menuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-11 z-20 w-52 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setMode("edit");
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-4 w-4 text-slate-400" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      handleDelete();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    Excluir
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setMode("amount");
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <DollarSign className="h-4 w-4 text-slate-400" />
                    Alterar Valor
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2.5">
                      <Copy className="h-4 w-4 text-slate-400" />
                      Duplicar
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                  {transaction.type !== "transfer" && !transaction.invoice_id && (
                    <button
                      type="button"
                      onClick={handleTransform}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2.5">
                        <RefreshCw className="h-4 w-4 text-slate-400" />
                        Transformar em{" "}
                        {transaction.type === "expense" ? "Receita" : "Despesa"}
                      </span>
                    </button>
                  )}
                  {!transaction.invoice_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        handleTogglePaid();
                      }}
                      className="flex w-full items-center gap-2.5 border-t border-slate-100 px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded ${
                          isPaid
                            ? "bg-emerald-500 text-white"
                            : "border border-slate-300 bg-white"
                        }`}
                      >
                        {isPaid && <Check className="h-3 w-3" />}
                      </span>
                      Efetivada
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* MODO ALTERAR VALOR RÁPIDO */}
          {mode === "amount" && (
            <form
              onSubmit={handleQuickAmountSave}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <p className="text-sm font-semibold text-slate-800">
                {transaction.description}
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Novo Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-lg font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMode("view")}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Salvar Valor
                </button>
              </div>
            </form>
          )}

          {/* MODO EDIÇÃO COMPLETA */}
          {mode === "edit" && (
            <form
              onSubmit={handleSaveEdit}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Descrição
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Valor (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Data
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {!transaction.invoice_id && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className={transaction.type === "transfer" ? "" : "sm:col-span-2"}>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      {transaction.type === "transfer" ? "Conta de Origem" : "Conta"}
                    </label>
                    <select
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {transaction.type === "transfer" && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Conta de Destino
                      </label>
                      <select
                        value={destinationAccountId}
                        onChange={(e) => setDestinationAccountId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                      >
                        {accounts
                          .filter((a) => a.id !== accountId)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {transaction.type !== "transfer" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Categoria
                    </label>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="">Sem categoria</option>
                      {filteredCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Recorrência
                    </label>
                    <select
                      value={recurrenceType}
                      onChange={(e) =>
                        setRecurrenceType(e.target.value as RecurrenceType)
                      }
                      disabled={transaction.recurrence_type === "installment"}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                    >
                      <option value="variable">Variável</option>
                      <option value="fixed">Fixa</option>
                      {transaction.recurrence_type === "installment" && (
                        <option value="installment">Parcelada</option>
                      )}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Detalhes adicionais..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMode("view")}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Salvar Alterações
                </button>
              </div>
            </form>
          )}

          {/* MODO VISUALIZAÇÃO (igual às 3 imagens de referência) */}
          {mode === "view" && (
            <>
              {/* Card Principal: Descrição + Valor */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-base font-bold text-slate-900">
                    {transaction.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMode("amount")}
                    title="Alterar valor rapidamente"
                    className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
                <p className={`mt-4 text-right text-2xl font-extrabold ${accentColor}`}>
                  {formatCurrency(transaction.amount)}
                </p>
              </div>

              {/* Detalhes */}
              <div>
                <p className="mb-2 px-1 text-xs font-semibold text-slate-500">
                  Detalhes
                </p>
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Situação</span>
                    {isPaid ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                        <Check className="h-4 w-4" /> Efetivada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                        <Clock className="h-4 w-4" /> Pendente
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Recorrência</span>
                    <span className="font-semibold text-slate-900">
                      {RECURRENCE_LABEL[transaction.recurrence_type]}
                      {transaction.installment_current &&
                        transaction.installment_total &&
                        ` (${transaction.installment_current}/${transaction.installment_total})`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">
                      {transaction.type === "transfer" ? "Contas" : "Conta"}
                    </span>
                    <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
                      <Landmark className="h-3.5 w-3.5 text-slate-500" />
                      {transaction.type === "transfer"
                        ? `${account?.name ?? "Origem"} → ${destAccount?.name ?? "Destino"}`
                        : (account?.name ?? "Cartão de Crédito")}
                    </span>
                  </div>
                </div>
              </div>

              {/* Datas */}
              <div>
                <p className="mb-2 px-1 text-xs font-semibold text-slate-500">
                  Datas
                </p>
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Data de Lançamento</span>
                    <span className="font-medium text-slate-900">
                      {formatDateTimeBR(transaction.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Data de Vencimento</span>
                    <span className="font-medium text-slate-900">
                      {formatDateBR(transaction.date)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Data de Efetivação</span>
                    <span className="font-medium text-slate-900">
                      {isPaid ? formatDateBR(transaction.date) : "Pendente"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mais informações */}
              <div>
                <p className="mb-2 px-1 text-xs font-semibold text-slate-500">
                  Mais informações
                </p>
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-2xs">
                  {transaction.type !== "transfer" && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Categoria</span>
                        {mainCategory ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-semibold text-white"
                            style={{ backgroundColor: mainCategory.color }}
                          >
                            {mainCategory.name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Nenhuma</span>
                        )}
                      </div>

                      {subCategory && (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Subcategoria</span>
                          <span className="rounded-full bg-slate-200 px-3 py-0.5 text-xs font-semibold text-slate-700">
                            {subCategory.name}
                          </span>
                        </div>
                      )}
                    </>
                  )}

                  <div>
                    <p className="text-slate-500">Observações</p>
                    <p className="mt-0.5 text-xs font-medium text-slate-800">
                      {transaction.notes || "Nenhuma"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Ações */}
              {!transaction.invoice_id && (
                <div>
                  <p className="mb-2 px-1 text-xs font-semibold text-slate-500">
                    Ações
                  </p>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleTogglePaid}
                      className="flex w-full items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
                        <CheckCircle2 className="h-4 w-4 text-slate-500" />
                        Efetivada
                      </span>
                      <span
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                          isPaid ? "bg-emerald-500" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                            isPaid ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <p className="text-right text-[11px] text-slate-400">
                Criado em {formatDateTimeBR(transaction.created_at)}
              </p>
            </>
          )}
        </div>
      </div>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Excluir lançamento"
        description={
          transaction.installment_group_id &&
          transaction.installment_current &&
          transaction.installment_total
            ? `Esta é a parcela ${transaction.installment_current}/${transaction.installment_total} de "${transaction.description}". Deseja excluir apenas esta parcela ou também as próximas?`
            : `Tem certeza que deseja excluir "${transaction.description}" (${formatCurrency(transaction.amount)})? Esta ação não pode ser desfeita.`
        }
        confirmLabel={
          transaction.installment_group_id
            ? "Esta e próximas"
            : "Excluir"
        }
        secondaryLabel={
          transaction.installment_group_id ? "Apenas esta" : undefined
        }
        loading={isPending}
        onConfirm={() => executeDelete(Boolean(transaction.installment_group_id))}
        onSecondary={() => executeDelete(false)}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
