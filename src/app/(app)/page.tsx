"use client";

import { useMemo } from "react";
import { useFinance } from "@/components/FinanceContext";
import { computeDashboardSummary } from "@/lib/finance-engine";
import { DashboardView } from "@/components/DashboardView";

export default function DashboardPage() {
  const { workspace, month, year } = useFinance();

  const summary = useMemo(
    () =>
      computeDashboardSummary(
        workspace.accounts,
        workspace.transactions,
        workspace.invoices,
        month,
        year
      ),
    [workspace.accounts, workspace.transactions, workspace.invoices, month, year]
  );

  return (
    <DashboardView
      user={workspace.user}
      month={month}
      year={year}
      summary={summary}
      accounts={workspace.accounts}
      categories={workspace.categories}
      creditCards={workspace.creditCards}
    />
  );
}
