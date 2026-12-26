"use client";

import { useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useFinance } from "@/components/FinanceContext";
import { computeAccountDetail } from "@/lib/finance-engine";
import { AccountDetailView } from "@/components/AccountDetailView";

export default function ContaDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { workspace, month, year } = useFinance();

  const account = workspace.accounts.find((a) => a.id === params.id);

  const detail = useMemo(() => {
    if (!account) return null;
    const categoryMap = new Map(workspace.categories.map((c) => [c.id, c.name]));
    return computeAccountDetail(
      account,
      workspace.accounts,
      workspace.transactions,
      categoryMap,
      month,
      year
    );
  }, [account, workspace.accounts, workspace.transactions, workspace.categories, month, year]);

  if (!detail) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 p-6">
        <p className="text-sm font-semibold text-slate-700">
          Conta não encontrada.
        </p>
        <button
          type="button"
          onClick={() => router.push("/contas")}
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
        >
          Voltar para Contas
        </button>
      </div>
    );
  }

  return (
    <AccountDetailView
      user={workspace.user}
      month={month}
      year={year}
      detail={detail}
      accounts={workspace.accounts}
      categories={workspace.categories}
      creditCards={workspace.creditCards}
    />
  );
}
