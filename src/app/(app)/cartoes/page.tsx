"use client";

import { useMemo } from "react";
import { useFinance } from "@/components/FinanceContext";
import { computeCreditCardSummaries } from "@/lib/finance-engine";
import { CreditCardsView } from "@/components/CreditCardsView";

export default function CartoesPage() {
  const { workspace, month, year } = useFinance();

  const summaries = useMemo(
    () =>
      computeCreditCardSummaries(
        workspace.creditCards,
        workspace.invoices,
        workspace.transactions,
        workspace.accounts,
        month,
        year
      ),
    [
      workspace.creditCards,
      workspace.invoices,
      workspace.transactions,
      workspace.accounts,
      month,
      year,
    ]
  );

  return (
    <CreditCardsView
      user={workspace.user}
      month={month}
      year={year}
      cards={summaries}
      accounts={workspace.accounts}
      categories={workspace.categories}
      invoices={workspace.invoices}
      transactions={workspace.transactions}
    />
  );
}
