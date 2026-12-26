import { NextResponse, type NextRequest } from "next/server";
import { authenticateMuseRequest } from "@/lib/muse-auth";
import { addMonths, clampDayToMonth } from "@/lib/format";
import { splitInstallments } from "@/lib/finance-engine";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const limit = Math.min(200, Math.max(1, Number(request.nextUrl.searchParams.get("limit")) || 50));
  const { data, error } = await auth.supabase
    .from("transactions")
    .select("*")
    .eq("user_id", auth.userId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ transactions: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (!body?.description || !body?.amount || !body?.date || !body?.account_id) {
    return NextResponse.json(
      {
        error:
          "Campos obrigatórios: description, amount, date (YYYY-MM-DD), account_id.",
      },
      { status: 400 }
    );
  }

  const type =
    body.type === "income" || body.type === "transfer" ? body.type : "expense";
  const recurrenceType =
    type === "transfer"
      ? "variable"
      : body.recurrence_type === "fixed" || body.recurrence_type === "installment"
        ? body.recurrence_type
        : "variable";

  const totalInstallments =
    recurrenceType === "installment"
      ? Math.max(2, Math.min(60, Number(body.installment_total) || 2))
      : 1;
  const isFixed = type !== "transfer" && recurrenceType === "fixed";
  const seriesCount = isFixed ? 12 : totalInstallments;
  const groupId = seriesCount > 1 ? crypto.randomUUID() : null;

  const amounts =
    isFixed || body.installment_value_mode === "per_installment"
      ? Array.from({ length: seriesCount }, () =>
          Number(Number(body.amount).toFixed(2))
        )
      : splitInstallments(Number(body.amount), totalInstallments);

  const [y, m, d] = String(body.date).slice(0, 10).split("-").map(Number);

  const rows = amounts.map((amt, i) => {
    const target = addMonths(y, m, i);
    return {
      user_id: auth.userId,
      type,
      description: String(body.description).trim(),
      amount: amt,
      date: clampDayToMonth(target.year, target.month, d),
      is_paid: i === 0 ? Boolean(body.is_paid ?? true) : false,
      recurrence_type: recurrenceType,
      installment_group_id: groupId,
      installment_current:
        !isFixed && totalInstallments > 1 ? i + 1 : null,
      installment_total:
        !isFixed && totalInstallments > 1 ? totalInstallments : null,
      category_id: type === "transfer" ? null : body.category_id || null,
      account_id: body.account_id,
      destination_account_id:
        type === "transfer" ? body.destination_account_id || null : null,
      invoice_id: null,
      notes: body.notes || null,
    };
  });

  const { data, error } = await auth.supabase
    .from("transactions")
    .insert(rows)
    .select("*");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ created: data ?? [] }, { status: 201 });
}
