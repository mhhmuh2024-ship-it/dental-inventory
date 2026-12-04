"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DentistCombobox from "@/components/DentistCombobox";
import { supabase, type Item } from "@/lib/supabase";

type TransactionType = "sale" | "restock";

type Props = {
  items: Item[];
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
};

function cleanSpecValue(
  val: string | number | null | undefined
): string | null {
  if (val == null) return null;
  const trimmed = String(val).trim();
  if (!trimmed || trimmed === "-" || trimmed === "--" || trimmed === "\u2014") {
    return null;
  }
  return trimmed;
}

function formatItemSpecs(item: Item): string {
  const parts: string[] = [];
  const size = cleanSpecValue(item.size);
  const length = cleanSpecValue(item.length);
  if (size) parts.push(`Size: ${size}`);
  if (length) parts.push(`Length: ${length}`);
  return parts.join(", ");
}

function formatItemLabel(item: Item): string {
  const base = `${item.description} (#${item.item_no})`;
  const specs = formatItemSpecs(item);
  return specs ? `${base} - ${specs}` : base;
}

function getTodayLocalDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function UpdateStockModal({ items, onClose, onSuccess }: Props) {
  const [itemId, setItemId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [transactionDate, setTransactionDate] = useState<string>(
    getTodayLocalDate
  );
  const [type, setType] = useState<TransactionType>("sale");
  const [dentistId, setDentistId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const comboboxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedItem = useMemo(
    () =>
      itemId ? items.find((i) => String(i.id) === itemId) ?? null : null,
    [items, itemId]
  );

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q || (selectedItem && searchText === formatItemLabel(selectedItem))) {
      return items;
    }
    return items.filter((item) => {
      const size = cleanSpecValue(item.size) ?? "";
      const length = cleanSpecValue(item.length) ?? "";
      return (
        (item.description ?? "").toLowerCase().includes(q) ||
        String(item.item_no ?? "").toLowerCase().includes(q) ||
        size.toLowerCase().includes(q) ||
        length.toLowerCase().includes(q)
      );
    });
  }, [items, searchText, selectedItem]);

  // Close dropdown when clicking outside the combobox container
  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (
        comboboxRef.current &&
        !comboboxRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  // Close dropdown first on Escape, otherwise close modal
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        if (dropdownOpen) {
          e.stopPropagation();
          setDropdownOpen(false);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dropdownOpen, onClose, submitting]);

  function handleSelectItem(item: Item) {
    setItemId(String(item.id));
    setSearchText(formatItemLabel(item));
    setDropdownOpen(false);
    setError(null);
  }

  function handleClearSelection() {
    setItemId("");
    setSearchText("");
    setDropdownOpen(true);
    setError(null);
    inputRef.current?.focus();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!itemId || !selectedItem) {
      setError("Please select a valid item from the dropdown list.");
      setDropdownOpen(true);
      return;
    }

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      setError("Quantity must be a whole number greater than 0.");
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
      setError("Please select a valid transaction date.");
      return;
    }

    const [yyyy, mm, dd] = transactionDate.split("-").map(Number);
    const createdAtIso = new Date(yyyy, mm - 1, dd, 12, 0, 0).toISOString();

    const dbType = type === "restock" ? "IN" : "OUT";

    if (dbType === "OUT" && !dentistId) {
      setError("Please select a Dentist/Clinic for this sale.");
      return;
    }

    if (dbType === "OUT" && qty > selectedItem.current_stock) {
      setError(
        `Cannot sell ${qty}. You only have ${selectedItem.current_stock} in stock.`
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    const { error: insertError } = await supabase.from("transactions").insert({
      item_id: selectedItem.id,
      type: dbType,
      quantity: qty,
      created_at: createdAtIso,
      ...(dbType === "OUT" ? { dentist_id: dentistId } : {}),
    });

    setSubmitting(false);

    if (insertError) {
      if (insertError.message.includes("items_current_stock_check")) {
        setError(`Cannot sell ${qty}. Not enough stock available.`);
      } else {
        setError(insertError.message);
      }
      return;
    }

    await onSuccess();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-stock-title"
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2
            id="update-stock-title"
            className="text-lg font-semibold text-slate-900"
          >
            Update Stock
          </h2>
        </div>

        {/* Searchable Item Combobox */}
        <div>
          <label
            htmlFor="stock-item-combobox"
            className="block text-sm font-medium text-slate-700"
          >
            Item
          </label>
          <div ref={comboboxRef} className="relative mt-1">
            <input
              ref={inputRef}
              id="stock-item-combobox"
              type="text"
              role="combobox"
              aria-expanded={dropdownOpen}
              aria-controls="stock-item-listbox"
              aria-autocomplete="list"
              autoComplete="off"
              placeholder="Search description, item no, size, or length..."
              value={searchText}
              onFocus={() => setDropdownOpen(true)}
              onClick={() => setDropdownOpen(true)}
              onChange={(e) => {
                const next = e.target.value;
                setSearchText(next);
                setItemId("");
                setDropdownOpen(true);
                setError(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-3 pr-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            {searchText && (
              <button
                type="button"
                aria-label="Clear item search"
                onClick={handleClearSelection}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                &times;
              </button>
            )}

            {dropdownOpen && (
              <ul
                id="stock-item-listbox"
                role="listbox"
                className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded border border-slate-200 bg-white shadow-md"
              >
                {filteredItems.length === 0 ? (
                  <li className="px-3 py-2.5 text-sm text-slate-500">
                    No matching items found.
                  </li>
                ) : (
                  filteredItems.map((item) => {
                    const isSelected = String(item.id) === itemId;
                    const lowStock = item.current_stock < 5;
                    const specs = formatItemSpecs(item);
                    return (
                      <li
                        key={String(item.id)}
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectItem(item)}
                        className={`flex cursor-pointer items-start justify-between gap-2 border-b border-slate-100 px-3 py-2 text-sm last:border-b-0 ${
                          isSelected
                            ? "bg-blue-50 font-medium text-blue-800"
                            : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span className="min-w-0 leading-snug">
                          {item.description}{" "}
                          <span className="font-semibold text-slate-600">
                            (#{item.item_no})
                          </span>
                          {specs && (
                            <span className="text-slate-600">
                              {" "}
                              - {specs}
                            </span>
                          )}
                        </span>
                        <span
                          className={`shrink-0 pt-0.5 text-xs tabular-nums ${
                            lowStock
                              ? "font-semibold text-red-600"
                              : "text-slate-500"
                          }`}
                        >
                          Stock: {item.current_stock}
                        </span>
                      </li>
                    );
                  })
                )}
              </ul>
            )}
          </div>

          {selectedItem ? (
            <span className="mt-1 block text-xs text-slate-500">
              Selected:{" "}
              <strong className="text-slate-700">
                #{selectedItem.item_no}
              </strong>{" "}
              &middot; Current stock:{" "}
              <strong className="text-slate-700">
                {selectedItem.current_stock}
              </strong>
            </span>
          ) : searchText.trim() !== "" ? (
            <span className="mt-1 block text-xs text-amber-600">
              Click an item in the dropdown list to select it.
            </span>
          ) : null}
        </div>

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
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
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
                  className={`cursor-pointer rounded-lg border px-3 py-2.5 text-center text-sm font-medium capitalize transition ${
                    active
                      ? option === "sale"
                        ? "border-red-600 bg-red-50 text-red-700"
                        : "border-emerald-600 bg-emerald-50 text-emerald-700"
                      : "border-slate-300 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="type"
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

        {type === "sale" && (
          <DentistCombobox
            value={dentistId}
            onChange={(id) => {
              setDentistId(id);
              setError(null);
            }}
            required
          />
        )}

        <label className="block text-sm font-medium text-slate-700">
          Quantity
          <input
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            placeholder="Enter quantity"
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              setError(null);
            }}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </label>

        {error && (
          <p className="rounded-lg bg-red-50 p-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedItem}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>
      </form>
    </div>
  );
}
