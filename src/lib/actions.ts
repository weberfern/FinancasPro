"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveInvoiceCycle, splitInstallments } from "@/lib/finance-engine";
import {
  formatNextInstallmentDescription,
  getInstallmentBaseDescription,
} from "@/lib/csv-import";
import { addMonths, clampDayToMonth } from "@/lib/format";
import type {
  AccountType,
  CategoryType,
  RecurrenceType,
  TransactionType,
} from "@/types/finance";

export interface ActionResult {
  error?: string;
  success?: boolean;
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Sessão expirada. Faça login novamente.");
  }
  return { supabase, user };
}

function revalidateAll() {
  revalidatePath("/", "layout");
}

// ----------------------------------------------------------------------------
// AUTH
// ----------------------------------------------------------------------------
export async function signInAction(formData: FormData): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Informe e-mail e senha." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "E-mail ou senha inválidos." };
  }

  redirect("/");
}

export async function signUpAction(formData: FormData): Promise<ActionResult> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!fullName || !email || password.length < 6) {
    return {
      error: "Preencha nome completo, e-mail válido e senha (mín. 6 caracteres).",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
    },
  });

  if (error) {
    return { error: error.message };
  }

  redirect("/");
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ----------------------------------------------------------------------------
// ACCOUNTS
// ----------------------------------------------------------------------------
export async function createAccountAction(input: {
  name: string;
  type: AccountType;
  initial_balance: number;
  color: string;
  include_in_total: boolean;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("accounts").insert({
      user_id: user.id,
      name: input.name.trim(),
      type: input.type,
      initial_balance: Number(input.initial_balance) || 0,
      color: input.color || "#0f766e",
      include_in_total: input.include_in_total,
    });
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao criar conta." };
  }
}

export async function archiveAccountAction(accountId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("accounts")
      .update({ is_archived: true })
      .eq("id", accountId);
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao arquivar conta." };
  }
}

export async function toggleAccountIncludeInTotalAction(
  accountId: string,
  includeInTotal: boolean
): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("accounts")
      .update({ include_in_total: includeInTotal })
      .eq("id", accountId);
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Erro ao atualizar visibilidade no Dashboard.",
    };
  }
}

// ----------------------------------------------------------------------------
// CATEGORIES
// ----------------------------------------------------------------------------
export async function createCategoryAction(input: {
  name: string;
  type: CategoryType;
  color: string;
  parent_id?: string | null;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("categories").insert({
      user_id: user.id,
      name: input.name.trim(),
      type: input.type,
      color: input.color || "#64748b",
      parent_id: input.parent_id || null,
    });
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao criar categoria." };
  }
}

// ----------------------------------------------------------------------------
// CREDIT CARDS & INVOICES
// ----------------------------------------------------------------------------
export async function createCreditCardAction(input: {
  name: string;
  brand: string;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  payment_account_id: string;
  color: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase.from("credit_cards").insert({
      user_id: user.id,
      name: input.name.trim(),
      brand: input.brand || "mastercard",
      credit_limit: Number(input.credit_limit) || 0,
      closing_day: Number(input.closing_day),
      due_day: Number(input.due_day),
      payment_account_id: input.payment_account_id,
      color: input.color || "#4f46e5",
    });
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao criar cartão." };
  }
}

export async function updateCreditCardAction(input: {
  id: string;
  name: string;
  brand: string;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  payment_account_id: string;
  color: string;
}): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("credit_cards")
      .update({
        name: input.name.trim(),
        brand: input.brand || "mastercard",
        credit_limit: Number(input.credit_limit) || 0,
        closing_day: Number(input.closing_day),
        due_day: Number(input.due_day),
        payment_account_id: input.payment_account_id,
        color: input.color || "#4f46e5",
      })
      .eq("id", input.id);
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao atualizar cartão.",
    };
  }
}

export async function archiveCreditCardAction(cardId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("credit_cards")
      .update({ is_archived: true })
      .eq("id", cardId);
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao arquivar cartão." };
  }
}

export async function closeInvoiceAction(invoiceId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("invoices")
      .update({ status: "closed" })
      .eq("id", invoiceId)
      .eq("status", "open");
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao fechar fatura." };
  }
}

export async function payInvoiceAction(input: {
  invoiceId: string;
  paymentAccountId: string;
  cardName: string;
  referenceLabel: string;
  totalAmount: number;
  paymentDate: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();

    let paymentTransactionId: string | null = null;

    if (input.totalAmount > 0) {
      const { data: txData, error: txError } = await supabase
        .from("transactions")
        .insert({
          user_id: user.id,
          type: "expense",
          description: `Pagamento Fatura ${input.cardName} (${input.referenceLabel})`,
          amount: Number(input.totalAmount.toFixed(2)),
          date: input.paymentDate,
          is_paid: true,
          recurrence_type: "variable",
          account_id: input.paymentAccountId,
          is_invoice_payment: true,
        })
        .select("id")
        .single();

      if (txError) return { error: txError.message };
      paymentTransactionId = txData.id;
    }

    const { error: invError } = await supabase
      .from("invoices")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
        payment_transaction_id: paymentTransactionId,
      })
      .eq("id", input.invoiceId);

    if (invError) return { error: invError.message };

    // Marca os itens da fatura como pagos
    await supabase
      .from("transactions")
      .update({ is_paid: true })
      .eq("invoice_id", input.invoiceId);

    revalidateAll();
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao pagar fatura." };
  }
}

export async function reopenInvoiceAction(invoiceId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { data: inv } = await supabase
      .from("invoices")
      .select("payment_transaction_id")
      .eq("id", invoiceId)
      .single();

    if (inv?.payment_transaction_id) {
      await supabase
        .from("transactions")
        .delete()
        .eq("id", inv.payment_transaction_id);
    }

    const { error } = await supabase
      .from("invoices")
      .update({
        status: "closed",
        paid_at: null,
        payment_transaction_id: null,
      })
      .eq("id", invoiceId);

    if (error) return { error: error.message };

    await supabase
      .from("transactions")
      .update({ is_paid: false })
      .eq("invoice_id", invoiceId);

    revalidateAll();
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao estornar fatura." };
  }
}

// ----------------------------------------------------------------------------
// TRANSACTIONS (com suporte a parcelamento e roteamento de fatura)
// ----------------------------------------------------------------------------
export async function createTransactionAction(input: {
  type: TransactionType;
  description: string;
  amount: number;
  date: string;
  is_paid: boolean;
  recurrence_type: RecurrenceType;
  installment_total?: number;
  installment_value_mode?: "total" | "per_installment";
  category_id?: string | null;
  account_id?: string | null;
  destination_account_id?: string | null;
  credit_card_id?: string | null;
  notes?: string | null;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const totalInstallments =
      input.recurrence_type === "installment"
        ? Math.max(2, Math.min(60, Number(input.installment_total) || 2))
        : 1;

    const installmentAmounts =
      totalInstallments > 1 && input.installment_value_mode === "per_installment"
        ? Array.from({ length: totalInstallments }, () =>
            Number(Number(input.amount).toFixed(2))
          )
        : splitInstallments(Number(input.amount), totalInstallments);
    const groupId = totalInstallments > 1 ? crypto.randomUUID() : null;

    // Caso 1: Despesa no Cartão de Crédito
    if (input.type === "expense" && input.credit_card_id) {
      const { data: card, error: cardErr } = await supabase
        .from("credit_cards")
        .select("*")
        .eq("id", input.credit_card_id)
        .single();

      if (cardErr || !card) {
        return { error: "Cartão de crédito não encontrado." };
      }

      const rowsToInsert = [];

      for (let i = 0; i < totalInstallments; i++) {
        const cycle = resolveInvoiceCycle(
          input.date,
          card.closing_day,
          card.due_day,
          i
        );

        // Garante existência da fatura (lazy creation)
        const { data: existingInv } = await supabase
          .from("invoices")
          .select("id")
          .eq("credit_card_id", card.id)
          .eq("reference_month", cycle.referenceMonth)
          .eq("reference_year", cycle.referenceYear)
          .maybeSingle();

        let invoiceId = existingInv?.id;

        if (!invoiceId) {
          const { data: createdInv, error: invErr } = await supabase
            .from("invoices")
            .insert({
              user_id: user.id,
              credit_card_id: card.id,
              reference_month: cycle.referenceMonth,
              reference_year: cycle.referenceYear,
              closing_date: cycle.closingDate,
              due_date: cycle.dueDate,
              status: "open",
            })
            .select("id")
            .single();

          if (invErr || !createdInv) {
            return { error: invErr?.message ?? "Erro ao criar fatura." };
          }
          invoiceId = createdInv.id;
        }

        const [y, m, d] = input.date.slice(0, 10).split("-").map(Number);
        const parcelTarget = addMonths(y, m, i);
        const parcelDate = clampDayToMonth(parcelTarget.year, parcelTarget.month, d);

        rowsToInsert.push({
          user_id: user.id,
          type: "expense" as const,
          description: input.description.trim(),
          amount: installmentAmounts[i],
          date: parcelDate,
          is_paid: false,
          recurrence_type: input.recurrence_type,
          installment_group_id: groupId,
          installment_current: totalInstallments > 1 ? i + 1 : null,
          installment_total: totalInstallments > 1 ? totalInstallments : null,
          category_id: input.category_id || null,
          account_id: null,
          destination_account_id: null,
          invoice_id: invoiceId,
          notes: input.notes?.trim() || null,
        });
      }

      const { error } = await supabase.from("transactions").insert(rowsToInsert);
      if (error) return { error: error.message };

      revalidateAll();
      return { success: true };
    }

    // Caso 2: Lançamento em Conta (Receita, Despesa ou Transferência)
    if (!input.account_id) {
      return { error: "Selecione uma conta." };
    }
    if (
      input.type === "transfer" &&
      (!input.destination_account_id ||
        input.destination_account_id === input.account_id)
    ) {
      return { error: "Selecione uma conta de destino diferente da origem." };
    }

    const [y, m, d] = input.date.slice(0, 10).split("-").map(Number);
    const isFixedAccount =
      input.type !== "transfer" && input.recurrence_type === "fixed";
    const seriesCount = isFixedAccount ? 12 : totalInstallments;
    const seriesGroupId =
      groupId ?? (isFixedAccount ? crypto.randomUUID() : null);

    const rowsToInsert = Array.from({ length: seriesCount }, (_, i) => {
      const target = addMonths(y, m, i);
      const txDate = clampDayToMonth(target.year, target.month, d);
      const amt = isFixedAccount
        ? Number(Number(input.amount).toFixed(2))
        : installmentAmounts[i];
      return {
        user_id: user.id,
        type: input.type,
        description: input.description.trim(),
        amount: amt,
        date: txDate,
        is_paid: i === 0 ? input.is_paid : false,
        recurrence_type: input.type === "transfer" ? "variable" : input.recurrence_type,
        installment_group_id: seriesGroupId,
        installment_current:
          !isFixedAccount && totalInstallments > 1 ? i + 1 : null,
        installment_total:
          !isFixedAccount && totalInstallments > 1 ? totalInstallments : null,
        category_id: input.type === "transfer" ? null : input.category_id || null,
        account_id: input.account_id,
        destination_account_id:
          input.type === "transfer" ? input.destination_account_id : null,
        invoice_id: null,
        notes: input.notes?.trim() || null,
      };
    });

    const { error } = await supabase.from("transactions").insert(rowsToInsert);
    if (error) return { error: error.message };

    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao salvar transação.",
    };
  }
}

export async function toggleTransactionPaidAction(
  transactionId: string,
  nextPaid: boolean
): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("transactions")
      .update({ is_paid: nextPaid })
      .eq("id", transactionId);
    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao atualizar efetivação.",
    };
  }
}

export async function deleteTransactionAction(
  transactionId: string,
  deleteGroup?: { groupId: string; fromInstallment: number }
): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();

    if (deleteGroup) {
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("installment_group_id", deleteGroup.groupId)
        .gte("installment_current", deleteGroup.fromInstallment);
      if (error) return { error: error.message };
    } else {
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", transactionId);
      if (error) return { error: error.message };
    }

    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao excluir transação.",
    };
  }
}

export async function updateTransactionAction(input: {
  id: string;
  description: string;
  amount: number;
  date: string;
  is_paid: boolean;
  recurrence_type: RecurrenceType;
  category_id: string | null;
  account_id: string | null;
  destination_account_id?: string | null;
  notes: string | null;
}): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const parsedAmount = Number(input.amount);
    if (!input.description.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return { error: "Informe descrição e valor maior que zero." };
    }

    const payload: Record<string, unknown> = {
      description: input.description.trim(),
      amount: Number(parsedAmount.toFixed(2)),
      date: input.date,
      is_paid: input.is_paid,
      recurrence_type: input.recurrence_type,
      category_id: input.category_id || null,
      notes: input.notes?.trim() || null,
    };

    if (input.account_id !== undefined) {
      payload.account_id = input.account_id;
    }
    if (input.destination_account_id !== undefined) {
      payload.destination_account_id = input.destination_account_id;
    }

    const { error } = await supabase
      .from("transactions")
      .update(payload)
      .eq("id", input.id);

    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao atualizar transação.",
    };
  }
}

export async function updateTransactionAmountAction(
  transactionId: string,
  amount: number
): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { error: "Valor deve ser maior que zero." };
    }

    const { error } = await supabase
      .from("transactions")
      .update({ amount: Number(parsed.toFixed(2)) })
      .eq("id", transactionId);

    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao alterar valor.",
    };
  }
}

export async function duplicateTransactionAction(
  transactionId: string
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data: tx, error: fetchErr } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", transactionId)
      .single();

    if (fetchErr || !tx) return { error: "Transação não encontrada." };

    const { error } = await supabase.from("transactions").insert({
      user_id: user.id,
      type: tx.type,
      description: tx.description,
      amount: tx.amount,
      date: tx.date,
      is_paid: tx.is_paid,
      recurrence_type: tx.recurrence_type === "installment" ? "variable" : tx.recurrence_type,
      category_id: tx.category_id,
      account_id: tx.account_id,
      destination_account_id: tx.destination_account_id,
      invoice_id: tx.invoice_id,
      notes: tx.notes,
    });

    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao duplicar transação.",
    };
  }
}

export async function transformTransactionTypeAction(
  transactionId: string,
  nextType: "income" | "expense"
): Promise<ActionResult> {
  try {
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("transactions")
      .update({
        type: nextType,
        category_id: null,
        destination_account_id: null,
      })
      .eq("id", transactionId);

    if (error) return { error: error.message };
    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao transformar transação.",
    };
  }
}

export async function importCardCsvTransactionsAction(input: {
  creditCardId: string;
  referenceMonth: number;
  referenceYear: number;
  projectInstallments?: boolean;
  projectFixedMonths?: number;
  rows: Array<{
    date: string;
    description: string;
    amount: number;
    isCredit?: boolean;
    cardSuffix?: string | null;
    categoryId?: string | null;
    installmentCurrent?: number | null;
    installmentTotal?: number | null;
    recurrenceType?: "fixed" | "installment" | "variable";
  }>;
}): Promise<ActionResult & { createdCount?: number; projectedCount?: number }> {
  try {
    const { supabase, user } = await requireUser();
    if (!input.rows.length) {
      return { error: "Nenhuma linha selecionada para importação." };
    }

    const projectInstallments = input.projectInstallments ?? true;
    const projectFixedMonths = Math.max(0, Math.min(24, input.projectFixedMonths ?? 11));

    const { data: card, error: cardErr } = await supabase
      .from("credit_cards")
      .select("*")
      .eq("id", input.creditCardId)
      .single();

    if (cardErr || !card) {
      return { error: "Cartão de crédito não encontrado." };
    }

    // Carrega faturas existentes do cartão em cache
    const { data: existingInvoices } = await supabase
      .from("invoices")
      .select("id, reference_month, reference_year")
      .eq("credit_card_id", card.id);

    const invoiceIdByKey = new Map<string, string>();
    for (const inv of existingInvoices ?? []) {
      invoiceIdByKey.set(`${inv.reference_year}-${inv.reference_month}`, inv.id);
    }

    async function ensureInvoice(refYear: number, refMonth: number): Promise<string> {
      const key = `${refYear}-${refMonth}`;
      const cached = invoiceIdByKey.get(key);
      if (cached) return cached;

      const closingDate = clampDayToMonth(refYear, refMonth, card.closing_day);
      const dueTarget =
        card.due_day < card.closing_day
          ? addMonths(refYear, refMonth, 1)
          : { year: refYear, month: refMonth };
      const dueDate = clampDayToMonth(dueTarget.year, dueTarget.month, card.due_day);

      const { data: createdInv, error: invErr } = await supabase
        .from("invoices")
        .insert({
          user_id: user.id,
          credit_card_id: card.id,
          reference_month: refMonth,
          reference_year: refYear,
          closing_date: closingDate,
          due_date: dueDate,
          status: "open",
        })
        .select("id")
        .single();

      if (invErr || !createdInv) {
        throw new Error(invErr?.message ?? "Erro ao criar fatura do mês.");
      }
      invoiceIdByKey.set(key, createdInv.id);
      return createdInv.id;
    }

    const baseInvoiceId = await ensureInvoice(input.referenceYear, input.referenceMonth);

    // Carrega transações existentes do cartão para nunca projetar parcelas/fixas duplicadas
    const allCardInvoiceIds = Array.from(invoiceIdByKey.values());
    const { data: existingCardTxs } = await supabase
      .from("transactions")
      .select("invoice_id, description, amount, installment_current, installment_total")
      .in("invoice_id", allCardInvoiceIds);

    const existingFutureKeys = new Set<string>();
    for (const t of existingCardTxs ?? []) {
      const k = `${t.invoice_id}|${getInstallmentBaseDescription(t.description)}|${Number(t.amount).toFixed(2)}|${t.installment_current ?? 0}|${t.installment_total ?? 0}`;
      existingFutureKeys.add(k);
    }

    // Detecta compras aceleradas no próprio CSV (ex.: Suno 1/12 .. 12/12 no mesmo arquivo)
    // para NÃO projetar parcelas futuras duplicadas
    const installmentsInBatch = new Map<string, Set<number>>();
    for (const r of input.rows) {
      if (r.installmentCurrent && r.installmentTotal) {
        const k = `${getInstallmentBaseDescription(r.description)}|${r.installmentTotal}|${r.cardSuffix ?? ""}`;
        const set = installmentsInBatch.get(k) ?? new Set<number>();
        set.add(r.installmentCurrent);
        installmentsInBatch.set(k, set);
      }
    }

    const rowsToInsert: Array<Record<string, unknown>> = [];
    let projectedCount = 0;

    for (const r of input.rows) {
      const hasInstallment =
        Boolean(r.installmentCurrent) &&
        Boolean(r.installmentTotal) &&
        (r.installmentCurrent ?? 0) >= 1 &&
        (r.installmentCurrent ?? 0) <= (r.installmentTotal ?? 0);

      const recurrence: "fixed" | "installment" | "variable" = hasInstallment
        ? "installment"
        : r.isCredit
          ? "variable"
          : (r.recurrenceType ?? "variable");

      const groupId =
        hasInstallment || (recurrence === "fixed" && projectFixedMonths > 0)
          ? crypto.randomUUID()
          : null;

      const note = r.cardSuffix ? `Cartão final ${r.cardSuffix}` : null;
      const amt = Number(Number(r.amount).toFixed(2));

      rowsToInsert.push({
        user_id: user.id,
        type: r.isCredit ? "income" : "expense",
        description: r.description.trim(),
        amount: amt,
        date: r.date,
        is_paid: false,
        recurrence_type: recurrence,
        installment_group_id: groupId,
        installment_current: hasInstallment ? r.installmentCurrent : null,
        installment_total: hasInstallment ? r.installmentTotal : null,
        category_id: r.isCredit ? null : r.categoryId || null,
        account_id: null,
        destination_account_id: null,
        invoice_id: baseInvoiceId,
        notes: note,
      });

      const [origY, origM, origD] = r.date.slice(0, 10).split("-").map(Number);

      // Projeção automática de parcelas futuras (k+1 .. N)
      if (
        projectInstallments &&
        hasInstallment &&
        !r.isCredit &&
        r.installmentCurrent! < r.installmentTotal!
      ) {
        const batchKey = `${getInstallmentBaseDescription(r.description)}|${r.installmentTotal}|${r.cardSuffix ?? ""}`;
        const presentInBatch = installmentsInBatch.get(batchKey);
        const isAccelerated = presentInBatch && presentInBatch.size > 1;

        if (!isAccelerated) {
          for (
            let nextInst = r.installmentCurrent! + 1;
            nextInst <= r.installmentTotal!;
            nextInst++
          ) {
            const offset = nextInst - r.installmentCurrent!;
            const invTarget = addMonths(input.referenceYear, input.referenceMonth, offset);
            const futureInvId = await ensureInvoice(invTarget.year, invTarget.month);
            const dupKey = `${futureInvId}|${getInstallmentBaseDescription(r.description)}|${amt.toFixed(2)}|${nextInst}|${r.installmentTotal}`;
            if (existingFutureKeys.has(dupKey)) continue;

            // Mantém a data original da compra (padrão Bradesco/bancos BR)
            rowsToInsert.push({
              user_id: user.id,
              type: "expense",
              description: formatNextInstallmentDescription(
                r.description.trim(),
                nextInst,
                r.installmentTotal!
              ),
              amount: amt,
              date: r.date,
              is_paid: false,
              recurrence_type: "installment",
              installment_group_id: groupId,
              installment_current: nextInst,
              installment_total: r.installmentTotal,
              category_id: r.categoryId || null,
              account_id: null,
              destination_account_id: null,
              invoice_id: futureInvId,
              notes: note,
            });
            existingFutureKeys.add(dupKey);
            projectedCount++;
          }
        }
      }

      // Projeção automática de despesas fixas/recorrentes para os próximos meses
      if (recurrence === "fixed" && !r.isCredit && projectFixedMonths > 0) {
        for (let offset = 1; offset <= projectFixedMonths; offset++) {
          const invTarget = addMonths(input.referenceYear, input.referenceMonth, offset);
          const futureInvId = await ensureInvoice(invTarget.year, invTarget.month);
          const dateTarget = addMonths(origY, origM, offset);
          const futureDate = clampDayToMonth(dateTarget.year, dateTarget.month, origD);

          rowsToInsert.push({
            user_id: user.id,
            type: "expense",
            description: r.description.trim(),
            amount: amt,
            date: futureDate,
            is_paid: false,
            recurrence_type: "fixed",
            installment_group_id: groupId,
            installment_current: null,
            installment_total: null,
            category_id: r.categoryId || null,
            account_id: null,
            destination_account_id: null,
            invoice_id: futureInvId,
            notes: note,
          });
          projectedCount++;
        }
      }
    }

    // Inserção em lotes de 200 registros para performance e segurança
    const CHUNK_SIZE = 200;
    for (let i = 0; i < rowsToInsert.length; i += CHUNK_SIZE) {
      const chunk = rowsToInsert.slice(i, i + CHUNK_SIZE);
      const { error } = await supabase.from("transactions").insert(chunk);
      if (error) return { error: error.message };
    }

    revalidateAll();
    return {
      success: true,
      createdCount: input.rows.length,
      projectedCount,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao importar CSV.",
    };
  }
}

/**
 * Projeta parcelas restantes (k+1..N) e despesas fixas já existentes numa fatura
 * para as faturas dos meses seguintes, ignorando parcelas aceleradas e duplicatas.
 */
export async function projectInvoiceFutureTransactionsAction(
  invoiceId: string,
  projectFixedMonths = 11
): Promise<ActionResult & { projectedCount?: number }> {
  try {
    const { supabase, user } = await requireUser();

    const { data: sourceInv, error: srcErr } = await supabase
      .from("invoices")
      .select("*")
      .eq("id", invoiceId)
      .single();

    if (srcErr || !sourceInv) return { error: "Fatura não encontrada." };

    const { data: card, error: cardErr } = await supabase
      .from("credit_cards")
      .select("*")
      .eq("id", sourceInv.credit_card_id)
      .single();

    if (cardErr || !card) return { error: "Cartão não encontrado." };

    const { data: allInvoices } = await supabase
      .from("invoices")
      .select("id, reference_month, reference_year")
      .eq("credit_card_id", card.id);

    const invoiceIdByKey = new Map<string, string>();
    const cardInvoiceIds: string[] = [];
    for (const inv of allInvoices ?? []) {
      invoiceIdByKey.set(`${inv.reference_year}-${inv.reference_month}`, inv.id);
      cardInvoiceIds.push(inv.id);
    }

    const { data: sourceTxs } = await supabase
      .from("transactions")
      .select("*")
      .eq("invoice_id", sourceInv.id);

    if (!sourceTxs?.length) return { success: true, projectedCount: 0 };

    // Carrega transações existentes em outras faturas do cartão para deduplicação
    const { data: allCardTxs } = await supabase
      .from("transactions")
      .select("invoice_id, description, amount, date, installment_current, installment_total")
      .in("invoice_id", cardInvoiceIds);

    const existingKeys = new Set<string>();
    for (const t of allCardTxs ?? []) {
      const k = `${t.invoice_id}|${getInstallmentBaseDescription(t.description)}|${Number(t.amount).toFixed(2)}|${t.installment_current ?? 0}|${t.installment_total ?? 0}`;
      existingKeys.add(k);
    }

    // Identifica compras aceleradas (múltiplas parcelas na mesma fatura)
    const installmentsInSource = new Map<string, Set<number>>();
    for (const t of sourceTxs) {
      if (t.installment_current && t.installment_total) {
        const k = `${getInstallmentBaseDescription(t.description)}|${t.installment_total}|${t.notes ?? ""}`;
        const set = installmentsInSource.get(k) ?? new Set<number>();
        set.add(t.installment_current);
        installmentsInSource.set(k, set);
      }
    }

    async function ensureInvoice(refYear: number, refMonth: number): Promise<string> {
      const key = `${refYear}-${refMonth}`;
      const cached = invoiceIdByKey.get(key);
      if (cached) return cached;

      const closingDate = clampDayToMonth(refYear, refMonth, card.closing_day);
      const dueTarget =
        card.due_day < card.closing_day
          ? addMonths(refYear, refMonth, 1)
          : { year: refYear, month: refMonth };
      const dueDate = clampDayToMonth(dueTarget.year, dueTarget.month, card.due_day);

      const { data: createdInv, error: invErr } = await supabase
        .from("invoices")
        .insert({
          user_id: user.id,
          credit_card_id: card.id,
          reference_month: refMonth,
          reference_year: refYear,
          closing_date: closingDate,
          due_date: dueDate,
          status: "open",
        })
        .select("id")
        .single();

      if (invErr || !createdInv) {
        throw new Error(invErr?.message ?? "Erro ao criar fatura futura.");
      }
      invoiceIdByKey.set(key, createdInv.id);
      return createdInv.id;
    }

    const rowsToInsert: Array<Record<string, unknown>> = [];

    for (const t of sourceTxs) {
      if (t.type !== "expense") continue;
      const [origY, origM, origD] = String(t.date).slice(0, 10).split("-").map(Number);
      const baseDesc = getInstallmentBaseDescription(t.description);
      const amt = Number(t.amount);

      if (
        t.recurrence_type === "installment" &&
        t.installment_current &&
        t.installment_total &&
        t.installment_current < t.installment_total
      ) {
        const batchKey = `${baseDesc}|${t.installment_total}|${t.notes ?? ""}`;
        const set = installmentsInSource.get(batchKey);
        if (set && set.size > 1) continue; // acelerada (ex.: Suno 1/12..12/12)

        const groupId = t.installment_group_id ?? crypto.randomUUID();
        if (!t.installment_group_id) {
          await supabase
            .from("transactions")
            .update({ installment_group_id: groupId })
            .eq("id", t.id);
        }

        for (
          let nextInst = t.installment_current + 1;
          nextInst <= t.installment_total;
          nextInst++
        ) {
          const offset = nextInst - t.installment_current;
          const invTarget = addMonths(
            sourceInv.reference_year,
            sourceInv.reference_month,
            offset
          );
          const futureInvId = await ensureInvoice(invTarget.year, invTarget.month);
          const dupKey = `${futureInvId}|${baseDesc}|${amt.toFixed(2)}|${nextInst}|${t.installment_total}`;
          if (existingKeys.has(dupKey)) continue;

          // Mantém a data original da compra (padrão Bradesco/bancos BR)
          rowsToInsert.push({
            user_id: user.id,
            type: "expense",
            description: formatNextInstallmentDescription(
              t.description,
              nextInst,
              t.installment_total
            ),
            amount: amt,
            date: t.date,
            is_paid: false,
            recurrence_type: "installment",
            installment_group_id: groupId,
            installment_current: nextInst,
            installment_total: t.installment_total,
            category_id: t.category_id,
            account_id: null,
            destination_account_id: null,
            invoice_id: futureInvId,
            notes: t.notes,
          });
          existingKeys.add(dupKey);
        }
      } else if (t.recurrence_type === "fixed" && projectFixedMonths > 0) {
        const groupId = t.installment_group_id ?? crypto.randomUUID();
        for (let offset = 1; offset <= projectFixedMonths; offset++) {
          const invTarget = addMonths(
            sourceInv.reference_year,
            sourceInv.reference_month,
            offset
          );
          const futureInvId = await ensureInvoice(invTarget.year, invTarget.month);
          const dupKey = `${futureInvId}|${baseDesc}|${amt.toFixed(2)}|0|0`;
          if (existingKeys.has(dupKey)) continue;

          const dateTarget = addMonths(origY, origM, offset);
          const futureDate = clampDayToMonth(dateTarget.year, dateTarget.month, origD);

          rowsToInsert.push({
            user_id: user.id,
            type: "expense",
            description: t.description,
            amount: amt,
            date: futureDate,
            is_paid: false,
            recurrence_type: "fixed",
            installment_group_id: groupId,
            installment_current: null,
            installment_total: null,
            category_id: t.category_id,
            account_id: null,
            destination_account_id: null,
            invoice_id: futureInvId,
            notes: t.notes,
          });
          existingKeys.add(dupKey);
        }
      }
    }

    const CHUNK_SIZE = 200;
    for (let i = 0; i < rowsToInsert.length; i += CHUNK_SIZE) {
      const { error } = await supabase
        .from("transactions")
        .insert(rowsToInsert.slice(i, i + CHUNK_SIZE));
      if (error) return { error: error.message };
    }

    revalidateAll();
    return { success: true, projectedCount: rowsToInsert.length };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Erro ao projetar faturas futuras.",
    };
  }
}

/**
 * Antecipa/quita todas as parcelas restantes de uma compra parcelada do cartão,
 * trazendo o saldo para a fatura do mês selecionado (com desconto opcional de antecipação).
 */
export async function settleCardInstallmentsAction(input: {
  creditCardId: string;
  targetMonth: number;
  targetYear: number;
  baseDescription: string;
  remainingTransactionIds: string[];
  discountAmount?: number;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    if (!input.remainingTransactionIds.length) {
      return { error: "Nenhuma parcela em aberto para quitar." };
    }

    const { data: card, error: cardErr } = await supabase
      .from("credit_cards")
      .select("*")
      .eq("id", input.creditCardId)
      .single();

    if (cardErr || !card) return { error: "Cartão não encontrado." };

    const { data: existingInv } = await supabase
      .from("invoices")
      .select("id")
      .eq("credit_card_id", card.id)
      .eq("reference_month", input.targetMonth)
      .eq("reference_year", input.targetYear)
      .maybeSingle();

    let targetInvoiceId = existingInv?.id;

    if (!targetInvoiceId) {
      const closingDate = clampDayToMonth(
        input.targetYear,
        input.targetMonth,
        card.closing_day
      );
      const dueTarget =
        card.due_day < card.closing_day
          ? addMonths(input.targetYear, input.targetMonth, 1)
          : { year: input.targetYear, month: input.targetMonth };
      const dueDate = clampDayToMonth(dueTarget.year, dueTarget.month, card.due_day);

      const { data: createdInv, error: invErr } = await supabase
        .from("invoices")
        .insert({
          user_id: user.id,
          credit_card_id: card.id,
          reference_month: input.targetMonth,
          reference_year: input.targetYear,
          closing_date: closingDate,
          due_date: dueDate,
          status: "open",
        })
        .select("id")
        .single();

      if (invErr || !createdInv) {
        return { error: invErr?.message ?? "Erro ao criar fatura de destino." };
      }
      targetInvoiceId = createdInv.id;
    }

    const { error: moveErr } = await supabase
      .from("transactions")
      .update({ invoice_id: targetInvoiceId })
      .in("id", input.remainingTransactionIds);

    if (moveErr) return { error: moveErr.message };

    const discount = Number(input.discountAmount ?? 0);
    if (discount > 0) {
      const todayISO = new Date().toISOString().slice(0, 10);
      await supabase.from("transactions").insert({
        user_id: user.id,
        type: "income",
        description: `Desconto antecipação: ${input.baseDescription}`,
        amount: Number(discount.toFixed(2)),
        date: todayISO,
        is_paid: false,
        recurrence_type: "variable",
        invoice_id: targetInvoiceId,
        notes: "Crédito por antecipação de parcelas",
      });
    }

    revalidateAll();
    return { success: true };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Erro ao quitar parcelamento.",
    };
  }
}
