import { NextResponse, type NextRequest } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type MuseAuthResult =
  | { ok: true; supabase: SupabaseClient; userId: string }
  | { ok: false; response: NextResponse };

/**
 * Autentica requisições externas (ex.: Muse) via `Authorization: Bearer <FINANCAS_API_TOKEN>`.
 * Usa variáveis exclusivamente server-side (nunca expostas ao browser).
 */
export function authenticateMuseRequest(request: NextRequest): MuseAuthResult {
  const expectedToken = process.env.FINANCAS_API_TOKEN;
  const userId = process.env.FINANCAS_API_USER_ID;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!expectedToken || !userId || !supabaseUrl || !serviceKey) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "API não configurada. Defina FINANCAS_API_TOKEN, FINANCAS_API_USER_ID e SUPABASE_SERVICE_ROLE_KEY no servidor.",
        },
        { status: 503 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token || token !== expectedToken) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Token inválido." }, { status: 401 }),
    };
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  return { ok: true, supabase, userId };
}
