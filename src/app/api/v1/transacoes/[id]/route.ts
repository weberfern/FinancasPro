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
  if (typeof body.description === "string")
    updates.description = body.description.trim();
  if (body.amount !== undefined) updates.amount = Number(body.amount);
  if (typeof body.date === "string") updates.date = body.date;
  if (typeof body.is_paid === "boolean") updates.is_paid = body.is_paid;
  if (body.category_id !== undefined) updates.category_id = body.category_id;
  if (body.notes !== undefined) updates.notes = body.notes;

  const { data, error } = await auth.supabase
    .from("transactions")
    .update(updates)
    .eq("id", id)
    .eq("user_id", auth.userId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ transaction: data });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { error } = await auth.supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, deletedId: id });
}
