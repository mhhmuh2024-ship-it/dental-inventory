"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  formatLedgerDate,
  formatTransactionDentist,
  supabase,
  type JoinedDentistInfo,
} from "@/lib/supabase";

const PAGE_SIZE = 50;

type JoinedItemInfo = {
  item_no: number | string | null;
  description: string | null;
  category?: string | null;
  size?: string | null;
  length?: string | number | null;
};

type TransactionHistoryRow = {
  id: string | number;
  item_id: string | number;
  dentist_id?: string | number | null;
  type: string;
  quantity: number;
  created_at: string;
  items: JoinedItemInfo | JoinedItemInfo[] | null;
  dentists: JoinedDentistInfo | JoinedDentistInfo[] | null;
};

function cleanSpec(val: string | number | null | undefined): string | null {
  if (val == null) return null;
  const trimmed = String(val).trim();
  if (!trimmed || trimmed === "-" || trimmed === "--" || trimmed === "\u2014") {
    return null;
  }
  return trimmed;
}

type Props = {
  onClose: () => void;
  onTransactionDeleted?: () => void | Promise<void>;
};

export default function TransactionHistoryModal({
  onClose,
  onTransactionDeleted,
}: Props) {
  const [rows, setRows] = useState<TransactionHistoryRow[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadTransactions() {
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      const { data, count, error: fetchError } = await supabase
        .from("transactions")
        .select(
          "*, items(item_no, description, category, size, length), dentists(name, clinic_name)",
          { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to);

      if (cancelled) return;

      setLoading(false);

      if (fetchError) {
        setError(fetchError.message);
        setRows([]);
        return;
      }

      setRows((data ?? []) as TransactionHistoryRow[]);
      setTotalCount(count ?? 0);
    }

    void loadTransactions();

    return () => {
      cancelled = true;
    };
  }, [page, refreshTick]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !deletingId) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, deletingId]);

  async function handleDelete(tx: TransactionHistoryRow) {
    const confirmed = window.confirm(
      "Are you sure? Deleting this will automatically reverse the stock count."
    );
    if (!confirmed) return;

    const key = String(tx.id);
    setDeletingId(key);
    setError(null);

    const { error: deleteError } = await supabase
      .from("transactions")
      .delete()
      .eq("id", tx.id);

    setDeletingId(null);

    if (deleteError) {
      if (deleteError.message.includes("items_current_stock_check")) {
        setError(
          "Cannot delete this restock because its units have already been sold (stock cannot go below 0)."
        );
      } else {
        setError(`Failed to delete transaction: ${deleteError.message}`);
      }
      return;
    }

    // Update local transaction list immediately
    const remainingOnPage = rows.filter((r) => String(r.id) !== key);
    const nextTotal = Math.max(0, totalCount - 1);
    setRows(remainingOnPage);
    setTotalCount(nextTotal);

    // Pull the newly calculated stock numbers in InventoryList immediately
    await onTransactionDeleted?.();

    const nextPage =
      remainingOnPage.length === 0 && page > 0 ? page - 1 : page;
    setLoading(true);
    if (nextPage !== page) {
      setPage(nextPage);
    } else {
      setRefreshTick((t) => t + 1);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="transaction-history-title"
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4 print:hidden"
      onClick={() => {
        if (!deletingId) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-t-2xl bg-white p-5 text-slate-900 shadow-xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2
              id="transaction-history-title"
              className="text-lg font-bold text-slate-900"
            >
              Transaction History
            </h2>
            <p className="text-xs text-slate-500">
              {loading
                ? "Loading transactions..."
                : `${totalCount} total ${
                    totalCount === 1 ? "entry" : "entries"
                  } (newest first)`}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(deletingId)}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Close
          </button>
        </div>

        {error && (
          <div className="mt-3 flex items-center justify-between rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="ml-3 text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Scrollable Table Container */}
        <div className="mt-4 max-h-[62vh] flex-1 overflow-y-auto rounded-lg border border-gray-200">
          {loading && rows.length === 0 ? (
            <p className="py-14 text-center text-sm text-slate-500">
              Loading transaction history...
            </p>
          ) : rows.length === 0 ? (
            <p className="py-14 text-center text-sm text-slate-500">
              No transactions recorded yet.
            </p>
          ) : (
            <table className="w-full border-collapse bg-white text-left text-sm">
              <thead>
                <tr>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Date
                  </th>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Item
                  </th>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Type
                  </th>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Client/Dentist
                  </th>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Quantity
                  </th>
                  <th className="sticky top-0 z-[5] w-24 border-b border-gray-200 bg-gray-100 px-3 py-2 text-center text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {rows.map((tx) => {
                  const joined = Array.isArray(tx.items)
                    ? tx.items[0]
                    : tx.items;
                  const isSale = tx.type === "OUT";
                  const isDeleting = deletingId === String(tx.id);
                  const size = cleanSpec(joined?.size);
                  const length = cleanSpec(joined?.length);
                  const specParts = [
                    size ? `Size: ${size}` : null,
                    length ? `Length: ${length}` : null,
                  ]
                    .filter(Boolean)
                    .join(", ");

                  return (
                    <tr key={String(tx.id)} className="even:bg-gray-50">
                      <td className="whitespace-nowrap px-3 py-2 text-slate-700 tabular-nums">
                        {formatLedgerDate(tx.created_at)}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-medium text-slate-900">
                          {joined?.description ?? "Unknown Item"}
                        </span>{" "}
                        {joined?.item_no != null && (
                          <span className="text-xs font-semibold text-slate-500">
                            (#{joined.item_no})
                          </span>
                        )}
                        {specParts && (
                          <span className="block text-xs text-slate-500">
                            {specParts}
                          </span>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2 font-semibold ${
                          isSale ? "text-red-600" : "text-emerald-600"
                        }`}
                      >
                        {isSale ? "Sale" : "Restock"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {formatTransactionDentist(tx.type, tx.dentists)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums">
                        {tx.quantity}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-center">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDelete(tx)}
                          className="rounded px-2.5 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        >
                          {isDeleting ? "..." : "Delete"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer (shown when total entries exceed 1 page) */}
        {totalCount > PAGE_SIZE && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page === 0 || loading}
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setPage((p) => Math.max(0, p - 1));
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages || loading}
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setPage((p) => p + 1);
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === "undefined") {
    return modalContent;
  }

  return createPortal(modalContent, document.body);
}
