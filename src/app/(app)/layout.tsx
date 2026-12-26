import { Suspense } from "react";
import { redirect } from "next/navigation";
import { loadFinanceWorkspace } from "@/lib/data";
import { FinanceProvider } from "@/components/FinanceContext";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const workspace = await loadFinanceWorkspace();
  if (!workspace) redirect("/login");

  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <FinanceProvider workspace={workspace}>{children}</FinanceProvider>
    </Suspense>
  );
}
