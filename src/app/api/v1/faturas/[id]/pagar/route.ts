import { NextResponse, type NextRequest } from "next/server";
import { authenticateMuseRequest } from "@/lib/muse-auth";
import { toISODate } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const { id: invoiceId } = await context.params;
  const body = await request.json().catch(() => ({}));

  const { data: invoice, error: invErr } = await auth.supabase
    .from("invoices")
    .select("*, credit_cards(name, payment_account_id)")
    .eq("id", invoiceId)
    .eq("user_id", auth.userId)
    .single();

  if (invErr || !invoice) {
    return NextResponse.json({ error: "Fatura não encontrada." }, { status: 404 });
  }

  if (invoice.status === "paid") {
    return NextResponse.json({ error: "Fatura já está paga." }, { status: 400 });
  }

  const { data: txs } = await auth.supabase
    .from("transactions")
    .select("type, amount")
    .eq("invoice_id", invoiceId);

  const totalAmount = (txs ?? []).reduce(
    (sum, t) => sum + (t.type === "income" ? -Number(t.amount) : Number(t.amount)),
    0
  );

  const cardInfo = invoice.credit_cards as {
    name?: string;
    payment_account_id?: string;
  } | null;
  const paymentAccountId = body.payment_account_id || cardInfo?.payment_account_id;
  const paymentDate = body.payment_date || toISODate(new Date());

  let paymentTransactionId: string | null = null;
  if (totalAmount > 0 && paymentAccountId) {
    const { data: payTx, error: txErr } = await auth.supabase
      .from("transactions")
      .insert({
        user_id: auth.userId,
        type: "expense",
        description: `Pagamento Fatura ${cardInfo?.name ?? "Cartão"} (${invoice.reference_month}/${invoice.reference_year})`,
        amount: Number(totalAmount.toFixed(2)),
        date: paymentDate,
        is_paid: true,
        recurrence_type: "variable",
        account_id: paymentAccountId,
        is_invoice_payment: true,
      })
      .select("id")
      .single();

    if (txErr) {
      return NextResponse.json({ error: txErr.message }, { status: 400 });
    }
    paymentTransactionId = payTx.id;
  }

  const { error: updErr } = await auth.supabase
    .from("invoices")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      payment_transaction_id: paymentTransactionId,
    })
    .eq("id", invoiceId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  await auth.supabase
    .from("transactions")
    .update({ is_paid: true })
    .eq("invoice_id", invoiceId);

  return NextResponse.json({
    success: true,
    invoiceId,
    totalPaid: Number(totalAmount.toFixed(2)),
    paymentTransactionId,
  });
}
