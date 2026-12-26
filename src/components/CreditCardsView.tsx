"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  CreditCard as CardIcon,
  Plus,
  CheckCircle2,
  Lock,
  RotateCcw,
  X,
  Loader2,
  Receipt,
  Upload,
  Tag,
  Pencil,
  Archive,
  CalendarPlus,
  Layers,
  FastForward,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TransactionModal } from "@/components/TransactionModal";
import { TransactionDetailModal } from "@/components/TransactionDetailModal";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ImportCardCsvModal } from "@/components/ImportCardCsvModal";
import { Pagination } from "@/components/Pagination";
import {
  computeCardInstallmentPlans,
  computeInvoiceDailyGroups,
  type CardInstallmentPlan,
} from "@/lib/finance-engine";
import {
  archiveCreditCardAction,
  closeInvoiceAction,
  createCreditCardAction,
  payInvoiceAction,
  projectInvoiceFutureTransactionsAction,
  reopenInvoiceAction,
  settleCardInstallmentsAction,
  updateCreditCardAction,
} from "@/lib/actions";
import {
  formatCurrency,
  formatDateBR,
  formatMonthYear,
  toISODate,
} from "@/lib/format";
import type {
  Account,
  Category,
  CreditCardSummary,
  Invoice,
  InvoiceStatus,
  Transaction,
  UserProfile,
} from "@/types/finance";

interface CreditCardsViewProps {
  user: UserProfile;
  month: number;
  year: number;
  cards: CreditCardSummary[];
  accounts: Account[];
  categories: Category[];
  invoices: Invoice[];
  transactions: Transaction[];
}

const STATUS_BADGES: Record<
  InvoiceStatus,
  { label: string; className: string }
> = {
  open: { label: "Aberta", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  closed: {
    label: "Fechada",
    className: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  paid: {
    label: "Paga",
    className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
};

export function CreditCardsView({
  user,
  month,
  year,
  cards,
  accounts,
  categories,
  invoices,
  transactions,
}: CreditCardsViewProps) {
  const [selectedCardId, setSelectedCardId] = useState<string>(
    cards[0]?.id ?? ""
  );
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCardSummary | null>(null);
  const [cardToArchive, setCardToArchive] = useState<CreditCardSummary | null>(
    null
  );
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"invoice" | "installments">("invoice");
  const [planToSettle, setPlanToSettle] = useState<CardInstallmentPlan | null>(null);
  const [discountPercent, setDiscountPercent] = useState("0");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [invoiceToReopen, setInvoiceToReopen] = useState<string | null>(null);

  // Novo cartão form
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("mastercard");
  const [creditLimit, setCreditLimit] = useState("5000");
  const [closingDay, setClosingDay] = useState("25");
  const [dueDay, setDueDay] = useState("5");
  const [paymentAccountId, setPaymentAccountId] = useState(accounts[0]?.id ?? "");
  const [color, setColor] = useState("#4f46e5");
  const [error, setError] = useState<string | null>(null);
  const [projectionFeedback, setProjectionFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const selectedCard =
    cards.find((c) => c.id === selectedCardId) ?? cards[0] ?? null;

  const invoiceTransactions = useMemo(() => {
    if (!selectedCard?.currentInvoice) return [];
    return transactions
      .filter((tx) => tx.invoice_id === selectedCard.currentInvoice?.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [selectedCard, transactions]);

  const invoiceDailyGroups = useMemo(
    () => computeInvoiceDailyGroups(invoiceTransactions),
    [invoiceTransactions]
  );

  const installmentPlans = useMemo(() => {
    if (!selectedCard) return [];
    return computeCardInstallmentPlans(selectedCard.id, invoices, transactions);
  }, [selectedCard, invoices, transactions]);

  const totalInstallmentsRemaining = installmentPlans.reduce(
    (sum, p) => sum + p.remainingAmount,
    0
  );

  function confirmSettlePlan() {
    if (!selectedCard || !planToSettle) return;
    const pct = Math.max(0, Math.min(90, Number(discountPercent.replace(",", ".")) || 0));
    const discountAmount = Number(
      ((planToSettle.remainingAmount * pct) / 100).toFixed(2)
    );

    startTransition(async () => {
      const res = await settleCardInstallmentsAction({
        creditCardId: selectedCard.id,
        targetMonth: month,
        targetYear: year,
        baseDescription: planToSettle.baseDescription,
        remainingTransactionIds: planToSettle.remainingTransactionIds,
        discountAmount,
      });
      if (res.error) {
        setProjectionFeedback(`Erro: ${res.error}`);
      } else {
        setProjectionFeedback(
          `Parcelamento "${planToSettle.baseDescription}" adiantado para ${formatMonthYear(month, year)}${
            discountAmount > 0 ? ` com desconto de ${formatCurrency(discountAmount)}` : ""
          }!`
        );
      }
      setPlanToSettle(null);
      setDiscountPercent("0");
    });
  }

  useEffect(() => {
    setPage(1);
  }, [selectedCardId, month, year, pageSize]);

  const totalInvoiceItems = invoiceTransactions.length;
  const totalInvoicePages = Math.max(1, Math.ceil(totalInvoiceItems / pageSize));
  const safeInvoicePage = Math.min(page, totalInvoicePages);

  // Pagina do lançamento mais recente → mais antigo preservando o subtotal diário da fatura
  const paginatedInvoiceGroups = useMemo(() => {
    const start = (safeInvoicePage - 1) * pageSize;
    const end = start + pageSize;
    let cursor = 0;
    const result: typeof invoiceDailyGroups = [];

    for (const g of invoiceDailyGroups) {
      const gStart = cursor;
      const gEnd = cursor + g.items.length;
      cursor = gEnd;

      if (gEnd <= start || gStart >= end) continue;
      const sliceStart = Math.max(0, start - gStart);
      const sliceEnd = Math.min(g.items.length, end - gStart);
      result.push({ ...g, items: g.items.slice(sliceStart, sliceEnd) });
    }
    return result;
  }, [invoiceDailyGroups, safeInvoicePage, pageSize]);

  const selectedTx = useMemo(
    () => transactions.find((t) => t.id === selectedTxId) ?? null,
    [transactions, selectedTxId]
  );

  function openNewCardModal() {
    setEditingCard(null);
    setName("");
    setBrand("mastercard");
    setCreditLimit("5000");
    setClosingDay("25");
    setDueDay("5");
    setPaymentAccountId(accounts[0]?.id ?? "");
    setColor("#4f46e5");
    setError(null);
    setCardModalOpen(true);
  }

  function openEditCardModal(card: CreditCardSummary) {
    setEditingCard(card);
    setName(card.name);
    setBrand(card.brand);
    setCreditLimit(String(card.credit_limit));
    setClosingDay(String(card.closing_day));
    setDueDay(String(card.due_day));
    setPaymentAccountId(card.payment_account_id);
    setColor(card.color);
    setError(null);
    setCardModalOpen(true);
  }

  function handleSaveCard(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const payload = {
        name,
        brand,
        credit_limit: Number(creditLimit.replace(",", ".")) || 0,
        closing_day: Number(closingDay),
        due_day: Number(dueDay),
        payment_account_id: paymentAccountId,
        color,
      };
      const res = editingCard
        ? await updateCreditCardAction({ id: editingCard.id, ...payload })
        : await createCreditCardAction(payload);

      if (res.error) {
        setError(res.error);
      } else {
        setCardModalOpen(false);
        setEditingCard(null);
      }
    });
  }

  function confirmArchiveCard() {
    if (!cardToArchive) return;
    startTransition(async () => {
      await archiveCreditCardAction(cardToArchive.id);
      setCardToArchive(null);
      setCardModalOpen(false);
      setEditingCard(null);
    });
  }

  function handleCloseInvoice(invoiceId: string) {
    startTransition(async () => {
      await closeInvoiceAction(invoiceId);
    });
  }

  function handlePayInvoice() {
    if (!selectedCard?.currentInvoice) return;
    startTransition(async () => {
      await payInvoiceAction({
        invoiceId: selectedCard.currentInvoice!.id,
        paymentAccountId: selectedCard.payment_account_id,
        cardName: selectedCard.name,
        referenceLabel: formatMonthYear(month, year),
        totalAmount: selectedCard.currentInvoiceTotal,
        paymentDate: toISODate(new Date()),
      });
    });
  }

  function handleProjectFuture(invoiceId: string) {
    setProjectionFeedback(null);
    startTransition(async () => {
      const res = await projectInvoiceFutureTransactionsAction(invoiceId, 11);
      if (res.error) {
        setProjectionFeedback(`Erro: ${res.error}`);
      } else {
        setProjectionFeedback(
          res.projectedCount && res.projectedCount > 0
            ? `${res.projectedCount} lançamento(s) futuro(s) projetado(s) nas próximas faturas!`
            : "Todas as parcelas e recorrências desta fatura já estão projetadas."
        );
      }
    });
  }

  function confirmReopenInvoice() {
    if (!invoiceToReopen) return;
    startTransition(async () => {
      await reopenInvoiceAction(invoiceToReopen);
      setInvoiceToReopen(null);
    });
  }

  return (
    <AppShell
      user={user}
      month={month}
      year={year}
      title="Cartões de Crédito"
      subtitle="Limites, ciclo de faturas (aberta, fechada, paga) e extrato detalhado"
      onQuickNewTransaction={
        cards.length > 0 ? () => setTxModalOpen(true) : undefined
      }
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {cards.length} cartão(ões) ativo(s) · Use o seletor de mês acima para
          alternar a fatura mensal
        </p>
        <div className="flex items-center gap-2">
          {selectedCard && (
            <>
              <button
                type="button"
                onClick={() => openEditCardModal(selectedCard)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" />
                Editar Cartão
              </button>
              <button
                type="button"
                onClick={() => setCsvModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
              >
                <Upload className="h-4 w-4" />
                Importar CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={openNewCardModal}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Novo Cartão
          </button>
        </div>
      </div>

      {/* Grid de Cartões */}
      {cards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <CardIcon className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">
            Nenhum cartão cadastrado ainda
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Cadastre seu cartão para controlar limite, fechamento, vencimento e faturas.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((card) => {
              const usedPercent =
                card.credit_limit > 0
                  ? Math.min(100, Math.round((card.openAmount / card.credit_limit) * 100))
                  : 0;
              const status = card.currentInvoice?.status ?? "open";
              const badge = STATUS_BADGES[status];
              const isSelected = selectedCard?.id === card.id;

              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSelectedCardId(card.id)}
                  className={`rounded-2xl border bg-white p-5 text-left transition ${
                    isSelected
                      ? "border-indigo-500 ring-2 ring-indigo-500/20"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: card.color }}
                      >
                        <CardIcon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900">{card.name}</p>
                        <p className="text-[11px] uppercase text-slate-400">
                          {card.brand} · Conta: {card.paymentAccountName}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-slate-400">Limite Total</p>
                      <p className="font-semibold text-slate-800">
                        {formatCurrency(card.credit_limit)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Em Aberto</p>
                      <p className="font-semibold text-rose-600">
                        {formatCurrency(card.openAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Disponível</p>
                      <p className="font-semibold text-emerald-600">
                        {formatCurrency(card.availableLimit)}
                      </p>
                    </div>
                  </div>

                  {/* Barra de uso do limite */}
                  <div className="mt-3">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          usedPercent > 85 ? "bg-rose-500" : "bg-indigo-600"
                        }`}
                        style={{ width: `${usedPercent}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
                      <span>Fecha dia {card.closing_day}</span>
                      <span>Vence dia {card.due_day}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Seletor entre Fatura do mês e Parcelamentos Ativos */}
          {selectedCard && (
            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="mb-4 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode("invoice")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    viewMode === "invoice"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Fatura do mês
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("installments")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    viewMode === "installments"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Parcelamentos ({installmentPlans.length})
                </button>
              </div>

              {viewMode === "installments" ? (
                <div>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3">
                    <div>
                      <p className="text-xs font-semibold text-indigo-900">
                        Total necessário para quitar todos os parcelamentos
                      </p>
                      <p className="text-[11px] text-indigo-700/80">
                        {installmentPlans.length} compra(s) parcelada(s) em aberto
                      </p>
                    </div>
                    <p className="text-xl font-bold text-indigo-700">
                      {formatCurrency(totalInstallmentsRemaining)}
                    </p>
                  </div>

                  {projectionFeedback && (
                    <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-medium text-indigo-800">
                      {projectionFeedback}
                    </div>
                  )}

                  {installmentPlans.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Nenhum parcelamento ativo neste cartão.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {installmentPlans.map((plan) => {
                        const progress = Math.min(
                          100,
                          Math.round((plan.paidCount / plan.totalInstallments) * 100)
                        );
                        return (
                          <div
                            key={plan.groupKey}
                            className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-indigo-200"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900">
                                  {plan.baseDescription}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {plan.totalInstallments}x de{" "}
                                  <strong>
                                    {formatCurrency(plan.installmentAmount)}
                                  </strong>
                                  {plan.cardSuffix ? ` · ${plan.cardSuffix}` : ""}
                                  {plan.nextDueDate
                                    ? ` · Próx. venc. ${formatDateBR(plan.nextDueDate)}`
                                    : ""}
                                </p>
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <p className="text-[10px] font-semibold uppercase text-slate-400">
                                    Quitar tudo agora
                                  </p>
                                  <p className="text-base font-bold text-rose-600">
                                    {formatCurrency(plan.remainingAmount)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDiscountPercent("0");
                                    setPlanToSettle(plan);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                                >
                                  <FastForward className="h-3.5 w-3.5" />
                                  Adiantar
                                </button>
                              </div>
                            </div>

                            <div className="mt-3">
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-indigo-600"
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                              <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                                <span>
                                  {plan.paidCount} de {plan.totalInstallments}{" "}
                                  paga(s)
                                </span>
                                <span className="font-semibold text-slate-700">
                                  Faltam {plan.remainingCount} parcela(s)
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Fatura {selectedCard.name} — {formatMonthYear(month, year)}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {selectedCard.currentInvoice ? (
                      <>
                        Fechamento:{" "}
                        {formatDateBR(selectedCard.currentInvoice.closing_date)} ·
                        Vencimento:{" "}
                        {formatDateBR(selectedCard.currentInvoice.due_date)}
                      </>
                    ) : (
                      "Sem lançamentos nesta competência."
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right">
                    <p className="text-[11px] uppercase text-slate-400">
                      Total da Fatura
                    </p>
                    <p className="text-xl font-bold text-slate-900">
                      {formatCurrency(selectedCard.currentInvoiceTotal)}
                    </p>
                  </div>

                  {selectedCard.currentInvoice && (
                    <div className="flex flex-wrap gap-2">
                      {invoiceTransactions.length > 0 && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleProjectFuture(selectedCard.currentInvoice!.id)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          Projetar próximas faturas
                        </button>
                      )}
                      {selectedCard.currentInvoice.status === "open" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleCloseInvoice(selectedCard.currentInvoice!.id)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Fechar Fatura
                        </button>
                      )}

                      {selectedCard.currentInvoice.status !== "paid" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={handlePayInvoice}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Pagar Fatura
                        </button>
                      )}

                      {selectedCard.currentInvoice.status === "paid" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            setInvoiceToReopen(selectedCard.currentInvoice!.id)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Estornar Pagamento
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {projectionFeedback && (
                <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-medium text-indigo-800">
                  {projectionFeedback}
                </div>
              )}

              {paginatedInvoiceGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-slate-400">
                  <Receipt className="mb-2 h-8 w-8 text-slate-300" />
                  Nenhuma compra registrada nesta fatura.
                </div>
              ) : (
                <div className="mt-5 space-y-6">
                  {paginatedInvoiceGroups.map((group) => (
                    <div key={group.date}>
                      <div className="mb-3 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700">
                        {group.dayLabel}
                      </div>

                      <div className="relative ml-4 space-y-2.5 border-l-2 border-slate-100 pl-5">
                        {group.items.map((tx) => {
                          const cat = tx.category_id
                            ? categoryMap.get(tx.category_id)
                            : null;
                          const isCredit = tx.type === "income";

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
                                  style={{
                                    backgroundColor: isCredit
                                      ? "#10b981"
                                      : (cat?.color ?? "#64748b"),
                                  }}
                                >
                                  <Tag className="h-4 w-4" />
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
                                  <p className="truncate text-xs text-slate-400">
                                    {selectedCard.paymentAccountName}
                                    {cat ? ` · ${cat.name}` : ""}
                                    {tx.notes ? ` · ${tx.notes}` : ""}
                                  </p>
                                </div>
                              </div>

                              <span
                                className={`shrink-0 text-sm font-bold ${
                                  isCredit
                                    ? "text-emerald-600"
                                    : "text-rose-600"
                                }`}
                              >
                                {isCredit ? "+" : "-"}
                                {formatCurrency(tx.amount).replace(/^R\$\s?/, "")}
                              </span>
                            </div>
                          );
                        })}

                        <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                          <span className="flex items-center gap-2 font-semibold text-slate-700">
                            <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                            Fatura
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatCurrency(group.runningInvoiceTotal).replace(
                              /^R\$\s?/,
                              ""
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  <Pagination
                    page={safeInvoicePage}
                    pageSize={pageSize}
                    totalItems={totalInvoiceItems}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
                    pageSizeOptions={[10, 15, 25, 50]}
                  />
                </div>
              )}
                </>
              )}
            </section>
          )}
        </>
      )}

      {/* Modal Novo / Editar Cartão */}
      {cardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingCard
                  ? "Editar Cartão de Crédito"
                  : "Novo Cartão de Crédito"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setCardModalOpen(false);
                  setEditingCard(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCard} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nome do Cartão
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Nubank Ultravioleta, Itaú Black..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Bandeira
                  </label>
                  <select
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="mastercard">Mastercard</option>
                    <option value="visa">Visa</option>
                    <option value="elo">Elo</option>
                    <option value="amex">Amex</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Limite Total (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Dia de Fechamento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={closingDay}
                    onChange={(e) => setClosingDay(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Dia de Vencimento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Conta de Pagamento Vinculada
                </label>
                <select
                  value={paymentAccountId}
                  onChange={(e) => setPaymentAccountId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Cor do Cartão
                </label>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-9 w-16 cursor-pointer rounded-lg border border-slate-200"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-2">
                {editingCard ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setCardToArchive(editingCard)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Arquivar
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCardModalOpen(false);
                      setEditingCard(null);
                    }}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingCard ? "Salvar Alterações" : "Salvar Cartão"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        accounts={accounts}
        categories={categories}
        creditCards={cards}
        transactions={transactions}
        defaultType="expense"
        defaultCardId={selectedCard?.id}
      />

      <ConfirmModal
        open={Boolean(invoiceToReopen)}
        title="Estornar pagamento da fatura"
        description="O lançamento de débito na conta de pagamento será removido e a fatura voltará para o status Fechada. Deseja continuar?"
        confirmLabel="Estornar Pagamento"
        variant="warning"
        loading={isPending}
        onConfirm={confirmReopenInvoice}
        onCancel={() => setInvoiceToReopen(null)}
      />

      <ConfirmModal
        open={Boolean(cardToArchive)}
        title="Arquivar cartão de crédito"
        description={`Deseja arquivar o cartão "${cardToArchive?.name ?? ""}"? O histórico de faturas e lançamentos será preservado.`}
        confirmLabel="Arquivar Cartão"
        variant="warning"
        loading={isPending}
        onConfirm={confirmArchiveCard}
        onCancel={() => setCardToArchive(null)}
      />

      {selectedCard && (
        <ImportCardCsvModal
          open={csvModalOpen}
          onClose={() => setCsvModalOpen(false)}
          card={selectedCard}
          month={month}
          year={year}
          categories={categories}
          invoices={invoices}
          transactions={transactions}
        />
      )}

      {/* Modal Simular / Adiantar Parcelamento */}
      {planToSettle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => setPlanToSettle(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Adiantar / Quitar Parcelamento
              </h2>
              <button
                type="button"
                onClick={() => setPlanToSettle(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-sm font-semibold text-slate-800">
              {planToSettle.baseDescription}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {planToSettle.remainingCount} parcela(s) restante(s) de{" "}
              {formatCurrency(planToSettle.installmentAmount)} serão trazidas para
              a fatura de <strong>{formatMonthYear(month, year)}</strong>.
            </p>

            <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-600">Valor total sem desconto</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(planToSettle.remainingAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-600">
                  Desconto de antecipação (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={90}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-semibold"
                />
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm">
                <span className="font-bold text-slate-800">
                  Valor a desembolsar
                </span>
                <span className="font-extrabold text-emerald-600">
                  {formatCurrency(
                    planToSettle.remainingAmount *
                      (1 -
                        Math.max(
                          0,
                          Math.min(
                            90,
                            Number(discountPercent.replace(",", ".")) || 0
                          )
                        ) /
                          100)
                  )}
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlanToSettle(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={confirmSettlePlan}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirmar Antecipação
              </button>
            </div>
          </div>
        </div>
      )}

      <TransactionDetailModal
        transaction={selectedTx}
        onClose={() => setSelectedTxId(null)}
        accounts={accounts}
        categories={categories}
      />
    </AppShell>
  );
}
