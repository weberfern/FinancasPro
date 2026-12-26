export type AccountType =
  | "checking"
  | "savings"
  | "investment"
  | "wallet"
  | "purpose";

export type CategoryType = "income" | "expense";

export type TransactionType = "income" | "expense" | "transfer";

export type RecurrenceType = "fixed" | "installment" | "variable";

export type InvoiceStatus = "open" | "closed" | "paid";

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  currency: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  initial_balance: number;
  color: string;
  icon: string;
  include_in_total: boolean;
  is_archived: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  parent_id: string | null;
  name: string;
  type: CategoryType;
  color: string;
  icon: string;
  is_archived: boolean;
  created_at: string;
}

export interface CreditCard {
  id: string;
  user_id: string;
  payment_account_id: string;
  name: string;
  brand: string;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  color: string;
  is_archived: boolean;
  created_at: string;
}

export interface Invoice {
  id: string;
  user_id: string;
  credit_card_id: string;
  reference_month: number;
  reference_year: number;
  closing_date: string;
  due_date: string;
  status: InvoiceStatus;
  paid_at: string | null;
  payment_transaction_id: string | null;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  description: string;
  amount: number;
  date: string;
  is_paid: boolean;
  recurrence_type: RecurrenceType;
  installment_group_id: string | null;
  installment_current: number | null;
  installment_total: number | null;
  category_id: string | null;
  account_id: string | null;
  destination_account_id: string | null;
  invoice_id: string | null;
  is_invoice_payment: boolean;
  notes: string | null;
  created_at: string;
}

export interface AccountWithBalances extends Account {
  openingBalance: number;
  income: number;
  incomePending: number;
  expense: number;
  expensePending: number;
  transferCredit: number;
  transferCreditPending: number;
  transferDebit: number;
  transferDebitPending: number;
  pendingCount: number;
  currentBalance: number;
  projectedBalance: number;
}

export interface CreditCardSummary extends CreditCard {
  paymentAccountName: string;
  openAmount: number;
  availableLimit: number;
  currentInvoice: Invoice | null;
  currentInvoiceTotal: number;
}

export interface RecurrenceSlice {
  type: RecurrenceType;
  label: string;
  total: number;
  percentage: number;
  color: string;
}

export interface DailyEvolutionPoint {
  date: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface DashboardSummary {
  totalIncome: number;
  totalExpense: number;
  currentBalance: number;
  projectedBalance: number;
  last7Days: DailyEvolutionPoint[];
  pendingExpenses: Transaction[];
  recentExpenses: Transaction[];
  recurrenceBreakdown: RecurrenceSlice[];
}
