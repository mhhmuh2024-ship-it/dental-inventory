"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/lib/supabase";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

type JoinedItemInfo = {
  item_no: number | string | null;
  description: string | null;
  category: string | null;
};

type TransactionRow = {
  id: string | number;
  item_id: string | number;
  type: string;
  quantity: number;
  created_at: string;
  items: JoinedItemInfo | JoinedItemInfo[] | null;
};

type AggregatedReportRow = {
  itemId: string;
  item_no: number | string;
  description: string;
  category: string;
  totalRestocked: number;
  totalSold: number;
};

function getPreviousMonthDefaults() {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return {
    month: prev.getMonth(),
    year: prev.getFullYear(),
  };
}

function getYearOptions(): number[] {
  const currentYear = new Date().getFullYear();
  const years = new Set<number>([
    currentYear - 2,
    currentYear - 1,
    currentYear,
    currentYear + 1,
    2026,
    2027,
  ]);
  return Array.from(years).sort((a, b) => a - b);
}

function aggregateTransactions(rows: TransactionRow[]): AggregatedReportRow[] {
  const grouped = new Map<string, AggregatedReportRow>();

  for (const tx of rows) {
    const key = String(tx.item_id);
    const joined = Array.isArray(tx.items) ? tx.items[0] : tx.items;
    const existing = grouped.get(key) ?? {
      itemId: key,
      item_no: joined?.item_no ?? "-",
      description: joined?.description ?? "Unknown Item",
      category: joined?.category ?? "-",
      totalRestocked: 0,
      totalSold: 0,
    };

    const qty = Number(tx.quantity) || 0;
    if (tx.type === "IN") {
      existing.totalRestocked += qty;
    } else if (tx.type === "OUT") {
      existing.totalSold += qty;
    }

    grouped.set(key, existing);
  }

  return Array.from(grouped.values())
    .filter((row) => row.totalRestocked > 0 || row.totalSold > 0)
    .sort((a, b) => {
      const numA = Number(a.item_no);
      const numB = Number(b.item_no);
      if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
        return numA - numB;
      }
      return String(a.item_no).localeCompare(String(b.item_no), undefined, {
        numeric: true,
      });
    });
}

type Props = {
  onClose: () => void;
};

export default function MonthlyReportModal({ onClose }: Props) {
  const defaults = useMemo(() => getPreviousMonthDefaults(), []);
  const yearOptions = useMemo(() => getYearOptions(), []);

  const [month, setMonth] = useState<number>(defaults.month);
  const [year, setYear] = useState<number>(defaults.year);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Isolate print output to this report while the modal is open
  useEffect(() => {
    document.body.dataset.reportModalOpen = "true";
    return () => {
      delete document.body.dataset.reportModalOpen;
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;

    async function fetchMonthlyTransactions() {
      setLoading(true);
      setError(null);

      const startIso = new Date(year, month, 1, 0, 0, 0, 0).toISOString();
      const endIso = new Date(year, month + 1, 1, 0, 0, 0, 0).toISOString();

      const { data, error: fetchError } = await supabase
        .from("transactions")
        .select(
          "id, item_id, type, quantity, created_at, items(item_no, description, category)"
        )
        .gte("created_at", startIso)
        .lt("created_at", endIso);

      if (cancelled) return;

      setLoading(false);

      if (fetchError) {
        setError(fetchError.message);
        setTransactions([]);
        return;
      }

      setTransactions((data ?? []) as TransactionRow[]);
    }

    void fetchMonthlyTransactions();

    return () => {
      cancelled = true;
    };
  }, [month, year]);

  const reportRows = useMemo(
    () => aggregateTransactions(transactions),
    [transactions]
  );

  const totals = useMemo(
    () =>
      reportRows.reduce(
        (acc, row) => ({
          restocked: acc.restocked + row.totalRestocked,
          sold: acc.sold + row.totalSold,
        }),
        { restocked: 0, sold: 0 }
      ),
    [reportRows]
  );

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="monthly-report-title"
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4 print:static print:block print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-t-2xl bg-white p-5 text-slate-900 shadow-xl sm:rounded-2xl print:max-h-none print:max-w-none print:rounded-none print:p-0 print:shadow-none"
      >
        {/* Report Header (stays visible on print as the official report heading) */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 print:border-slate-300">
          <div>
            <h2
              id="monthly-report-title"
              className="text-lg font-bold text-slate-900 print:text-xl"
            >
              Dental Inventory &mdash; Monthly Report
            </h2>
            <p className="text-sm font-medium text-slate-600">
              Period: {MONTHS[month]} {year}
            </p>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || reportRows.length === 0}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Print Report
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
            >
              Close
            </button>
          </div>
        </div>

        {/* Month & Year Selectors (hidden on print) */}
        <div className="mt-4 flex flex-wrap items-end gap-3 print:hidden">
          <label className="block min-w-[10rem] flex-1 text-xs font-semibold uppercase tracking-wide text-slate-600 sm:flex-none">
            Month
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              {MONTHS.map((name, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label className="block min-w-[7rem] flex-1 text-xs font-semibold uppercase tracking-wide text-slate-600 sm:flex-none">
            Year
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Report Body */}
        <div className="mt-4 flex-1 overflow-y-auto print:overflow-visible">
          {loading ? (
            <p className="py-12 text-center text-sm text-slate-500 print:hidden">
              Loading report for {MONTHS[month]} {year}...
            </p>
          ) : error ? (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              Failed to load transactions: {error}
            </p>
          ) : reportRows.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              No sales or restocks recorded in {MONTHS[month]} {year}.
            </p>
          ) : (
            <table className="w-full border-collapse border border-gray-200 bg-white text-left text-sm print:text-xs">
              <thead>
                <tr>
                  <th className="border border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Item No
                  </th>
                  <th className="border border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Description
                  </th>
                  <th className="border border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Category
                  </th>
                  <th className="border border-gray-200 bg-gray-100 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Total Restocked (IN)
                  </th>
                  <th className="border border-gray-200 bg-gray-100 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Total Sold (OUT)
                  </th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map((row) => (
                  <tr
                    key={row.itemId}
                    className="even:bg-gray-50 print:break-inside-avoid"
                  >
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-1.5 font-medium tabular-nums">
                      {row.item_no}
                    </td>
                    <td className="border border-gray-200 px-3 py-1.5">
                      {row.description}
                    </td>
                    <td className="border border-gray-200 px-3 py-1.5">
                      {row.category}
                    </td>
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-1.5 text-right font-medium tabular-nums text-emerald-700 print:text-black">
                      {row.totalRestocked}
                    </td>
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-1.5 text-right font-medium tabular-nums text-blue-700 print:text-black">
                      {row.totalSold}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-100 font-semibold print:break-inside-avoid">
                  <td
                    colSpan={3}
                    className="border border-gray-200 px-3 py-2 text-right text-xs uppercase tracking-wide text-gray-700"
                  >
                    Monthly Totals ({reportRows.length}{" "}
                    {reportRows.length === 1 ? "item" : "items"})
                  </td>
                  <td className="whitespace-nowrap border border-gray-200 px-3 py-2 text-right tabular-nums text-emerald-800 print:text-black">
                    {totals.restocked}
                  </td>
                  <td className="whitespace-nowrap border border-gray-200 px-3 py-2 text-right tabular-nums text-blue-800 print:text-black">
                    {totals.sold}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") {
    return modalContent;
  }

  return createPortal(modalContent, document.body);
}

export function MonthlyReportButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100 active:scale-[0.98] print:hidden"
      >
        Monthly Reports
      </button>
      {open && <MonthlyReportModal onClose={() => setOpen(false)} />}
    </>
  );
}
