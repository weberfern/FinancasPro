"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TransactionModal } from "@/components/TransactionModal";
import type { FinanceWorkspaceData } from "@/lib/data";
import type { TransactionType } from "@/types/finance";

interface FinanceContextValue {
  workspace: FinanceWorkspaceData;
  month: number;
  year: number;
  openQuickTransaction: (type: TransactionType) => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({
  workspace,
  children,
}: {
  workspace: FinanceWorkspaceData;
  children: React.ReactNode;
}) {
  const searchParams = useSearchParams();
  const now = new Date();
  const monthParam = Number(searchParams.get("month"));
  const yearParam = Number(searchParams.get("year"));

  const month =
    monthParam >= 1 && monthParam <= 12 ? monthParam : now.getMonth() + 1;
  const year =
    yearParam >= 2000 && yearParam <= 2100 ? yearParam : now.getFullYear();

  const [quickOpen, setQuickOpen] = useState(false);
  const [quickType, setQuickType] = useState<TransactionType>("expense");

  function openQuickTransaction(type: TransactionType) {
    setQuickType(type);
    setQuickOpen(true);
  }

  // Suporte a atalhos de tela inicial / widgets PWA (/?quick=income|expense|transfer)
  useEffect(() => {
    const quickParam = searchParams.get("quick");
    if (
      quickParam === "income" ||
      quickParam === "expense" ||
      quickParam === "transfer"
    ) {
      setQuickType(quickParam);
      setQuickOpen(true);
    }
  }, [searchParams]);

  // Atalhos globais de teclado (desktop): F1 = Receita, F2 = Despesa, F3 = Transferência
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.key === "F1") {
        e.preventDefault();
        openQuickTransaction("income");
      } else if (e.key === "F2") {
        e.preventDefault();
        openQuickTransaction("expense");
      } else if (e.key === "F3") {
        e.preventDefault();
        openQuickTransaction("transfer");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <FinanceContext.Provider
      value={{ workspace, month, year, openQuickTransaction }}
    >
      {children}
      <TransactionModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        accounts={workspace.accounts}
        categories={workspace.categories}
        creditCards={workspace.creditCards}
        transactions={workspace.transactions}
        defaultType={quickType}
      />
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error("useFinance deve ser usado dentro de FinanceProvider");
  }
  return ctx;
}
