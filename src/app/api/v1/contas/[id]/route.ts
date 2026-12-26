import { NextResponse, type NextRequest } from "next/server";
import { authenticateMuseRequest } from "@/lib/muse-auth";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Corpo JSON inválido." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.name === "string") updates.name = body.name.trim();
  if (typeof body.color === "string") updates.color = body.color;
  if (typeof body.include_in_total === "boolean")
    updates.include_in_total = body.include_in_total;
  if (typeof body.is_archived === "boolean")
    updates.is_archived = body.is_archived;
  if (body.initial_balance !== undefined)
    updates.initial_balance = Number(body.initial_balance) || 0;

  const { data, error } = await auth.supabase
    .from("accounts")
    .update(updates)
    .eq("id", id)
    .eq("user_id", auth.userId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ account: data });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  // Soft-archive para preservar histórico de lançamentos vinculados
  const { error } = await auth.supabase
    .from("accounts")
    .update({ is_archived: true })
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, archivedId: id });
}
