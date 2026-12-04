"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import AddItemModal from "@/components/AddItemModal";
import BulkUpdateModal from "@/components/BulkUpdateModal";
import DentistManagerModal from "@/components/DentistManagerModal";
import MonthlyReportModal from "@/components/MonthlyReportModal";
import TransactionHistoryModal from "@/components/TransactionHistoryModal";
import UpdateStockModal from "@/components/UpdateStockModal";
import { supabase, type Item } from "@/lib/supabase";

const LOW_STOCK = 5;

type EditableItemFields = Pick<
  Item,
  "item_no" | "category" | "description" | "size" | "length"
>;

type EditDraft = {
  item_no: string;
  category: string;
  description: string;
  size: string;
  length: string;
};

type StockFilter = "all" | "in_stock" | "out_of_stock";

function sortItemsByNumber(list: Item[]): Item[] {
  return [...list].sort((a, b) => {
    const numA = Number(a.item_no);
    const numB = Number(b.item_no);
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
      return numA - numB;
    }
    return String(a.item_no ?? "").localeCompare(
      String(b.item_no ?? ""),
      undefined,
      { numeric: true }
    );
  });
}

const COMPACT_INPUT_CLASS =
  "w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200";

export default function InventoryList({ items }: { items: Item[] }) {
  const [itemsList, setItemsList] = useState<Item[]>(items);

  const [descriptionQuery, setDescriptionQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [itemNoQuery, setItemNoQuery] = useState("");

  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [dentistModalOpen, setDentistModalOpen] = useState(false);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft>({
    item_no: "",
    category: "",
    description: "",
    size: "",
    length: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const filterBarRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [, startTransition] = useTransition();

  // Fetch the latest items directly from Supabase to synchronize client state seamlessly
  const fetchItems = useCallback(async () => {
    const { data, error } = await supabase
      .from("items")
      .select("id,item_no,category,description,length,size,current_stock")
      .order("item_no", { ascending: true });

    if (!error && data) {
      setItemsList(data as Item[]);
    }
    startTransition(() => {
      router.refresh();
    });
  }, [router]);

  // Strictly sort items numerically by item_no in ascending order
  const sortedItems = useMemo(
    () => sortItemsByNumber(itemsList),
    [itemsList]
  );

  const lowCount = useMemo(
    () => sortedItems.filter((i) => i.current_stock < LOW_STOCK).length,
    [sortedItems]
  );

  // Unique non-empty categories sorted alphabetically
  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const item of sortedItems) {
      const cat = item.category?.trim();
      if (cat) unique.add(cat);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [sortedItems]);

  const filtered = useMemo(() => {
    const descQ = descriptionQuery.trim().toLowerCase();
    const itemNoQ = itemNoQuery.trim().replace(/^0+(?=\d)/, "");

    return sortedItems.filter((item) => {
      if (descQ && !(item.description ?? "").toLowerCase().includes(descQ)) {
        return false;
      }
      if (
        selectedCategory &&
        (item.category?.trim() ?? "") !== selectedCategory
      ) {
        return false;
      }
      if (stockFilter === "in_stock" && item.current_stock <= 0) {
        return false;
      }
      if (stockFilter === "out_of_stock" && item.current_stock > 0) {
        return false;
      }
      if (itemNoQ && !String(item.item_no ?? "").startsWith(itemNoQ)) {
        return false;
      }
      return true;
    });
  }, [
    sortedItems,
    descriptionQuery,
    selectedCategory,
    stockFilter,
    itemNoQuery,
  ]);

  // Keep sticky table header aligned right below the sticky filter bar across breakpoints
  useEffect(() => {
    const bar = filterBarRef.current;
    const wrapper = wrapperRef.current;
    if (!bar || !wrapper) return;

    const updateOffset = () => {
      wrapper.style.setProperty("--filter-bar-h", `${bar.offsetHeight}px`);
    };
    updateOffset();

    const observer = new ResizeObserver(updateOffset);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  function startEditing(item: Item) {
    setEditingItemId(String(item.id));
    setEditDraft({
      item_no: String(item.item_no ?? ""),
      category: item.category ?? "",
      description: item.description ?? "",
      size: item.size ?? "",
      length: item.length != null ? String(item.length) : "",
    });
    setActionError(null);
  }

  function cancelEditing() {
    if (savingEdit) return;
    setEditingItemId(null);
    setActionError(null);
  }

  async function handleSaveEdit(item: Item) {
    const parsedItemNo = Number(editDraft.item_no);
    if (editDraft.item_no.trim() === "" || !Number.isInteger(parsedItemNo)) {
      setActionError("Item No. must be a valid whole number.");
      return;
    }

    const trimmedDescription = editDraft.description.trim();
    if (!trimmedDescription) {
      setActionError("Description cannot be empty.");
      return;
    }

    const changes: EditableItemFields = {
      item_no: parsedItemNo,
      category: editDraft.category.trim() || null,
      description: trimmedDescription,
      size: editDraft.size.trim() || null,
      length: editDraft.length.trim() || null,
    };

    setSavingEdit(true);
    setActionError(null);

    const { error } = await supabase
      .from("items")
      .update(changes)
      .eq("id", item.id);

    setSavingEdit(false);

    if (error) {
      setActionError(`Failed to update item: ${error.message}`);
      return;
    }

    setEditingItemId(null);
    setItemsList((prev) =>
      prev.map((row) =>
        String(row.id) === String(item.id) ? { ...row, ...changes } : row
      )
    );
    void fetchItems();
  }

  function handleEditKeyDown(
    e: React.KeyboardEvent<HTMLInputElement>,
    item: Item
  ) {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleSaveEdit(item);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEditing();
    }
  }

  async function handleDelete(item: Item) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this item and its history?"
    );
    if (!confirmed) return;

    const key = String(item.id);
    setDeletingId(key);
    setActionError(null);

    const { error } = await supabase.from("items").delete().eq("id", item.id);

    setDeletingId(null);

    if (error) {
      setActionError(
        `Failed to delete item #${item.item_no}: ${error.message}`
      );
      return;
    }

    if (editingItemId === key) {
      setEditingItemId(null);
    }

    setItemsList((prev) => prev.filter((row) => String(row.id) !== key));
    void fetchItems();
  }

  async function handleStockUpdated() {
    setStockModalOpen(false);
    await fetchItems();
  }

  function handleItemAdded(newItem: Item) {
    setAddModalOpen(false);
    setItemsList((prev) => {
      const exists = prev.some((i) => String(i.id) === String(newItem.id));
      return exists ? prev : [...prev, newItem];
    });
    void fetchItems();
  }

  const hasActiveFilters =
    descriptionQuery.trim() !== "" ||
    selectedCategory !== "" ||
    stockFilter !== "all" ||
    itemNoQuery.trim() !== "";

  return (
    <div
      ref={wrapperRef}
      data-main-inventory
      className="min-h-screen bg-slate-50 text-slate-900 print:min-h-0 print:w-full print:bg-white"
    >
      {/* Main Dashboard Header */}
      <header className="border-b border-slate-200 bg-white print:border-slate-300">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-4 lg:px-8 print:max-w-none print:px-0 print:py-2">
          <div>
            <h1 className="text-xl font-bold">Dental Inventory</h1>
            <p className="text-sm text-slate-500">
              {sortedItems.length} items &middot;{" "}
              <span className={lowCount ? "font-semibold text-red-600" : ""}>
                {lowCount} low stock
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setDentistModalOpen(true)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100 active:scale-[0.98]"
            >
              Dentists
            </button>
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100 active:scale-[0.98]"
            >
              Transaction History
            </button>
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100 active:scale-[0.98]"
            >
              Monthly Reports
            </button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 lg:px-8 print:max-w-none print:px-0">
        {/* Sticky filter row & action buttons (hidden when printing) */}
        <div
          ref={filterBarRef}
          className="sticky top-0 z-10 -mx-4 border-b border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8 print:hidden"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="sm:col-span-2 lg:col-span-3">
              <input
                type="search"
                aria-label="Search description"
                value={descriptionQuery}
                onChange={(e) => setDescriptionQuery(e.target.value)}
                placeholder="Search description..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Filter by Category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="Filter by Stock Availability"
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as StockFilter)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              >
                <option value="all">All Stock</option>
                <option value="in_stock">In Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                aria-label="Jump to Item No."
                value={itemNoQuery}
                onChange={(e) => setItemNoQuery(e.target.value)}
                placeholder="Jump to Item No."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3 lg:flex-nowrap">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setDescriptionQuery("");
                    setSelectedCategory("");
                    setStockFilter("all");
                    setItemNoQuery("");
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-600 shadow-sm transition hover:bg-slate-100"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-100 active:scale-[0.98]"
              >
                Print Inventory
              </button>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-900 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98]"
              >
                <span className="text-base leading-none">+</span> Add Item
              </button>
            </div>
          </div>
        </div>

        {actionError && (
          <div className="mt-3 flex items-center justify-between rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700 print:hidden">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="ml-3 text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <datalist id="inline-inventory-categories">
          {categories.map((cat) => (
            <option key={cat} value={cat} />
          ))}
        </datalist>

        {filtered.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-500">
            {sortedItems.length === 0
              ? "No items yet. Click '+ Add Item' to add your first product."
              : "No items match your filters."}
          </p>
        ) : (
          <table className="mb-28 mt-3 w-full border-collapse border border-gray-200 bg-white text-left text-sm print:my-2 print:w-full print:text-xs">
            <thead>
              <tr>
                {[
                  "Item No",
                  "Category",
                  "Description",
                  "Size",
                  "Length",
                  "Stock",
                  "Actions",
                ].map((h) => (
                  <th
                    key={h}
                    style={{ top: "var(--filter-bar-h, 65px)" }}
                    className={`sticky z-[5] border border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600 print:static print:bg-gray-100 ${
                      h === "Stock" ? "text-right" : ""
                    } ${h === "Actions" ? "w-32 text-center print:hidden" : ""}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const rowKey = String(item.id);
                const low = item.current_stock < LOW_STOCK;
                const isEditing = editingItemId === rowKey;
                const isDeleting = deletingId === rowKey;

                return (
                  <tr
                    key={rowKey}
                    className={
                      isEditing
                        ? "bg-blue-50/40 print:break-inside-avoid"
                        : "even:bg-gray-50 print:break-inside-avoid"
                    }
                  >
                    <td className="whitespace-nowrap border border-gray-200 px-3 py-1.5 font-medium tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          inputMode="numeric"
                          step={1}
                          aria-label="Item No"
                          value={editDraft.item_no}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              item_no: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, item)}
                          className={`${COMPACT_INPUT_CLASS} min-w-[4.5rem]`}
                        />
                      ) : (
                        item.item_no
                      )}
                    </td>

                    <td className="border border-gray-200 px-3 py-1.5">
                      {isEditing ? (
                        <input
                          type="text"
                          list="inline-inventory-categories"
                          aria-label="Category"
                          value={editDraft.category}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              category: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, item)}
                          className={COMPACT_INPUT_CLASS}
                        />
                      ) : (
                        (item.category ?? "-")
                      )}
                    </td>

                    <td className="border border-gray-200 px-3 py-1.5">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label="Description"
                          value={editDraft.description}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              description: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, item)}
                          className={COMPACT_INPUT_CLASS}
                        />
                      ) : (
                        item.description
                      )}
                    </td>

                    <td className="whitespace-nowrap border border-gray-200 px-3 py-1.5">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label="Size"
                          value={editDraft.size}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              size: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, item)}
                          className={`${COMPACT_INPUT_CLASS} min-w-[4.5rem]`}
                        />
                      ) : (
                        (item.size ?? "-")
                      )}
                    </td>

                    <td className="whitespace-nowrap border border-gray-200 px-3 py-1.5">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label="Length"
                          value={editDraft.length}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              length: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => handleEditKeyDown(e, item)}
                          className={`${COMPACT_INPUT_CLASS} min-w-[4.5rem]`}
                        />
                      ) : (
                        (item.length ?? "-")
                      )}
                    </td>

                    {/* Read-only stock cell (always controlled by transactions ledger) */}
                    <td
                      className={`border border-gray-200 px-3 py-1.5 text-right tabular-nums ${
                        low ? "font-bold text-red-600" : "text-black"
                      }`}
                    >
                      {item.current_stock}
                    </td>

                    <td className="whitespace-nowrap border border-gray-200 px-2 py-1 text-center print:hidden">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void handleSaveEdit(item)}
                            className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                          >
                            {savingEdit ? "..." : "Save"}
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={cancelEditing}
                            className="rounded bg-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-300 disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => startEditing(item)}
                            className="rounded px-2 py-0.5 text-xs font-medium text-blue-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleDelete(item)}
                            className="rounded px-2 py-0.5 text-xs font-medium text-red-600 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                          >
                            {isDeleting ? "..." : "Delete"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </main>

      {/* Floating action buttons (hidden when printing) */}
      <div className="pointer-events-none fixed right-4 bottom-6 left-4 z-20 flex flex-wrap items-center justify-end gap-2.5 sm:right-8 sm:bottom-8 sm:left-auto print:hidden">
        <button
          type="button"
          onClick={() => setBulkModalOpen(true)}
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-800 shadow-lg transition hover:bg-slate-50 active:scale-95 sm:py-4 sm:text-base"
        >
          Bulk Category Update
        </button>
        <button
          type="button"
          onClick={() => setStockModalOpen(true)}
          className="pointer-events-auto flex items-center gap-2 rounded-full bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500 active:scale-95 sm:py-4 sm:text-base"
        >
          <span className="text-xl leading-none">+</span> Update Stock
        </button>
      </div>

      {stockModalOpen && (
        <div className="print:hidden">
          <UpdateStockModal
            items={sortedItems}
            onClose={() => setStockModalOpen(false)}
            onSuccess={handleStockUpdated}
          />
        </div>
      )}

      {bulkModalOpen && (
        <BulkUpdateModal
          items={sortedItems}
          categories={categories}
          onClose={() => setBulkModalOpen(false)}
          onUpdate={fetchItems}
        />
      )}

      {addModalOpen && (
        <div className="print:hidden">
          <AddItemModal
            existingCategories={categories}
            onClose={() => setAddModalOpen(false)}
            onSuccess={handleItemAdded}
          />
        </div>
      )}

      {historyModalOpen && (
        <TransactionHistoryModal
          onClose={() => setHistoryModalOpen(false)}
          onTransactionDeleted={fetchItems}
        />
      )}

      {reportModalOpen && (
        <MonthlyReportModal onClose={() => setReportModalOpen(false)} />
      )}

      {dentistModalOpen && (
        <DentistManagerModal onClose={() => setDentistModalOpen(false)} />
      )}
    </div>
  );
}
