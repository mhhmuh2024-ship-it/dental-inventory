import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local"
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Item = {
  id: string | number;
  item_no: number | string;
  category: string | null;
  description: string;
  length: number | string | null;
  size: string | null;
  current_stock: number;
};

export type Dentist = {
  id: string | number;
  name: string;
  clinic_name: string | null;
  phone: string | null;
};

export type JoinedDentistInfo = {
  name: string | null;
  clinic_name: string | null;
};

const LEDGER_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
});

export function formatLedgerDate(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return LEDGER_DATE_FORMATTER.format(parsed);
}

export function formatDentistDisplay(dentist: {
  name?: string | null;
  clinic_name?: string | null;
}): string {
  const name = dentist.name?.trim() ?? "";
  const clinic = dentist.clinic_name?.trim() ?? "";
  if (name && clinic) return `${name} (${clinic})`;
  return name || clinic || "-";
}

export function formatTransactionDentist(
  type: string,
  dentists: JoinedDentistInfo | JoinedDentistInfo[] | null | undefined
): string {
  if (type !== "OUT") return "-";
  const joined = Array.isArray(dentists) ? dentists[0] : dentists;
  if (!joined) return "-";
  return formatDentistDisplay(joined);
}
