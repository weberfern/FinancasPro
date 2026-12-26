import type {
  Account,
  AccountWithBalances,
  CreditCard,
  CreditCardSummary,
  DailyEvolutionPoint,
  DashboardSummary,
  Invoice,
  RecurrenceSlice,
  RecurrenceType,
  Transaction,
} from "@/types/finance";
import { addMonths, clampDayToMonth, formatShortDate, toISODate } from "./format";

export function isInMonth(isoDate: string, month: number, year: number): boolean {
  const [y, m] = isoDate.slice(0, 10).split("-").map(Number);
  return y === year && m === month;
}

export function endOfMonthISO(month: number, year: number): string {
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

/**
 * Divide um valor total em N parcelas exatas absorvendo centavos na 1ª parcela.
 */
export function splitInstallments(totalAmount: number, count: number): number[] {
  if (count <= 1) return [Number(totalAmount.toFixed(2))];
  const totalCents = Math.round(totalAmount * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;

  return Array.from({ length: count }, (_, idx) => {
    const cents = idx === 0 ? baseCents + remainder : baseCents;
    return Number((cents / 100).toFixed(2));
  });
}

/**
 * Determina competência, data de fechamento e data de vencimento da fatura
 * para uma compra realizada na data informada.
 */
export function resolveInvoiceCycle(
  purchaseDateISO: string,
  closingDay: number,
  dueDay: number,
  monthOffset = 0
): {
  referenceMonth: number;
  referenceYear: number;
  closingDate: string;
  dueDate: string;
} {
  const [pYear, pMonth, pDay] = purchaseDateISO.slice(0, 10).split("-").map(Number);

  // Compras a partir do dia de fechamento entram na fatura do mês seguinte
  const baseOffset = pDay >= closingDay ? 1 : 0;
  const target = addMonths(pYear, pMonth, baseOffset + monthOffset);

  const closingDate = clampDayToMonth(target.year, target.month, closingDay);

  // Se vencimento é menor que fechamento (ex.: fecha dia 25, vence dia 5), vence no mês seguinte
  const dueTarget =
    dueDay < closingDay ? addMonths(target.year, target.month, 1) : target;
  const dueDate = clampDayToMonth(dueTarget.year, dueTarget.month, dueDay);

  return {
    referenceMonth: target.month,
    referenceYear: target.year,
    closingDate,
    dueDate,
  };
}

/**
 * Calcula saldos e movimentações mensais por conta.
 * Saldo Atual = saldo inicial + movimentações efetivadas (is_paid = true) até hoje/mês.
 * Saldo Previsto = saldo inicial + todas as movimentações (efetivadas + pendentes) até o fim do mês.
 */
export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
  month: number,
  year: number
): AccountWithBalances[] {
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const monthEnd = endOfMonthISO(month, year);

  return accounts.map((acc) => {
    let openingBalance = Number(acc.initial_balance) || 0;
    let income = 0;
    let incomePending = 0;
    let expense = 0;
    let expensePending = 0;
    let transferCredit = 0;
    let transferCreditPending = 0;
    let transferDebit = 0;
    let transferDebitPending = 0;
    let pendingCount = 0;

    let currentBalance = Number(acc.initial_balance) || 0;
    let projectedBalance = Number(acc.initial_balance) || 0;

    for (const tx of transactions) {
      if (tx.invoice_id) continue; // compras no cartão não alteram conta até o pagamento da fatura
      const amt = Number(tx.amount) || 0;
      const txDate = tx.date.slice(0, 10);
      const beforeMonth = txDate < monthStart;
      const inSelectedMonth = isInMonth(txDate, month, year);
      const upToMonthEnd = txDate <= monthEnd;

      if (tx.type === "income" && tx.account_id === acc.id) {
        if (beforeMonth) openingBalance += amt;
        if (inSelectedMonth) {
          if (tx.is_paid) income += amt;
          else {
            incomePending += amt;
            pendingCount += 1;
          }
        }
        if (upToMonthEnd) {
          projectedBalance += amt;
          if (tx.is_paid) currentBalance += amt;
        }
      } else if (tx.type === "expense" && tx.account_id === acc.id) {
        if (beforeMonth) openingBalance -= amt;
        if (inSelectedMonth) {
          if (tx.is_paid) expense += amt;
          else {
            expensePending += amt;
            pendingCount += 1;
          }
        }
        if (upToMonthEnd) {
          projectedBalance -= amt;
          if (tx.is_paid) currentBalance -= amt;
        }
      } else if (tx.type === "transfer") {
        if (tx.account_id === acc.id) {
          if (beforeMonth) openingBalance -= amt;
          if (inSelectedMonth) {
            if (tx.is_paid) transferDebit += amt;
            else {
              transferDebitPending += amt;
              pendingCount += 1;
            }
          }
          if (upToMonthEnd) {
            projectedBalance -= amt;
            if (tx.is_paid) currentBalance -= amt;
          }
        }
        if (tx.destination_account_id === acc.id) {
          if (beforeMonth) openingBalance += amt;
          if (inSelectedMonth) {
            if (tx.is_paid) transferCredit += amt;
            else {
              transferCreditPending += amt;
              pendingCount += 1;
            }
          }
          if (upToMonthEnd) {
            projectedBalance += amt;
            if (tx.is_paid) currentBalance += amt;
          }
        }
      }
    }

    return {
      ...acc,
      openingBalance,
      income,
      incomePending,
      expense,
      expensePending,
      transferCredit,
      transferCreditPending,
      transferDebit,
      transferDebitPending,
      pendingCount,
      currentBalance,
      projectedBalance,
    };
  });
}

function getBaseInstallmentKey(description: string): string {
  return description
    .replace(/(?:parcela\s*)?\b\d{1,2}\s*\/\s*\d{1,2}\b/gi, "")
    .replace(/[-\s]+$/g, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Calcula limite total, valor em aberto (comprometido como no banco), limite disponível e fatura atual por cartão.
 *
 * Regras bancárias de consumo de limite:
 * - Parcelamentos (k/N): comprometem o saldo restante INTEIRO (k..N), mesmo que as parcelas
 *   futuras ainda não tenham sido projetadas em faturas seguintes (ex.: 10x500 consome 5.000).
 * - Parcelas aceleradas na mesma fatura (ex.: 1/12..12/12 juntas): contam apenas o valor facial uma vez.
 * - Despesas variáveis e fixas/recorrentes: consomem limite apenas em faturas não pagas até o ciclo
 *   corrente/selecionado (assinaturas projetadas 12 meses à frente não travam o limite do cartão).
 * - Estornos/créditos (type = 'income' na fatura): abatem o valor comprometido.
 */
export function computeCreditCardSummaries(
  cards: CreditCard[],
  invoices: Invoice[],
  transactions: Transaction[],
  accounts: Account[],
  month: number,
  year: number
): CreditCardSummary[] {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  const invoiceTotals = new Map<string, number>();
  const txByInvoice = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (!tx.invoice_id) continue;
    const signed =
      tx.type === "income" ? -(Number(tx.amount) || 0) : Number(tx.amount) || 0;
    invoiceTotals.set(
      tx.invoice_id,
      (invoiceTotals.get(tx.invoice_id) ?? 0) + signed
    );
    const list = txByInvoice.get(tx.invoice_id) ?? [];
    list.push(tx);
    txByInvoice.set(tx.invoice_id, list);
  }

  const now = new Date();
  const cutoffYM = Math.max(
    year * 12 + month,
    now.getFullYear() * 12 + (now.getMonth() + 1)
  );

  return cards.map((card) => {
    const cardInvoices = invoices.filter((inv) => inv.credit_card_id === card.id);
    const unpaidInvoices = cardInvoices.filter((inv) => inv.status !== "paid");
    const unpaidInvoiceIds = new Set(unpaidInvoices.map((inv) => inv.id));

    // Coleta todas as transações em faturas não pagas deste cartão
    const unpaidTxs: Array<{ tx: Transaction; inv: Invoice }> = [];
    for (const inv of unpaidInvoices) {
      for (const tx of txByInvoice.get(inv.id) ?? []) {
        unpaidTxs.push({ tx, inv });
      }
    }

    // Detecta compras parceladas aceleradas (múltiplas parcelas do mesmo item dentro da mesma fatura)
    const acceleratedInInvoice = new Map<string, Set<number>>();
    for (const { tx, inv } of unpaidTxs) {
      if (tx.installment_current && tx.installment_total) {
        const k = `${inv.id}|${getBaseInstallmentKey(tx.description)}|${tx.installment_total}|${tx.notes ?? ""}`;
        const set = acceleratedInInvoice.get(k) ?? new Set<number>();
        set.add(tx.installment_current);
        acceleratedInInvoice.set(k, set);
      }
    }

    // Rastreia a maior/menor parcela presente por compra (para nunca duplicar nem deixar de reservar)
    const installmentGroups = new Map<
      string,
      {
        sumActual: number;
        maxCurrent: number;
        total: number;
        unitAmount: number;
      }
    >();

    let openAmount = 0;

    for (const { tx, inv } of unpaidTxs) {
      const amt = Number(tx.amount) || 0;
      const invYM = inv.reference_year * 12 + inv.reference_month;

      // Estorno / crédito abate sempre em faturas não pagas
      if (tx.type === "income") {
        if (invYM <= cutoffYM || inv.status === "closed") {
          openAmount -= amt;
        }
        continue;
      }

      const isInstallment =
        Boolean(tx.installment_current) &&
        Boolean(tx.installment_total) &&
        (tx.installment_total ?? 0) > 1;

      if (isInstallment) {
        const accKey = `${inv.id}|${getBaseInstallmentKey(tx.description)}|${tx.installment_total}|${tx.notes ?? ""}`;
        const accSet = acceleratedInInvoice.get(accKey);
        if (accSet && accSet.size > 1) {
          // Parcelas aceleradas na mesma fatura: soma valor facial uma única vez
          openAmount += amt;
          continue;
        }

        const groupKey = tx.installment_group_id
          ? `g:${tx.installment_group_id}`
          : `b:${getBaseInstallmentKey(tx.description)}|${tx.installment_total}|${amt.toFixed(2)}|${tx.notes ?? ""}`;

        const currentGroup = installmentGroups.get(groupKey) ?? {
          sumActual: 0,
          maxCurrent: 0,
          total: tx.installment_total!,
          unitAmount: amt,
        };
        currentGroup.sumActual += amt;
        currentGroup.maxCurrent = Math.max(
          currentGroup.maxCurrent,
          tx.installment_current!
        );
        currentGroup.unitAmount = amt;
        installmentGroups.set(groupKey, currentGroup);
      } else {
        // Variáveis e Fixas: comprometem limite apenas em faturas fechadas ou até o ciclo atual/selecionado
        if (unpaidInvoiceIds.has(inv.id) && (inv.status === "closed" || invYM <= cutoffYM)) {
          openAmount += amt;
        }
      }
    }

    // Soma as parcelas existentes + reserva o valor das parcelas futuras que ainda não estão no banco
    for (const grp of installmentGroups.values()) {
      const missingFutureCount = Math.max(0, grp.total - grp.maxCurrent);
      openAmount += grp.sumActual + missingFutureCount * grp.unitAmount;
    }

    openAmount = Math.max(0, Number(openAmount.toFixed(2)));

    const currentInvoice =
      cardInvoices.find(
        (inv) => inv.reference_month === month && inv.reference_year === year
      ) ?? null;

    const currentInvoiceTotal = currentInvoice
      ? (invoiceTotals.get(currentInvoice.id) ?? 0)
      : 0;

    return {
      ...card,
      paymentAccountName: accountMap.get(card.payment_account_id) ?? "Conta",
      openAmount,
      availableLimit: Number((Number(card.credit_limit) - openAmount).toFixed(2)),
      currentInvoice,
      currentInvoiceTotal,
    };
  });
}

/**
 * Consolida o Dashboard / Resumo Mensal.
 * Evita dupla contagem ignorando transações de pagamento de fatura nas Saídas (usa as despesas individuais).
 */
export function computeDashboardSummary(
  accounts: Account[],
  transactions: Transaction[],
  invoices: Invoice[],
  month: number,
  year: number
): DashboardSummary {
  const accountBalances = computeAccountBalances(accounts, transactions, month, year);
  const includedAccounts = accountBalances.filter((a) => a.include_in_total && !a.is_archived);

  const currentBalance = includedAccounts.reduce((s, a) => s + a.currentBalance, 0);
  let projectedBalance = includedAccounts.reduce((s, a) => s + a.projectedBalance, 0);

  // Subtrair faturas ainda não pagas com vencimento até o fim do mês do Saldo Previsto
  const monthEnd = endOfMonthISO(month, year);
  const invoiceMap = new Map(invoices.map((i) => [i.id, i]));
  const unpaidInvoicesDueThisMonth = invoices.filter(
    (inv) => inv.status !== "paid" && inv.due_date <= monthEnd
  );
  const unpaidDueIds = new Set(unpaidInvoicesDueThisMonth.map((i) => i.id));

  for (const tx of transactions) {
    if (tx.invoice_id && unpaidDueIds.has(tx.invoice_id)) {
      const amt = Number(tx.amount) || 0;
      projectedBalance += tx.type === "income" ? amt : -amt;
    }
  }

  let totalIncome = 0;
  let totalExpense = 0;

  const recurrenceTotals: Record<RecurrenceType, number> = {
    fixed: 0,
    installment: 0,
    variable: 0,
  };

  const monthExpenses: Transaction[] = [];

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "transfer") continue;

    if (tx.type === "income" && !tx.invoice_id && isInMonth(tx.date, month, year)) {
      totalIncome += amt;
    } else if (tx.invoice_id && tx.type === "income") {
      // Estorno / crédito na fatura abate o total de saídas da competência da fatura
      const inv = invoiceMap.get(tx.invoice_id);
      if (inv && inv.reference_month === month && inv.reference_year === year) {
        totalExpense -= amt;
      }
    } else if (tx.type === "expense" && !tx.is_invoice_payment) {
      // Se for compra de cartão, usa competência da fatura; se em conta, usa data da transação
      let belongsToMonth = isInMonth(tx.date, month, year);
      if (tx.invoice_id) {
        const inv = invoiceMap.get(tx.invoice_id);
        if (inv) {
          belongsToMonth = inv.reference_month === month && inv.reference_year === year;
        }
      }

      if (belongsToMonth) {
        totalExpense += amt;
        recurrenceTotals[tx.recurrence_type] += amt;
        monthExpenses.push(tx);
      }
    }
  }

  const pendingExpenses = monthExpenses
    .filter((tx) => !tx.is_paid && !tx.invoice_id)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);

  const recentExpenses = [...monthExpenses]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  // Evolução dos últimos 7 dias (a partir de hoje ou fim do mês selecionado se passado)
  const today = new Date();
  const isCurrentMonth =
    today.getFullYear() === year && today.getMonth() + 1 === month;
  const anchorDate = isCurrentMonth ? today : new Date(year, month, 0);

  const last7Days: DailyEvolutionPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(anchorDate);
    d.setDate(anchorDate.getDate() - i);
    const iso = toISODate(d);

    let dayIncome = 0;
    let dayExpense = 0;
    for (const tx of transactions) {
      if (tx.date.slice(0, 10) !== iso || tx.type === "transfer" || tx.is_invoice_payment) {
        continue;
      }
      if (tx.type === "income") dayIncome += Number(tx.amount) || 0;
      if (tx.type === "expense") dayExpense += Number(tx.amount) || 0;
    }

    last7Days.push({
      date: iso,
      label: formatShortDate(iso),
      income: dayIncome,
      expense: dayExpense,
      net: dayIncome - dayExpense,
    });
  }

  const totalRec =
    recurrenceTotals.fixed +
    recurrenceTotals.installment +
    recurrenceTotals.variable;

  const recurrenceBreakdown: RecurrenceSlice[] = [
    {
      type: "fixed",
      label: "Fixas",
      total: recurrenceTotals.fixed,
      percentage: totalRec > 0 ? Math.round((recurrenceTotals.fixed / totalRec) * 100) : 0,
      color: "#6366f1",
    },
    {
      type: "installment",
      label: "Parceladas",
      total: recurrenceTotals.installment,
      percentage:
        totalRec > 0 ? Math.round((recurrenceTotals.installment / totalRec) * 100) : 0,
      color: "#f59e0b",
    },
    {
      type: "variable",
      label: "Variáveis",
      total: recurrenceTotals.variable,
      percentage: totalRec > 0 ? Math.round((recurrenceTotals.variable / totalRec) * 100) : 0,
      color: "#10b981",
    },
  ];

  return {
    totalIncome,
    totalExpense,
    currentBalance,
    projectedBalance,
    last7Days,
    pendingExpenses,
    recentExpenses,
    recurrenceBreakdown,
  };
}

export interface AccountStatementItem {
  transaction: Transaction;
  signedAmount: number;
  isCredit: boolean;
  subtitle: string;
}

export interface AccountDailyStatementGroup {
  date: string;
  dayLabel: string;
  items: AccountStatementItem[];
  dayIncome: number;
  dayExpense: number;
  runningBalance: number;
}

export interface AccountDetailSummary {
  account: Account;
  initialBalance: number;
  incomePaid: number;
  incomePending: number;
  transferCreditPaid: number;
  transferCreditPending: number;
  transferDebitPaid: number;
  transferDebitPending: number;
  expensePaid: number;
  expensePending: number;
  currentBalance: number;
  projectedBalance: number;
  balanceWithoutInitial: number;
  dailyGroups: AccountDailyStatementGroup[];
}

const WEEKDAYS_PT = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];

function formatDayHeaderPT(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = WEEKDAYS_PT[dt.getDay()] ?? "";
  return `${String(d).padStart(2, "0")} • ${weekday}`;
}

/**
 * Calcula detalhamento completo de uma conta específica e seu extrato agrupado por dia
 * com saldo acumulado (running balance) ao final de cada dia.
 */
export function computeAccountDetail(
  account: Account,
  accounts: Account[],
  transactions: Transaction[],
  categoryMap: Map<string, string>,
  month: number,
  year: number
): AccountDetailSummary {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const monthEnd = endOfMonthISO(month, year);

  const initialBalance = Number(account.initial_balance) || 0;
  let balanceBeforeMonth = initialBalance;

  let incomePaid = 0;
  let incomePending = 0;
  let transferCreditPaid = 0;
  let transferCreditPending = 0;
  let transferDebitPaid = 0;
  let transferDebitPending = 0;
  let expensePaid = 0;
  let expensePending = 0;

  let currentBalance = initialBalance;
  let projectedBalance = initialBalance;

  const monthItemsByDate = new Map<string, AccountStatementItem[]>();

  for (const tx of transactions) {
    if (tx.invoice_id) continue;
    const isOrigin = tx.account_id === account.id;
    const isDest = tx.type === "transfer" && tx.destination_account_id === account.id;
    if (!isOrigin && !isDest) continue;

    const amt = Number(tx.amount) || 0;
    const txDate = tx.date.slice(0, 10);

    let signedAmount = 0;
    let isCredit = false;
    let subtitle = tx.category_id ? (categoryMap.get(tx.category_id) ?? "") : "";

    if (tx.type === "income" && isOrigin) {
      signedAmount = amt;
      isCredit = true;
    } else if (tx.type === "expense" && isOrigin) {
      signedAmount = -amt;
      isCredit = false;
    } else if (tx.type === "transfer") {
      if (isDest) {
        signedAmount = amt;
        isCredit = true;
        subtitle = `de ${accountMap.get(tx.account_id ?? "") ?? "Conta"}`;
      } else {
        signedAmount = -amt;
        isCredit = false;
        subtitle = `para ${accountMap.get(tx.destination_account_id ?? "") ?? "Conta"}`;
      }
    }

    if (txDate < monthStart && tx.is_paid) {
      balanceBeforeMonth += signedAmount;
    }

    if (txDate <= monthEnd) {
      projectedBalance += signedAmount;
      if (tx.is_paid) {
        currentBalance += signedAmount;
      }
    }

    if (isInMonth(txDate, month, year)) {
      if (tx.type === "income" && isOrigin) {
        if (tx.is_paid) incomePaid += amt;
        else incomePending += amt;
      } else if (tx.type === "expense" && isOrigin) {
        if (tx.is_paid) expensePaid += amt;
        else expensePending += amt;
      } else if (tx.type === "transfer") {
        if (isDest) {
          if (tx.is_paid) transferCreditPaid += amt;
          else transferCreditPending += amt;
        } else {
          if (tx.is_paid) transferDebitPaid += amt;
          else transferDebitPending += amt;
        }
      }

      const list = monthItemsByDate.get(txDate) ?? [];
      list.push({ transaction: tx, signedAmount, isCredit, subtitle });
      monthItemsByDate.set(txDate, list);
    }
  }

  // Ordenar datas em ordem crescente para calcular runningBalance corretamente, depois inverter
  const sortedDatesAsc = Array.from(monthItemsByDate.keys()).sort((a, b) =>
    a.localeCompare(b)
  );

  let running = balanceBeforeMonth;
  const groupsAsc: AccountDailyStatementGroup[] = sortedDatesAsc.map((date) => {
    const items = monthItemsByDate.get(date) ?? [];
    let dayIncome = 0;
    let dayExpense = 0;

    for (const item of items) {
      if (item.isCredit) dayIncome += Math.abs(item.signedAmount);
      else dayExpense += Math.abs(item.signedAmount);
      if (item.transaction.is_paid) {
        running += item.signedAmount;
      }
    }

    return {
      date,
      dayLabel: formatDayHeaderPT(date),
      items,
      dayIncome,
      dayExpense,
      runningBalance: running,
    };
  });

  return {
    account,
    initialBalance: balanceBeforeMonth,
    incomePaid,
    incomePending,
    transferCreditPaid,
    transferCreditPending,
    transferDebitPaid,
    transferDebitPending,
    expensePaid,
    expensePending,
    currentBalance,
    projectedBalance,
    balanceWithoutInitial: currentBalance - balanceBeforeMonth,
    dailyGroups: groupsAsc.reverse(),
  };
}

export interface InvoiceDailyGroup {
  date: string;
  dayLabel: string;
  items: Transaction[];
  runningInvoiceTotal: number;
}

/**
 * Agrupa lançamentos de uma fatura por dia (DD/MM/YYYY • dia-da-semana)
 * calculando o total acumulado da fatura ao final de cada dia.
 */
export interface CardInstallmentPlan {
  groupKey: string;
  baseDescription: string;
  cardSuffix: string | null;
  categoryId: string | null;
  installmentAmount: number;
  totalInstallments: number;
  paidCount: number;
  remainingCount: number;
  remainingAmount: number; // valor exato para quitar/adiantar hoje (sem desconto)
  nextDueDate: string | null;
  remainingTransactionIds: string[];
  currentInvoiceTxId: string | null;
}

/**
 * Agrupa todos os parcelamentos ativos de um cartão de crédito,
 * calculando parcelas pagas, restantes e o valor necessário para quitar/adiantar.
 */
export function computeCardInstallmentPlans(
  cardId: string,
  invoices: Invoice[],
  transactions: Transaction[]
): CardInstallmentPlan[] {
  const cardInvoices = invoices.filter((i) => i.credit_card_id === cardId);
  const invMap = new Map(cardInvoices.map((i) => [i.id, i]));

  type GroupAcc = {
    groupKey: string;
    baseDescription: string;
    cardSuffix: string | null;
    categoryId: string | null;
    installmentAmount: number;
    totalInstallments: number;
    paidNumbers: Set<number>;
    unpaidNumbers: Set<number>;
    remainingAmount: number;
    nextDueDate: string | null;
    remainingTransactionIds: string[];
    currentInvoiceTxId: string | null;
    minUnpaidNumber: number;
  };

  // Ignora parcelas aceleradas dentro da mesma fatura (ex.: Suno 1/12..12/12)
  const instInSameInvoice = new Map<string, Set<number>>();
  for (const tx of transactions) {
    if (!tx.invoice_id || !invMap.has(tx.invoice_id)) continue;
    if (tx.type !== "expense" || !tx.installment_current || !tx.installment_total) {
      continue;
    }
    const k = `${tx.invoice_id}|${getBaseInstallmentKey(tx.description)}|${tx.installment_total}|${tx.notes ?? ""}`;
    const set = instInSameInvoice.get(k) ?? new Set<number>();
    set.add(tx.installment_current);
    instInSameInvoice.set(k, set);
  }

  const groups = new Map<string, GroupAcc>();

  for (const tx of transactions) {
    if (!tx.invoice_id) continue;
    const inv = invMap.get(tx.invoice_id);
    if (!inv || tx.type !== "expense") continue;
    if (
      !tx.installment_current ||
      !tx.installment_total ||
      tx.installment_total <= 1
    ) {
      continue;
    }

    const accKey = `${inv.id}|${getBaseInstallmentKey(tx.description)}|${tx.installment_total}|${tx.notes ?? ""}`;
    const accSet = instInSameInvoice.get(accKey);
    if (accSet && accSet.size > 1) continue;

    const amt = Number(tx.amount) || 0;
    const baseKey = getBaseInstallmentKey(tx.description);
    const groupKey = tx.installment_group_id
      ? `g:${tx.installment_group_id}`
      : `b:${baseKey}|${tx.installment_total}|${amt.toFixed(2)}|${tx.notes ?? ""}`;

    const cleanDesc = tx.description
      .replace(/(?:parcela\s*)?\b\d{1,2}\s*\/\s*\d{1,2}\b/gi, "")
      .replace(/[-\s]+$/g, "")
      .trim();

    const g = groups.get(groupKey) ?? {
      groupKey,
      baseDescription: cleanDesc || tx.description,
      cardSuffix: tx.notes ?? null,
      categoryId: tx.category_id,
      installmentAmount: amt,
      totalInstallments: tx.installment_total,
      paidNumbers: new Set<number>(),
      unpaidNumbers: new Set<number>(),
      remainingAmount: 0,
      nextDueDate: null,
      remainingTransactionIds: [],
      currentInvoiceTxId: null,
      minUnpaidNumber: Number.MAX_SAFE_INTEGER,
    };

    if (inv.status === "paid" || tx.is_paid) {
      g.paidNumbers.add(tx.installment_current);
    } else {
      g.unpaidNumbers.add(tx.installment_current);
      g.remainingAmount += amt;
      g.remainingTransactionIds.push(tx.id);
      if (!g.nextDueDate || inv.due_date < g.nextDueDate) {
        g.nextDueDate = inv.due_date;
      }
      if (tx.installment_current < g.minUnpaidNumber) {
        g.minUnpaidNumber = tx.installment_current;
        g.currentInvoiceTxId = tx.id;
      }
    }

    groups.set(groupKey, g);
  }

  const plans: CardInstallmentPlan[] = [];
  for (const g of groups.values()) {
    if (g.unpaidNumbers.size === 0) continue; // já totalmente quitado
    const maxPaid = g.paidNumbers.size > 0 ? Math.max(...g.paidNumbers) : 0;
    const minUnpaid = Math.min(...g.unpaidNumbers);
    const paidCount = Math.max(maxPaid, minUnpaid - 1);
    const remainingCount = Math.max(0, g.totalInstallments - paidCount);

    // Se houver parcelas futuras ainda não projetadas no banco, inclui no valor de quitação
    const missingCount = Math.max(0, remainingCount - g.unpaidNumbers.size);
    const remainingAmount = Number(
      (g.remainingAmount + missingCount * g.installmentAmount).toFixed(2)
    );

    plans.push({
      groupKey: g.groupKey,
      baseDescription: g.baseDescription,
      cardSuffix: g.cardSuffix,
      categoryId: g.categoryId,
      installmentAmount: g.installmentAmount,
      totalInstallments: g.totalInstallments,
      paidCount,
      remainingCount,
      remainingAmount,
      nextDueDate: g.nextDueDate,
      remainingTransactionIds: g.remainingTransactionIds,
      currentInvoiceTxId: g.currentInvoiceTxId,
    });
  }

  return plans.sort((a, b) => b.remainingAmount - a.remainingAmount);
}

export function computeInvoiceDailyGroups(
  invoiceTransactions: Transaction[]
): InvoiceDailyGroup[] {
  const byDate = new Map<string, Transaction[]>();

  for (const tx of invoiceTransactions) {
    const d = tx.date.slice(0, 10);
    const list = byDate.get(d) ?? [];
    list.push(tx);
    byDate.set(d, list);
  }

  const datesAsc = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));
  let running = 0;

  const groupsAsc: InvoiceDailyGroup[] = datesAsc.map((iso) => {
    const items = byDate.get(iso) ?? [];
    for (const tx of items) {
      const amt = Number(tx.amount) || 0;
      running += tx.type === "income" ? -amt : amt;
    }

    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const weekday = WEEKDAYS_PT[dt.getDay()] ?? "";
    const dayLabel = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y} • ${weekday}`;

    return {
      date: iso,
      dayLabel,
      items,
      runningInvoiceTotal: Number(running.toFixed(2)),
    };
  });

  return groupsAsc.reverse();
}
