"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [size, setSize] = useState("");
  const [length, setLength] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryComboRef = useRef<HTMLDivElement>(null);

  const filteredCategories = useMemo(() => {
    const q = category.trim().toLowerCase();
    if (!q) return existingCategories;
    return existingCategories.filter((cat) => cat.toLowerCase().includes(q));
  }, [existingCategories, category]);

  const trimmedCategory = category.trim();
  const hasExactCategoryMatch = useMemo(
    () =>
      trimmedCategory !== "" &&
      existingCategories.some(
        (cat) => cat.toLowerCase() === trimmedCategory.toLowerCase()
      ),
    [existingCategories, trimmedCategory]
  );

  // Close category dropdown on outside click
  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (
        categoryComboRef.current &&
        !categoryComboRef.current.contains(e.target as Node)
      ) {
        setCategoryDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  // Close category dropdown first on Escape, otherwise close modal
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        if (categoryDropdownOpen) {
          e.stopPropagation();
          setCategoryDropdownOpen(false);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [categoryDropdownOpen, onClose, submitting]);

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
    if (!trimmedCategory) {
      setError("Category is required.");
      return;
    }

    setSubmitting(true);
    setError(null);

    const payload = {
      item_no: parsedItemNo,
      description: description.trim(),
      category: trimmedCategory,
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
          <h2
            id="add-item-title"
            className="text-lg font-semibold text-slate-900"
          >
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
              onChange={(e) => {
                setItemNo(e.target.value);
                setError(null);
              }}
              required
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>

          {/* Creatable Category Combobox */}
          <div>
            <label
              htmlFor="add-item-category"
              className="block text-sm font-medium text-slate-700"
            >
              Category <span className="text-red-600">*</span>
            </label>
            <div ref={categoryComboRef} className="relative mt-1">
              <input
                id="add-item-category"
                type="text"
                role="combobox"
                aria-expanded={categoryDropdownOpen}
                aria-controls="add-item-category-listbox"
                aria-autocomplete="list"
                autoComplete="off"
                placeholder="Select or type new..."
                value={category}
                onFocus={() => setCategoryDropdownOpen(true)}
                onClick={() => setCategoryDropdownOpen(true)}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setCategoryDropdownOpen(true);
                  setError(null);
                }}
                required
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-8 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label="Toggle category suggestions"
                onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                &#9662;
              </button>

              {categoryDropdownOpen &&
                (filteredCategories.length > 0 || trimmedCategory !== "") && (
                  <ul
                    id="add-item-category-listbox"
                    role="listbox"
                    className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-md"
                  >
                    {filteredCategories.map((cat) => {
                      const isSelected =
                        cat.toLowerCase() === trimmedCategory.toLowerCase();
                      return (
                        <li
                          key={cat}
                          role="option"
                          aria-selected={isSelected}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setCategory(cat);
                            setCategoryDropdownOpen(false);
                            setError(null);
                          }}
                          className={`cursor-pointer border-b border-slate-100 px-3 py-2 text-sm last:border-b-0 ${
                            isSelected
                              ? "bg-blue-50 font-medium text-blue-800"
                              : "text-slate-800 hover:bg-slate-50"
                          }`}
                        >
                          {cat}
                        </li>
                      );
                    })}

                    {trimmedCategory !== "" && !hasExactCategoryMatch && (
                      <li
                        role="option"
                        aria-selected={false}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setCategory(trimmedCategory);
                          setCategoryDropdownOpen(false);
                          setError(null);
                        }}
                        className="cursor-pointer bg-emerald-50/70 px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100/70"
                      >
                        + Create &ldquo;{trimmedCategory}&rdquo;
                      </li>
                    )}
                  </ul>
                )}
            </div>
          </div>
        </div>

        <label className="block text-sm font-medium text-slate-700">
          Description <span className="text-red-600">*</span>
          <input
            type="text"
            placeholder="Enter item description"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setError(null);
            }}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            Size{" "}
            <span className="text-xs font-normal text-slate-400">
              (optional)
            </span>
            <input
              type="text"
              placeholder="e.g. #25 / Medium"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            Length{" "}
            <span className="text-xs font-normal text-slate-400">
              (optional)
            </span>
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
