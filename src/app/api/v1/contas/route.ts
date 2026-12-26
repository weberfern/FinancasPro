import { NextResponse, type NextRequest } from "next/server";
import { authenticateMuseRequest } from "@/lib/muse-auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("accounts")
    .select("*")
    .eq("user_id", auth.userId)
    .eq("is_archived", false)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ accounts: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = authenticateMuseRequest(request);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (!body?.name) {
    return NextResponse.json(
      { error: "Campo 'name' é obrigatório." },
      { status: 400 }
    );
  }

  const allowedTypes = ["checking", "savings", "investment", "wallet", "purpose"];
  const type = allowedTypes.includes(body.type) ? body.type : "checking";

  const { data, error } = await auth.supabase
    .from("accounts")
    .insert({
      user_id: auth.userId,
      name: String(body.name).trim(),
      type,
      initial_balance: Number(body.initial_balance ?? 0) || 0,
      color: body.color || "#0f766e",
      include_in_total: body.include_in_total ?? true,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ account: data }, { status: 201 });
}
