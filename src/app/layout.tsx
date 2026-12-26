import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "FinancasPro — Gestão Financeira Pessoal",
  description:
    "Controle multi-contas, lançamentos por competência e efetivação, cartões de crédito com ciclo de faturas e resumo mensal.",
  applicationName: "FinancasPro",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FinancasPro",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
