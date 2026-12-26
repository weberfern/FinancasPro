import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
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
 * Variáveis necessárias no servidor (.env.local / Vercel):
 * - FINANCAS_API_TOKEN
 * - FINANCAS_API_USER_ID
 * - SUPABASE_SERVICE_ROLE_KEY
 */
export async function GET(request: NextRequest) {
  const expectedToken = process.env.FINANCAS_API_TOKEN;
  const userId = process.env.FINANCAS_API_USER_ID;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!expectedToken || !userId || !supabaseUrl || !serviceKey) {
    return NextResponse.json(
      {
        error:
          "API não configurada. Defina FINANCAS_API_TOKEN, FINANCAS_API_USER_ID e SUPABASE_SERVICE_ROLE_KEY no servidor.",
      },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token || token !== expectedToken) {
    return NextResponse.json({ error: "Token inválido." }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const now = new Date();
  const month = Math.min(
    12,
    Math.max(1, Number(searchParams.get("month")) || now.getMonth() + 1)
  );
  const year = Number(searchParams.get("year")) || now.getFullYear();

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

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
    creditCards: creditCards.map((c) => ({
      id: c.id,
      name: c.name,
      brand: c.brand,
      creditLimit: Number(c.credit_limit),
      openAmount: c.openAmount,
      availableLimit: c.availableLimit,
      closingDay: c.closing_day,
      dueDay: c.due_day,
      currentInvoiceStatus: c.currentInvoice?.status ?? "open",
      currentInvoiceTotal: Number(c.currentInvoiceTotal.toFixed(2)),
    })),
    recentTransactions: transactions.slice(0, 30).map((t) => ({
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
