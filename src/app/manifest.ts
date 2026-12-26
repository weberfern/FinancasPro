import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FinancasPro — Gestão Financeira Pessoal",
    short_name: "FinancasPro",
    description:
      "Controle multi-contas, lançamentos por competência/efetivação, cartões de crédito com ciclo de faturas e resumo mensal.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#020617",
    theme_color: "#059669",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Nova Receita",
        short_name: "Receita",
        description: "Lançar uma nova receita rapidamente",
        url: "/?quick=income",
      },
      {
        name: "Nova Despesa",
        short_name: "Despesa",
        description: "Lançar uma nova despesa rapidamente",
        url: "/?quick=expense",
      },
      {
        name: "Transferência",
        short_name: "Transferir",
        description: "Transferir saldo entre suas contas",
        url: "/?quick=transfer",
      },
      {
        name: "Cartões e Faturas",
        short_name: "Cartões",
        description: "Consultar limite e faturas abertas",
        url: "/cartoes",
      },
    ],
  };
}
