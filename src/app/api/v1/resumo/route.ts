import { NextResponse, type NextRequest } from "next/server";
import { authenticateMuseRequest } from "@/lib/muse-auth";
import {
  computeAccountBalances,
  computeCreditCardSummaries,
  computeDashboardSummary,
} from "@/lib/finance-engine";
import type {
  Account,
  Category,
  CreditCard,
  Invoice,
  Transaction,
} from "@/types/finance";

export const dynamic = "force-dynamic";

/**
 * API HTTP/JSON somente-leitura para integração externa (ex.: Muse / automações).
 * Autenticação: Header `Authorization: Bearer <FINANCAS_API_TOKEN>`
 */
export async function GET(request: NextRequest) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const { supabase, userId } = auth;
  const { searchParams } = request.nextUrl;
  const now = new Date();
  const month = Math.min(
    12,
    Math.max(1, Number(searchParams.get("month")) || now.getMonth() + 1)
  );
  const year = Number(searchParams.get("year")) || now.getFullYear();

  const [accountsRes, categoriesRes, cardsRes, invoicesRes, transactionsRes] =
    await Promise.all([
      supabase
        .from("accounts")
        .select("*")
        .eq("user_id", userId)
        .eq("is_archived", false)
        .order("created_at", { ascending: true }),
      supabase
        .from("categories")
        .select("*")
        .eq("user_id", userId)
        .eq("is_archived", false),
      supabase
        .from("credit_cards")
        .select("*")
        .eq("user_id", userId)
        .eq("is_archived", false),
      supabase
        .from("invoices")
        .select("*")
        .eq("user_id", userId)
        .order("reference_year", { ascending: false })
        .order("reference_month", { ascending: false }),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

  const accounts = (accountsRes.data ?? []) as Account[];
  const categories = (categoriesRes.data ?? []) as Category[];
  const cards = (cardsRes.data ?? []) as CreditCard[];
  const invoices = (invoicesRes.data ?? []) as Invoice[];
  const transactions = (transactionsRes.data ?? []) as Transaction[];
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const dashboard = computeDashboardSummary(
    accounts,
    transactions,
    invoices,
    month,
    year
  );
  const accountBalances = computeAccountBalances(
    accounts,
    transactions,
    month,
    year
  );
  const creditCards = computeCreditCardSummaries(
    cards,
    invoices,
    transactions,
    accounts,
    month,
    year
  );

  const todayISO = now.toISOString().slice(0, 10);

  // Soma líquida de cada fatura para identificar a próxima fatura em aberto real
  const invoiceTotalsMap = new Map<string, number>();
  for (const t of transactions) {
    if (!t.invoice_id) continue;
    const signed = t.type === "income" ? -Number(t.amount) : Number(t.amount);
    invoiceTotalsMap.set(
      t.invoice_id,
      (invoiceTotalsMap.get(t.invoice_id) ?? 0) + signed
    );
  }

  return NextResponse.json({
    period: { month, year },
    generatedAt: new Date().toISOString(),
    summary: {
      totalIncome: Number(dashboard.totalIncome.toFixed(2)),
      totalExpense: Number(dashboard.totalExpense.toFixed(2)),
      currentBalance: Number(dashboard.currentBalance.toFixed(2)),
      projectedBalance: Number(dashboard.projectedBalance.toFixed(2)),
      recurrenceBreakdown: dashboard.recurrenceBreakdown,
    },
    accounts: accountBalances.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      includeInDashboard: a.include_in_total,
      income: Number(a.income.toFixed(2)),
      incomePending: Number(a.incomePending.toFixed(2)),
      expense: Number(a.expense.toFixed(2)),
      expensePending: Number(a.expensePending.toFixed(2)),
      currentBalance: Number(a.currentBalance.toFixed(2)),
      projectedBalance: Number(a.projectedBalance.toFixed(2)),
    })),
    creditCards: creditCards.map((c) => {
      const nextUnpaid = invoices
        .filter((inv) => inv.credit_card_id === c.id && inv.status !== "paid")
        .sort(
          (a, b) =>
            a.reference_year * 12 +
            a.reference_month -
            (b.reference_year * 12 + b.reference_month)
        )[0];

      return {
        id: c.id,
        name: c.name,
        brand: c.brand,
        creditLimit: Number(c.credit_limit),
        // Limite total comprometido (soma de todas as parcelas futuras + fatura aberta)
        usedLimit: c.openAmount,
        availableLimit: c.availableLimit,
        closingDay: c.closing_day,
        dueDay: c.due_day,
        // Fatura do mês consultado (ex.: Dez/2026 paga = R$ 6.561,00)
        currentInvoice: c.currentInvoice
          ? {
              id: c.currentInvoice.id,
              referenceMonth: c.currentInvoice.reference_month,
              referenceYear: c.currentInvoice.reference_year,
              status: c.currentInvoice.status,
              dueDate: c.currentInvoice.due_date,
              total: Number(c.currentInvoiceTotal.toFixed(2)),
            }
          : null,
        // Próxima fatura realmente em aberto (ex.: Jan/2027 = R$ 7.130,15)
        nextOpenInvoice: nextUnpaid
          ? {
              id: nextUnpaid.id,
              referenceMonth: nextUnpaid.reference_month,
              referenceYear: nextUnpaid.reference_year,
              status: nextUnpaid.status,
              dueDate: nextUnpaid.due_date,
              total: Number((invoiceTotalsMap.get(nextUnpaid.id) ?? 0).toFixed(2)),
            }
          : null,
      };
    }),
    recentTransactions: transactions
      .filter((t) => t.date.slice(0, 10) <= todayISO)
      .slice(0, 30)
      .map((t) => ({
        id: t.id,
        type: t.type,
        description: t.description,
        amount: Number(t.amount),
        date: t.date,
        isPaid: t.is_paid,
        recurrenceType: t.recurrence_type,
        installment:
          t.installment_current && t.installment_total
            ? `${t.installment_current}/${t.installment_total}`
            : null,
        category: t.category_id ? (categoryMap.get(t.category_id) ?? null) : null,
      })),
  });
}
