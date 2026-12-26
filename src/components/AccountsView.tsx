"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Plus,
  Wallet,
  Archive,
  Loader2,
  X,
  ChevronRight,
  Clock,
  CheckCircle2,
  Eye,
  EyeOff,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  createAccountAction,
  archiveAccountAction,
  toggleAccountIncludeInTotalAction,
} from "@/lib/actions";
import { formatCurrency } from "@/lib/format";
import type {
  AccountType,
  AccountWithBalances,
  UserProfile,
} from "@/types/finance";

interface AccountsViewProps {
  user: UserProfile;
  month: number;
  year: number;
  accounts: AccountWithBalances[];
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Conta Corrente",
  savings: "Poupança",
  investment: "Investimentos",
  wallet: "Carteira",
  purpose: "Finalidade (ex.: Combustível/Comida)",
};

const COLOR_PRESETS = [
  "#0f766e",
  "#4f46e5",
  "#0284c7",
  "#16a34a",
  "#ea580c",
  "#db2777",
  "#7c3aed",
  "#334155",
];

export function AccountsView({
  user,
  month,
  year,
  accounts,
}: AccountsViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryStr = searchParams.toString();
  const suffix = queryStr ? `?${queryStr}` : "";

  const [modalOpen, setModalOpen] = useState(false);
  const [accountToArchive, setAccountToArchive] =
    useState<AccountWithBalances | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("checking");
  const [initialBalance, setInitialBalance] = useState("0");
  const [color, setColor] = useState("#0f766e");
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Na tela de Contas, sempre mostra o consolidado de TODAS as contas ativas.
  // Apenas o Dashboard filtra por `include_in_total`.
  const totalCurrent = accounts.reduce((s, a) => s + a.currentBalance, 0);
  const totalProjected = accounts.reduce((s, a) => s + a.projectedBalance, 0);

  function handleToggleDashboardVisibility(acc: AccountWithBalances) {
    startTransition(async () => {
      await toggleAccountIncludeInTotalAction(acc.id, !acc.include_in_total);
    });
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createAccountAction({
        name,
        type,
        initial_balance: Number(initialBalance.replace(",", ".")) || 0,
        color,
        include_in_total: includeInTotal,
      });
      if (res.error) {
        setError(res.error);
      } else {
        setName("");
        setInitialBalance("0");
        setModalOpen(false);
      }
    });
  }

  function confirmArchive() {
    if (!accountToArchive) return;
    startTransition(async () => {
      await archiveAccountAction(accountToArchive.id);
      setAccountToArchive(null);
    });
  }

  return (
    <AppShell
      user={user}
      month={month}
      year={year}
      title="Contas e Carteiras"
      subtitle="Saldo inicial, movimentações mensais, transferências e projeção por conta"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
            <p className="text-xs font-medium text-slate-500">
              Saldo Atual Consolidado
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {formatCurrency(totalCurrent)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
            <p className="text-xs font-medium text-slate-500">
              Saldo Previsto Consolidado
            </p>
            <p
              className={`mt-1 text-xl font-bold ${
                totalProjected >= 0 ? "text-indigo-700" : "text-rose-600"
              }`}
            >
              {formatCurrency(totalProjected)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Nova Conta
        </button>
      </div>

      {/* Cards Mobile (estilo Minhas Finanças) */}
      <div className="space-y-4 md:hidden">
        {accounts.map((acc) => {
          const hasPending = acc.pendingCount > 0;
          return (
            <div
              key={acc.id}
              role="button"
              tabIndex={0}
              onClick={() => router.push(`/contas/${acc.id}${suffix}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  router.push(`/contas/${acc.id}${suffix}`);
                }
              }}
              className={`rounded-2xl border bg-white p-4 shadow-xs transition active:scale-[0.99] ${
                hasPending ? "border-amber-300" : "border-slate-200"
              }`}
            >
              {/* Header do Card */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: acc.color }}
                  >
                    <Wallet className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-slate-900">
                      {acc.name}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {ACCOUNT_TYPE_LABELS[acc.type]}
                    </p>
                  </div>
                </div>

                <div
                  className="flex shrink-0 items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggleDashboardVisibility(acc)}
                    title={
                      acc.include_in_total
                        ? "Somada no Dashboard"
                        : "Oculta no Dashboard"
                    }
                    className={`rounded-lg p-1.5 ${
                      acc.include_in_total
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {acc.include_in_total ? (
                      <Eye className="h-4 w-4" />
                    ) : (
                      <EyeOff className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setAccountToArchive(acc)}
                    title="Arquivar conta"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push(`/contas/${acc.id}${suffix}`)}
                    aria-label="Abrir detalhes"
                    className="rounded-lg p-1.5 text-slate-400"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Badges de status */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {hasPending ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    <Clock className="h-2.5 w-2.5" />
                    {acc.pendingCount}{" "}
                    {acc.pendingCount === 1 ? "pendente" : "pendentes"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    Efetivada
                  </span>
                )}
                {!acc.include_in_total && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                    Fora do Dashboard
                  </span>
                )}
              </div>

              {/* Linhas de movimentação */}
              <div className="mt-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Saldo Inicial</span>
                  <span
                    className={`font-semibold ${
                      acc.openingBalance < 0 ? "text-rose-600" : "text-slate-900"
                    }`}
                  >
                    {formatCurrency(acc.openingBalance)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Receitas</span>
                  <span className="font-semibold text-emerald-600">
                    {formatCurrency(acc.income)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Transf. creditadas</span>
                  <span className="font-semibold text-emerald-600">
                    {formatCurrency(acc.transferCredit)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Transf. debitadas</span>
                  <span className="font-semibold text-rose-600">
                    {formatCurrency(acc.transferDebit)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Despesas</span>
                  <span className="font-semibold text-rose-600">
                    {formatCurrency(acc.expense)}
                  </span>
                </div>
              </div>

              {/* Rodapé de Saldo Atual / Previsto */}
              <div className="mt-3.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">
                    Saldo atual
                  </span>
                  <span
                    className={`text-base font-extrabold ${
                      acc.currentBalance >= 0
                        ? "text-slate-900"
                        : "text-rose-600"
                    }`}
                  >
                    {formatCurrency(acc.currentBalance)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-xs text-slate-500">
                  <span>Saldo previsto</span>
                  <span
                    className={`font-semibold ${
                      acc.projectedBalance >= 0
                        ? "text-indigo-700"
                        : "text-rose-600"
                    }`}
                  >
                    {formatCurrency(acc.projectedBalance)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
        {accounts.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-xs text-slate-400">
            Nenhuma conta cadastrada. Clique em &ldquo;Nova Conta&rdquo; para
            começar.
          </div>
        )}
      </div>

      {/* Tabela completa por conta (Desktop) */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Conta</th>
                <th className="px-4 py-3 text-right font-semibold">Saldo Inicial</th>
                <th className="px-4 py-3 text-right font-semibold">Receitas</th>
                <th className="px-4 py-3 text-right font-semibold">Despesas</th>
                <th className="px-4 py-3 text-right font-semibold">Transf. Créd.</th>
                <th className="px-4 py-3 text-right font-semibold">Transf. Déb.</th>
                <th className="px-4 py-3 text-right font-semibold">Saldo Atual</th>
                <th className="px-4 py-3 text-right font-semibold">Saldo Previsto</th>
                <th className="px-4 py-3 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((acc) => {
                const hasPending = acc.pendingCount > 0;
                return (
                  <tr
                    key={acc.id}
                    onClick={() => router.push(`/contas/${acc.id}${suffix}`)}
                    className={`cursor-pointer transition ${
                      hasPending
                        ? "border-l-4 border-l-amber-400 bg-amber-50/35 hover:bg-amber-50/70"
                        : "border-l-4 border-l-transparent hover:bg-emerald-50/50"
                    }`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: acc.color }}
                        >
                          <Wallet className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-slate-900">
                              {acc.name}
                            </p>
                            {hasPending ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                <Clock className="h-2.5 w-2.5" />
                                {acc.pendingCount}{" "}
                                {acc.pendingCount === 1
                                  ? "pendente"
                                  : "pendentes"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                Efetivada
                              </span>
                            )}
                            {!acc.include_in_total && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                Fora do total
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400">
                            {ACCOUNT_TYPE_LABELS[acc.type]}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-medium ${
                        acc.openingBalance < 0
                          ? "text-rose-600"
                          : "text-slate-600"
                      }`}
                    >
                      {formatCurrency(acc.openingBalance)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <p className="font-medium text-emerald-600">
                        {formatCurrency(acc.income)}
                      </p>
                      {acc.incomePending > 0 && (
                        <p className="text-[11px] font-medium text-amber-600">
                          +{formatCurrency(acc.incomePending)} pend.
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <p className="font-medium text-rose-600">
                        {formatCurrency(acc.expense)}
                      </p>
                      {acc.expensePending > 0 && (
                        <p className="text-[11px] font-medium text-amber-600">
                          +{formatCurrency(acc.expensePending)} pend.
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <p className="text-sky-600">
                        {formatCurrency(acc.transferCredit)}
                      </p>
                      {acc.transferCreditPending > 0 && (
                        <p className="text-[11px] font-medium text-amber-600">
                          +{formatCurrency(acc.transferCreditPending)} pend.
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <p className="text-amber-600">
                        {formatCurrency(acc.transferDebit)}
                      </p>
                      {acc.transferDebitPending > 0 && (
                        <p className="text-[11px] font-medium text-amber-600">
                          +{formatCurrency(acc.transferDebitPending)} pend.
                        </p>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-bold ${
                        acc.currentBalance >= 0
                          ? "text-slate-900"
                          : "text-rose-600"
                      }`}
                    >
                      {formatCurrency(acc.currentBalance)}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-bold ${
                        acc.projectedBalance >= 0
                          ? "text-indigo-700"
                          : "text-rose-600"
                      }`}
                    >
                      {formatCurrency(acc.projectedBalance)}
                    </td>
                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleDashboardVisibility(acc)}
                          title={
                            acc.include_in_total
                              ? "Somada no Dashboard (clique para ocultar do Dashboard)"
                              : "Oculta no Dashboard (clique para somar no Dashboard)"
                          }
                          className={`rounded-lg p-1.5 transition ${
                            acc.include_in_total
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                          }`}
                        >
                          {acc.include_in_total ? (
                            <Eye className="h-4 w-4" />
                          ) : (
                            <EyeOff className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setAccountToArchive(acc)}
                          title="Arquivar conta"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(`/contas/${acc.id}${suffix}`)
                          }
                          title="Ver detalhes e extrato da conta"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-100 hover:text-emerald-700"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {accounts.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-10 text-center text-xs text-slate-400"
                  >
                    Nenhuma conta cadastrada. Clique em &ldquo;Nova Conta&rdquo; para
                    começar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Nova Conta */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Nova Conta</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nome da conta
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Nubank, Poupança, Combustível..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tipo
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as AccountType)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Saldo Inicial (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Cor de identificação
                </label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-7 w-7 rounded-full transition ${
                        color === c ? "ring-2 ring-slate-900 ring-offset-2" : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={includeInTotal}
                  onChange={(e) => setIncludeInTotal(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                <span className="text-xs font-medium text-slate-700">
                  Incluir no saldo consolidado do Dashboard
                </span>
              </label>

              {error && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Criar Conta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(accountToArchive)}
        title="Arquivar conta"
        description={`Deseja arquivar a conta "${accountToArchive?.name ?? ""}"? Ela deixará de aparecer na lista ativa, mas o histórico de lançamentos será preservado.`}
        confirmLabel="Arquivar"
        variant="warning"
        loading={isPending}
        onConfirm={confirmArchive}
        onCancel={() => setAccountToArchive(null)}
      />
    </AppShell>
  );
}
