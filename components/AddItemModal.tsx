"use client";

import { useEffect, useState } from "react";
import { supabase, type Item } from "@/lib/supabase";

type Props = {
  existingCategories: string[];
  onClose: () => void;
  onSuccess: (newItem: Item) => void;
};

export default function AddItemModal({
  existingCategories,
  onClose,
  onSuccess,
}: Props) {
  const [itemNo, setItemNo] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [size, setSize] = useState("");
  const [length, setLength] = useState("");
  const [submitting, setSubmitting] = useState(false);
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

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const parsedItemNo = Number(itemNo);
    if (itemNo.trim() === "" || !Number.isInteger(parsedItemNo)) {
      setError("Item No. must be a valid whole number.");
      return;
    }
    if (!description.trim()) {
      setError("Description is required.");
      return;
    }
    if (!category.trim()) {
      setError("Category is required.");
      return;
    }

    setSubmitting(true);
    setError(null);

    const payload = {
      item_no: parsedItemNo,
      description: description.trim(),
      category: category.trim(),
      size: size.trim() || null,
      length: length.trim() || null,
      current_stock: 0,
    };

    const { data, error: insertError } = await supabase
      .from("items")
      .insert(payload)
      .select("id,item_no,category,description,length,size,current_stock")
      .single();

    setSubmitting(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    onSuccess(
      (data as Item | null) ?? {
        id: `temp-${parsedItemNo}-${Date.now()}`,
        ...payload,
      }
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-item-title"
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="add-item-title" className="text-lg font-semibold text-slate-900">
            Add New Item
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            Item No. <span className="text-red-600">*</span>
            <input
              type="number"
              inputMode="numeric"
              step={1}
              placeholder="e.g. 101"
              value={itemNo}
              onChange={(e) => setItemNo(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            Category <span className="text-red-600">*</span>
            <input
              type="text"
              list="inventory-categories"
              placeholder="e.g. Endo Files"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <datalist id="inventory-categories">
              {existingCategories.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </label>
        </div>

        <label className="block text-sm font-medium text-slate-700">
          Description <span className="text-red-600">*</span>
          <input
            type="text"
            placeholder="Enter item description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            Size <span className="text-xs font-normal text-slate-400">(optional)</span>
            <input
              type="text"
              placeholder="e.g. #25 / Medium"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            Length <span className="text-xs font-normal text-slate-400">(optional)</span>
            <input
              type="text"
              placeholder="e.g. 25mm"
              value={length}
              onChange={(e) => setLength(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>
        </div>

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
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? "Adding..." : "Add Item"}
          </button>
        </div>
      </form>
    </div>
  );
}
