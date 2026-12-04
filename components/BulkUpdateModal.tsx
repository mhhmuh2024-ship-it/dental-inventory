"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import DentistCombobox from "@/components/DentistCombobox";
import { supabase, type Item } from "@/lib/supabase";

type TransactionType = "sale" | "restock";

type Props = {
  items: Item[];
  categories: string[];
  onClose: () => void;
  onUpdate: () => void | Promise<void>;
};

function getTodayLocalDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function displaySpec(val: string | number | null | undefined): string {
  if (val == null) return "-";
  const trimmed = String(val).trim();
  return trimmed || "-";
}

export default function BulkUpdateModal({
  items,
  categories,
  onClose,
  onUpdate,
}: Props) {
  const [transactionDate, setTransactionDate] = useState<string>(
    getTodayLocalDate
  );
  const [type, setType] = useState<TransactionType>("sale");
  const [dentistId, setDentistId] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  const categoryItems = useMemo(() => {
    if (!selectedCategory) return [];
    return items.filter(
      (item) => (item.category?.trim() ?? "") === selectedCategory
    );
  }, [items, selectedCategory]);

  const summary = useMemo(() => {
    let activeRows = 0;
    let totalUnits = 0;
    for (const item of categoryItems) {
      const raw = (quantities[String(item.id)] ?? "").trim();
      const qty = Number(raw);
      if (raw !== "" && Number.isFinite(qty) && qty > 0) {
        activeRows += 1;
        totalUnits += qty;
      }
    }
    return { activeRows, totalUnits };
  }, [categoryItems, quantities]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedCategory) {
      setError("Please select a category first.");
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
      setError("Please select a valid transaction date.");
      return;
    }

    const entriesToSubmit: Array<{ item: Item; quantity: number }> = [];

    for (const item of categoryItems) {
      const raw = (quantities[String(item.id)] ?? "").trim();
      if (raw === "" || raw === "0") continue;

      const qty = Number(raw);
      if (!Number.isInteger(qty) || qty < 0) {
        setError(
          `Invalid quantity for "${item.description}" (#${item.item_no}). Please enter a whole number.`
        );
        return;
      }

      if (qty > 0) {
        entriesToSubmit.push({ item, quantity: qty });
      }
    }

    if (entriesToSubmit.length === 0) {
      setError("Please enter a quantity greater than 0 for at least one item.");
      return;
    }

    const dbType = type === "restock" ? "IN" : "OUT";

    if (dbType === "OUT" && !dentistId) {
      setError("Please select a Dentist/Clinic for this sale.");
      return;
    }

    if (dbType === "OUT") {
      for (const { item, quantity } of entriesToSubmit) {
        if (quantity > item.current_stock) {
          setError(
            `Cannot sell ${quantity} of "${item.description}" (#${item.item_no}). You only have ${item.current_stock} in stock.`
          );
          return;
        }
      }
    }

    const [yyyy, mm, dd] = transactionDate.split("-").map(Number);
    const createdAtIso = new Date(yyyy, mm - 1, dd, 12, 0, 0).toISOString();

    const transactionsArray = entriesToSubmit.map(({ item, quantity }) => ({
      item_id: item.id,
      type: dbType,
      quantity,
      created_at: createdAtIso,
      ...(dbType === "OUT" ? { dentist_id: dentistId } : {}),
    }));

    setSubmitting(true);
    setError(null);

    const { error: insertError } = await supabase
      .from("transactions")
      .insert(transactionsArray);

    setSubmitting(false);

    if (insertError) {
      if (insertError.message.includes("items_current_stock_check")) {
        setError(
          "Bulk sale rejected because one or more items do not have enough stock."
        );
      } else {
        setError(`Bulk update failed: ${insertError.message}`);
      }
      return;
    }

    setQuantities({});
    setSelectedCategory("");
    setDentistId("");
    await onUpdate();
    onClose();
  }

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-update-title"
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4 print:hidden"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-t-2xl bg-white p-5 text-slate-900 shadow-xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2
              id="bulk-update-title"
              className="text-lg font-bold text-slate-900"
            >
              Bulk Category Stock Update
            </h2>
            <p className="text-xs text-slate-500">
              Log sales or restocks across multiple items in one batch
            </p>
          </div>
          {summary.activeRows > 0 && (
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              {summary.activeRows} {summary.activeRows === 1 ? "item" : "items"}{" "}
              &middot; {summary.totalUnits} units
            </span>
          )}
        </div>

        {/* Global Inputs */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block text-sm font-medium text-slate-700">
            Date
            <input
              type="date"
              value={transactionDate}
              onChange={(e) => {
                setTransactionDate(e.target.value);
                setError(null);
              }}
              required
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">
              Transaction Type
            </legend>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {(["sale", "restock"] as const).map((option) => {
                const active = type === option;
                return (
                  <label
                    key={option}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-center text-sm font-medium capitalize transition ${
                      active
                        ? option === "sale"
                          ? "border-red-600 bg-red-50 text-red-700"
                          : "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-300 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="bulk-type"
                      value={option}
                      checked={active}
                      onChange={() => {
                        setType(option);
                        if (option === "restock") {
                          setDentistId("");
                        }
                        setError(null);
                      }}
                      className="sr-only"
                    />
                    {option}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <label className="block text-sm font-medium text-slate-700">
            Category
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setQuantities({});
                setError(null);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Select a category...</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
        </div>

        {type === "sale" && (
          <div className="mt-3">
            <DentistCombobox
              value={dentistId}
              onChange={(id) => {
                setDentistId(id);
                setError(null);
              }}
              required
            />
          </div>
        )}

        {/* Dynamic Category Items Grid */}
        <div className="mt-4 max-h-[50vh] flex-1 overflow-y-auto rounded-lg border border-gray-200">
          {!selectedCategory ? (
            <p className="py-14 text-center text-sm text-slate-500">
              Select a category above to load its items.
            </p>
          ) : categoryItems.length === 0 ? (
            <p className="py-14 text-center text-sm text-slate-500">
              No items found in &ldquo;{selectedCategory}&rdquo;.
            </p>
          ) : (
            <table className="w-full border-collapse bg-white text-left text-sm">
              <thead>
                <tr>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Item No
                  </th>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Description
                  </th>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Size
                  </th>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Length
                  </th>
                  <th className="sticky top-0 z-[5] border-b border-gray-200 bg-gray-100 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Stock
                  </th>
                  <th className="sticky top-0 z-[5] w-28 border-b border-gray-200 bg-gray-100 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                    Quantity
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {categoryItems.map((item) => {
                  const rowKey = String(item.id);
                  const val = quantities[rowKey] ?? "";
                  const parsed = Number(val);
                  const hasQty = val.trim() !== "" && parsed > 0;
                  const exceedsStock =
                    type === "sale" && hasQty && parsed > item.current_stock;
                  const lowStock = item.current_stock < 5;

                  return (
                    <tr
                      key={rowKey}
                      className={
                        exceedsStock
                          ? "bg-red-50/70"
                          : hasQty
                            ? "bg-blue-50/40"
                            : "even:bg-gray-50"
                      }
                    >
                      <td className="whitespace-nowrap px-3 py-2 font-medium tabular-nums">
                        {item.item_no}
                      </td>
                      <td className="px-3 py-2 text-slate-900">
                        {item.description}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-600">
                        {displaySpec(item.size)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-600">
                        {displaySpec(item.length)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${
                          lowStock ? "font-bold text-red-600" : "text-slate-900"
                        }`}
                      >
                        {item.current_stock}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          placeholder="0"
                          aria-label={`Quantity for ${item.description} (#${item.item_no})`}
                          value={val}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setQuantities((prev) => ({
                              ...prev,
                              [rowKey]: nextVal,
                            }));
                            setError(null);
                          }}
                          className={`w-24 rounded border bg-white px-2 py-1 text-right text-sm tabular-nums focus:outline-none focus:ring-2 ${
                            exceedsStock
                              ? "border-red-500 text-red-700 focus:border-red-600 focus:ring-red-100"
                              : "border-slate-300 text-slate-900 focus:border-blue-500 focus:ring-blue-100"
                          }`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {error && (
          <p className="mt-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        {/* Footer Actions */}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedCategory || summary.activeRows === 0}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit Bulk Update"}
          </button>
        </div>
      </form>
    </div>
  );

  if (typeof document === "undefined") {
    return modalContent;
  }

  return createPortal(modalContent, document.body);
}
