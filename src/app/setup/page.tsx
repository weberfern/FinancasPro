import { Database, KeyRound, CheckCircle2 } from "lucide-react";

export default function SetupPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
        <div className="flex items-center gap-3 text-emerald-400">
          <Database className="h-7 w-7" />
          <h1 className="text-xl font-bold text-white">
            Conectar FinancasPro ao Supabase
          </h1>
        </div>

        <p className="mt-3 text-sm text-slate-400">
          A aplicação está pronta, mas as variáveis de ambiente do Supabase ainda
          não foram configuradas em <code className="text-emerald-300">.env.local</code>.
        </p>

        <ol className="mt-6 space-y-4 text-sm text-slate-300">
          <li className="flex gap-3 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-white">
                1. Configure o arquivo <code>.env.local</code>
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Copie <code>.env.local.example</code> para <code>.env.local</code> e
                preencha <code>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </li>

          <li className="flex gap-3 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-white">
                2. Execute a migration SQL inicial
              </p>
              <p className="mt-1 text-xs text-slate-400">
                No SQL Editor do Supabase, cole e execute o arquivo{" "}
                <code>supabase/migrations/001_initial_schema.sql</code> para criar
                as 6 tabelas, políticas RLS e trigger de onboarding.
              </p>
            </div>
          </li>

          <li className="flex gap-3 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-white">
                3. Reinicie o servidor Next.js
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Rode <code>npm run dev</code> novamente e crie sua conta em{" "}
                <code>/signup</code>.
              </p>
            </div>
          </li>
        </ol>
      </div>
    </div>
  );
}
