"use client";

import { useMemo } from "react";
import { useFinance } from "@/components/FinanceContext";
import { computeAccountBalances } from "@/lib/finance-engine";
import { AccountsView } from "@/components/AccountsView";

export default function ContasPage() {
  const { workspace, month, year } = useFinance();

  const balances = useMemo(
    () =>
      computeAccountBalances(
        workspace.accounts,
        workspace.transactions,
        month,
        year
      ),
    [workspace.accounts, workspace.transactions, month, year]
  );

  return (
    <AccountsView
      user={workspace.user}
      month={month}
      year={year}
      accounts={balances}
    />
  );
}
