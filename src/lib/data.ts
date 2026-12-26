import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type {
  Account,
  Category,
  CreditCard,
  Invoice,
  Transaction,
  UserProfile,
} from "@/types/finance";

export interface FinanceWorkspaceData {
  user: UserProfile;
  accounts: Account[];
  categories: Category[];
  creditCards: CreditCard[];
  invoices: Invoice[];
  transactions: Transaction[];
}

export async function loadFinanceWorkspace(): Promise<FinanceWorkspaceData | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) return null;

  const [
    profileRes,
    accountsRes,
    categoriesRes,
    cardsRes,
    invoicesRes,
    transactionsRes,
  ] = await Promise.all([
    supabase.from("users").select("*").eq("id", authUser.id).maybeSingle(),
    supabase
      .from("accounts")
      .select("*")
      .eq("is_archived", false)
      .order("created_at", { ascending: true }),
    supabase
      .from("categories")
      .select("*")
      .eq("is_archived", false)
      .order("name", { ascending: true }),
    supabase
      .from("credit_cards")
      .select("*")
      .eq("is_archived", false)
      .order("created_at", { ascending: true }),
    supabase
      .from("invoices")
      .select("*")
      .order("reference_year", { ascending: false })
      .order("reference_month", { ascending: false }),
    supabase
      .from("transactions")
      .select("*")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  const user: UserProfile = profileRes.data ?? {
    id: authUser.id,
    full_name:
      (authUser.user_metadata?.full_name as string) ??
      authUser.email?.split("@")[0] ??
      "Usuário",
    email: authUser.email ?? "",
    currency: "BRL",
  };

  return {
    user,
    accounts: (accountsRes.data ?? []) as Account[],
    categories: (categoriesRes.data ?? []) as Category[],
    creditCards: (cardsRes.data ?? []) as CreditCard[],
    invoices: (invoicesRes.data ?? []) as Invoice[],
    transactions: (transactionsRes.data ?? []) as Transaction[],
  };
}
