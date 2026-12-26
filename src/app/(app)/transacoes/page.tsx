"use client";

import { useFinance } from "@/components/FinanceContext";
import { TransactionsView } from "@/components/TransactionsView";

export default function TransacoesPage() {
  const { workspace, month, year } = useFinance();

  return (
    <TransactionsView
      user={workspace.user}
      month={month}
      year={year}
      accounts={workspace.accounts}
      categories={workspace.categories}
      creditCards={workspace.creditCards}
      invoices={workspace.invoices}
      transactions={workspace.transactions}
    />
  );
}
