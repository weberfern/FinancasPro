"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { X, Loader2, Sparkles } from "lucide-react";
import { createTransactionAction } from "@/lib/actions";
import { formatCurrency, toISODate } from "@/lib/format";
import type {
  Account,
  Category,
  CreditCard,
  RecurrenceType,
  Transaction,
  TransactionType,
} from "@/types/finance";

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  categories: Category[];
  creditCards: CreditCard[];
  transactions?: Transaction[];
  defaultType?: TransactionType;
  defaultAccountId?: string;
  defaultCardId?: string;
}

export function TransactionModal({
  open,
  onClose,
  accounts,
  categories,
  creditCards,
  transactions = [],
  defaultType = "expense",
  defaultAccountId,
  defaultCardId,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>(defaultType);
  const [paymentSource, setPaymentSource] = useState<"account" | "card">(
    defaultCardId ? "card" : "account"
  );
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [isPaid, setIsPaid] = useState(true);
  const [recurrenceType, setRecurrenceType] =
    useState<RecurrenceType>("variable");
  const [installmentTotal, setInstallmentTotal] = useState("2");
  const [installmentValueMode, setInstallmentValueMode] = useState<
    "total" | "per_installment"
  >("total");
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState(
    defaultAccountId ?? accounts[0]?.id ?? ""
  );
  const [destinationAccountId, setDestinationAccountId] = useState(
    accounts[1]?.id ?? ""
  );
  const [creditCardId, setCreditCardId] = useState(
    defaultCardId ?? creditCards[0]?.id ?? ""
  );
  const [notes, setNotes] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setType(defaultType);
    setPaymentSource(defaultType === "expense" && defaultCardId ? "card" : "account");
    const firstAcc = defaultAccountId ?? accounts[0]?.id ?? "";
    setAccountId(firstAcc);
    const secondAcc = accounts.find((a) => a.id !== firstAcc)?.id ?? "";
    setDestinationAccountId(secondAcc);
    setCreditCardId(defaultCardId ?? creditCards[0]?.id ?? "");
    setShowSuggestions(false);
    setError(null);
  }, [open, defaultType, defaultAccountId, defaultCardId, accounts, creditCards]);

  // Sugestões inteligentes baseadas nas últimas transações cadastradas com o mesmo nome
  const suggestions = useMemo(() => {
    const q = description
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (q.length < 2 || !transactions.length) return [];

    const seen = new Set<string>();
    const matches: Transaction[] = [];

    // Prioriza transações do mesmo tipo (ex.: Despesa → Despesa) e mais recentes primeiro
    const sorted = [...transactions]
      .filter((t) => !t.is_invoice_payment)
      .sort((a, b) => {
        const typeScoreA = a.type === type ? 0 : 1;
        const typeScoreB = b.type === type ? 0 : 1;
        if (typeScoreA !== typeScoreB) return typeScoreA - typeScoreB;
        return b.date.localeCompare(a.date);
      });

    for (const tx of sorted) {
      const normDesc = tx.description
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
      if (!normDesc.includes(q)) continue;
      if (seen.has(normDesc)) continue;
      seen.add(normDesc);
      matches.push(tx);
      if (matches.length >= 5) break;
    }

    return matches;
  }, [description, transactions, type]);

  function applySuggestion(tx: Transaction) {
    setDescription(tx.description);
    setAmount(String(tx.amount));
    if (tx.type === "income" || tx.type === "expense" || tx.type === "transfer") {
      setType(tx.type);
    }
    if (tx.invoice_id) {
      setPaymentSource("card");
      if (creditCards[0]?.id) setCreditCardId(creditCards[0].id);
    } else if (tx.account_id) {
      setPaymentSource("account");
      setAccountId(tx.account_id);
      if (tx.type === "transfer" && tx.destination_account_id) {
        setDestinationAccountId(tx.destination_account_id);
      }
    }
    setCategoryId(tx.category_id ?? "");
    if (tx.recurrence_type === "fixed" || tx.recurrence_type === "variable") {
      setRecurrenceType(tx.recurrence_type);
    }
    if (tx.notes) setNotes(tx.notes);
    setShowSuggestions(false);
  }

  if (!open) return null;

  const filteredCategories = categories.filter((c) =>
    type === "income" ? c.type === "income" : c.type === "expense"
  );

  const parsedPreviewAmount = Number(amount.replace(",", "."));
  const parsedInstallmentCount = Math.max(
    2,
    Math.min(60, Number(installmentTotal) || 2)
  );
  const hasValidPreview =
    type !== "transfer" &&
    recurrenceType === "installment" &&
    Number.isFinite(parsedPreviewAmount) &&
    parsedPreviewAmount > 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amount.replace(",", "."));
    if (!description.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Informe uma descrição e um valor válido maior que zero.");
      return;
    }

    const useCard = type === "expense" && paymentSource === "card";

    startTransition(async () => {
      const res = await createTransactionAction({
        type,
        description,
        amount: parsedAmount,
        date,
        is_paid: useCard ? false : isPaid,
        recurrence_type: type === "transfer" ? "variable" : recurrenceType,
        installment_total:
          recurrenceType === "installment" ? Number(installmentTotal) : undefined,
        installment_value_mode:
          recurrenceType === "installment" ? installmentValueMode : undefined,
        category_id: type === "transfer" ? null : categoryId || null,
        account_id: useCard ? null : accountId || null,
        destination_account_id:
          type === "transfer" ? destinationAccountId || null : null,
        credit_card_id: useCard ? creditCardId || null : null,
        notes: notes || null,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setDescription("");
        setAmount("");
        setNotes("");
        onClose();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Novo Lançamento</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tipo de transação */}
        <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1">
          {(
            [
              { id: "expense", label: "Despesa", activeClass: "bg-rose-600 text-white" },
              { id: "income", label: "Receita", activeClass: "bg-emerald-600 text-white" },
              { id: "transfer", label: "Transferência", activeClass: "bg-sky-600 text-white" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setType(tab.id);
                if (tab.id !== "expense") setPaymentSource("account");
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                type === tab.id
                  ? `${tab.activeClass} shadow-xs`
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {type === "expense" && creditCards.length > 0 && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPaymentSource("account")}
                className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  paymentSource === "account"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                Conta / Débito
              </button>
              <button
                type="button"
                onClick={() => setPaymentSource("card")}
                className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  paymentSource === "card"
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                Cartão de Crédito
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="relative sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Descrição
              </label>
              <input
                type="text"
                required
                value={description}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => {
                  // Delay curto para permitir clique na sugestão antes de fechar
                  setTimeout(() => setShowSuggestions(false), 160);
                }}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Ex.: Praia, Supermercado, Salário..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />

              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-emerald-200 bg-white shadow-xl">
                  <div className="flex items-center gap-1.5 border-b border-slate-100 bg-emerald-50/70 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                    <Sparkles className="h-3 w-3" />
                    Sugestões do seu histórico (preenche tudo)
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {suggestions.map((tx) => {
                      const accName = tx.account_id
                        ? accounts.find((a) => a.id === tx.account_id)?.name
                        : "Cartão";
                      const catName = tx.category_id
                        ? categories.find((c) => c.id === tx.category_id)?.name
                        : null;
                      return (
                        <li key={tx.id}>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applySuggestion(tx);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-emerald-50"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {tx.description}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {accName ?? "Conta"}
                                {catName ? ` · ${catName}` : ""}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 font-bold ${
                                tx.type === "income"
                                  ? "text-emerald-600"
                                  : tx.type === "transfer"
                                    ? "text-sky-600"
                                    : "text-rose-600"
                              }`}
                            >
                              {formatCurrency(tx.amount)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Valor{" "}
                {type !== "transfer" && recurrenceType === "installment"
                  ? installmentValueMode === "per_installment"
                    ? "(da parcela)"
                    : "(total)"
                  : "(R$)"}
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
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

          {/* Conta ou Cartão */}
          {type === "expense" && paymentSource === "card" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Cartão de Crédito
              </label>
              <select
                value={creditCardId}
                onChange={(e) => setCreditCardId(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                {creditCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (fecha dia {c.closing_day})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={type === "transfer" ? "" : "sm:col-span-2"}>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {type === "transfer" ? "Conta de Origem" : "Conta"}
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {type === "transfer" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Conta de Destino
                  </label>
                  <select
                    value={destinationAccountId}
                    onChange={(e) => setDestinationAccountId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Selecione...</option>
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

          {/* Categoria e Recorrência */}
          {type !== "transfer" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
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
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Recorrência
                </label>
                <select
                  value={recurrenceType}
                  onChange={(e) =>
                    setRecurrenceType(e.target.value as RecurrenceType)
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  <option value="variable">Variável</option>
                  <option value="fixed">Fixa</option>
                  <option value="installment">Parcelada</option>
                </select>
              </div>
            </div>
          )}

          {type !== "transfer" && recurrenceType === "installment" && (
            <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-white p-1 ring-1 ring-indigo-100">
                <button
                  type="button"
                  onClick={() => setInstallmentValueMode("total")}
                  className={`rounded-md py-1.5 text-xs font-semibold transition ${
                    installmentValueMode === "total"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Valor total
                </button>
                <button
                  type="button"
                  onClick={() => setInstallmentValueMode("per_installment")}
                  className={`rounded-md py-1.5 text-xs font-semibold transition ${
                    installmentValueMode === "per_installment"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Valor da parcela
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Número de parcelas (ex.: 12 para 1/12 até 12/12)
                </label>
                <input
                  type="number"
                  min={2}
                  max={60}
                  value={installmentTotal}
                  onChange={(e) => setInstallmentTotal(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {hasValidPreview && (
                <p className="text-xs font-medium text-indigo-800">
                  {installmentValueMode === "per_installment" ? (
                    <>
                      Serão {parsedInstallmentCount}x de{" "}
                      <strong>{formatCurrency(parsedPreviewAmount)}</strong> ·
                      Total:{" "}
                      <strong>
                        {formatCurrency(
                          parsedPreviewAmount * parsedInstallmentCount
                        )}
                      </strong>
                    </>
                  ) : (
                    <>
                      Serão {parsedInstallmentCount}x de{" "}
                      <strong>
                        {formatCurrency(
                          parsedPreviewAmount / parsedInstallmentCount
                        )}
                      </strong>{" "}
                      · Total:{" "}
                      <strong>{formatCurrency(parsedPreviewAmount)}</strong>
                    </>
                  )}
                </p>
              )}
            </div>
          )}

          {!(type === "expense" && paymentSource === "card") && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <input
                type="checkbox"
                checked={isPaid}
                onChange={(e) => setIsPaid(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs font-medium text-slate-700">
                Lançamento já efetivado (impacta o Saldo Atual imediatamente)
              </span>
            </label>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
