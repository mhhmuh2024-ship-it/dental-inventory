"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatLedgerDate, supabase, type Dentist } from "@/lib/supabase";

type JoinedPurchaseItem = {
  item_no: number | string | null;
  description: string | null;
};

type PurchaseRow = {
  id: string | number;
  quantity: number;
  created_at: string;
  items: JoinedPurchaseItem | JoinedPurchaseItem[] | null;
};

type DentistDraft = {
  name: string;
  clinic_name: string;
  phone: string;
};

const COMPACT_INPUT_CLASS =
  "w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200";

type Props = {
  onClose: () => void;
};

export default function DentistManagerModal({ onClose }: Props) {
  const [dentists, setDentists] = useState<Dentist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Add new dentist form state
  const [newName, setNewName] = useState("");
  const [newClinic, setNewClinic] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [adding, setAdding] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<DentistDraft>({
    name: "",
    clinic_name: "",
    phone: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Purchase history sub-table state
  const [activeDentist, setActiveDentist] = useState<Dentist | null>(null);
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [loadingPurchases, setLoadingPurchases] = useState(false);
  const [purchasesError, setPurchasesError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDentists() {
      const { data, error: fetchError } = await supabase
        .from("dentists")
        .select("id, name, clinic_name, phone")
        .order("name", { ascending: true });

      if (cancelled) return;
      setLoading(false);

      if (fetchError) {
        setError(fetchError.message);
        return;
      }

      setDentists((data ?? []) as Dentist[]);
    }

    void loadDentists();

    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  // Hide main inventory behind portal when printing an individual dentist's purchase history
  useEffect(() => {
    if (activeDentist) {
      document.body.dataset.reportModalOpen = "true";
    } else {
      delete document.body.dataset.reportModalOpen;
    }
    return () => {
      delete document.body.dataset.reportModalOpen;
    };
  }, [activeDentist]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !adding && !savingEdit && !deletingId) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, adding, savingEdit, deletingId]);

  async function handleAddDentist(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setError("Dentist name is required.");
      return;
    }

    setAdding(true);
    setError(null);

    const payload = {
      name: trimmedName,
      clinic_name: newClinic.trim() || null,
      phone: newPhone.trim() || null,
    };

    const { data, error: insertError } = await supabase
      .from("dentists")
      .insert(payload)
      .select("id, name, clinic_name, phone")
      .single();

    setAdding(false);

    if (insertError) {
      setError(`Failed to add dentist: ${insertError.message}`);
      return;
    }

    setNewName("");
    setNewClinic("");
    setNewPhone("");

    if (data) {
      setDentists((prev) =>
        [...prev, data as Dentist].sort((a, b) => a.name.localeCompare(b.name))
      );
    } else {
      setRefreshTick((t) => t + 1);
    }
  }

  function startEditing(dentist: Dentist) {
    setEditingId(String(dentist.id));
    setEditDraft({
      name: dentist.name ?? "",
      clinic_name: dentist.clinic_name ?? "",
      phone: dentist.phone ?? "",
    });
    setError(null);
  }

  async function handleSaveEdit(dentist: Dentist) {
    const trimmedName = editDraft.name.trim();
    if (!trimmedName) {
      setError("Dentist name cannot be empty.");
      return;
    }

    const changes = {
      name: trimmedName,
      clinic_name: editDraft.clinic_name.trim() || null,
      phone: editDraft.phone.trim() || null,
    };

    setSavingEdit(true);
    setError(null);

    const { error: updateError } = await supabase
      .from("dentists")
      .update(changes)
      .eq("id", dentist.id);

    setSavingEdit(false);

    if (updateError) {
      setError(`Failed to update dentist: ${updateError.message}`);
      return;
    }

    setEditingId(null);
    setDentists((prev) =>
      prev
        .map((d) =>
          String(d.id) === String(dentist.id) ? { ...d, ...changes } : d
        )
        .sort((a, b) => a.name.localeCompare(b.name))
    );
    if (activeDentist && String(activeDentist.id) === String(dentist.id)) {
      setActiveDentist({ ...activeDentist, ...changes });
    }
  }

  async function handleDelete(dentist: Dentist) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${dentist.name}"?`
    );
    if (!confirmed) return;

    const key = String(dentist.id);
    setDeletingId(key);
    setError(null);

    const { error: deleteError } = await supabase
      .from("dentists")
      .delete()
      .eq("id", dentist.id);

    setDeletingId(null);

    if (deleteError) {
      setError(`Failed to delete dentist: ${deleteError.message}`);
      return;
    }

    if (editingId === key) setEditingId(null);
    if (activeDentist && String(activeDentist.id) === key) {
      setActiveDentist(null);
      setPurchases([]);
    }
    setDentists((prev) => prev.filter((d) => String(d.id) !== key));
  }

  async function handleViewPurchases(dentist: Dentist) {
    setActiveDentist(dentist);
    setLoadingPurchases(true);
    setPurchasesError(null);
    setPurchases([]);

    const { data, error: fetchError } = await supabase
      .from("transactions")
      .select("id, quantity, created_at, items(item_no, description)")
      .eq("dentist_id", dentist.id)
      .order("created_at", { ascending: false });

    setLoadingPurchases(false);

    if (fetchError) {
      setPurchasesError(fetchError.message);
      return;
    }

    setPurchases((data ?? []) as PurchaseRow[]);
  }

  const totalUnitsBought = purchases.reduce(
    (sum, p) => sum + (Number(p.quantity) || 0),
    0
  );

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dentist-manager-title"
      className={`fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4 ${
        activeDentist
          ? "print:static print:block print:bg-white print:p-0"
          : "print:hidden"
      }`}
      onClick={() => {
        if (!adding && !savingEdit && !deletingId) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-t-2xl bg-white p-5 text-slate-900 shadow-xl sm:rounded-2xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:bg-white print:p-0 print:shadow-none"
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 print:hidden">
          <div>
            <h2
              id="dentist-manager-title"
              className="text-lg font-bold text-slate-900"
            >
              Dentists &amp; Clinics
            </h2>
            <p className="text-xs text-slate-500">
              Manage dental clients and inspect their purchase history
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={adding || savingEdit || Boolean(deletingId)}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Close
          </button>
        </div>

        {/* Add New Dentist Form */}
        <form
          onSubmit={handleAddDentist}
          className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 print:hidden"
        >
          <div className="sm:col-span-4">
            <input
              type="text"
              aria-label="Dentist Name"
              placeholder="Dentist Name *"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setError(null);
              }}
              required
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              aria-label="Clinic Name"
              placeholder="Clinic Name (optional)"
              value={newClinic}
              onChange={(e) => setNewClinic(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="sm:col-span-2">
            <input
              type="text"
              aria-label="Phone"
              placeholder="Phone"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={adding}
              className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {adding ? "Adding..." : "+ Add"}
            </button>
          </div>
        </form>

        {error && (
          <div className="mt-3 flex items-center justify-between rounded-lg bg-red-50 px-3.5 py-2 text-sm text-red-700 print:hidden">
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

        {/* Scrollable Body (Dentists Table + Optional Purchase History Sub-Table) */}
        <div className="mt-4 flex-1 space-y-4 overflow-y-auto print:mt-0 print:overflow-visible">
          <div className="overflow-x-auto rounded-lg border border-gray-200 print:hidden">
            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Loading dentists...
              </p>
            ) : dentists.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No dentists added yet. Use the form above to add your first client.
              </p>
            ) : (
              <table className="w-full border-collapse bg-white text-left text-sm">
                <thead>
                  <tr>
                    <th className="border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Name
                    </th>
                    <th className="border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Clinic Name
                    </th>
                    <th className="border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Phone
                    </th>
                    <th className="w-56 border-b border-gray-200 bg-gray-100 px-3 py-2 text-center text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {dentists.map((dentist) => {
                    const key = String(dentist.id);
                    const isEditing = editingId === key;
                    const isDeleting = deletingId === key;
                    const isViewing =
                      activeDentist && String(activeDentist.id) === key;

                    return (
                      <tr
                        key={key}
                        className={
                          isViewing
                            ? "bg-blue-50/50"
                            : "even:bg-gray-50"
                        }
                      >
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label="Edit Name"
                              value={editDraft.name}
                              onChange={(e) =>
                                setEditDraft((d) => ({
                                  ...d,
                                  name: e.target.value,
                                }))
                              }
                              className={COMPACT_INPUT_CLASS}
                            />
                          ) : (
                            dentist.name
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label="Edit Clinic Name"
                              value={editDraft.clinic_name}
                              onChange={(e) =>
                                setEditDraft((d) => ({
                                  ...d,
                                  clinic_name: e.target.value,
                                }))
                              }
                              className={COMPACT_INPUT_CLASS}
                            />
                          ) : (
                            (dentist.clinic_name ?? "-")
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-700 tabular-nums">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label="Edit Phone"
                              value={editDraft.phone}
                              onChange={(e) =>
                                setEditDraft((d) => ({
                                  ...d,
                                  phone: e.target.value,
                                }))
                              }
                              className={COMPACT_INPUT_CLASS}
                            />
                          ) : (
                            (dentist.phone ?? "-")
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-center">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => void handleSaveEdit(dentist)}
                                className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                              >
                                {savingEdit ? "..." : "Save"}
                              </button>
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => setEditingId(null)}
                                className="rounded bg-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-300 disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleViewPurchases(dentist)}
                                className={`rounded px-2 py-1 text-xs font-medium transition ${
                                  isViewing
                                    ? "bg-blue-600 text-white"
                                    : "text-slate-700 hover:bg-slate-200/70"
                                }`}
                              >
                                View Purchases
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => startEditing(dentist)}
                                className="rounded px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleDelete(dentist)}
                                className="rounded px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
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
          </div>

          {/* Purchase History Sub-Table */}
          {activeDentist && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/30 p-4 print:rounded-none print:border-none print:bg-white print:p-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:border-b print:border-slate-300 print:pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 print:text-xl">
                    Purchase History: {activeDentist.name}
                    {activeDentist.clinic_name && (
                      <span className="font-normal text-slate-600">
                        {" "}
                        ({activeDentist.clinic_name})
                      </span>
                    )}
                  </h3>
                  {!loadingPurchases && !purchasesError && (
                    <p className="text-xs text-slate-500 print:text-sm print:text-slate-600">
                      {purchases.length}{" "}
                      {purchases.length === 1 ? "order" : "orders"} &middot;{" "}
                      {totalUnitsBought} total units bought
                      {activeDentist.phone ? ` · Phone: ${activeDentist.phone}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    disabled={loadingPurchases || purchases.length === 0}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Print Report
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDentist(null);
                      setPurchases([]);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Hide History
                  </button>
                </div>
              </div>

              {loadingPurchases ? (
                <p className="py-6 text-center text-sm text-slate-500 print:hidden">
                  Loading purchases...
                </p>
              ) : purchasesError ? (
                <p className="rounded-lg bg-red-50 p-2.5 text-sm text-red-700">
                  Failed to load purchase history: {purchasesError}
                </p>
              ) : purchases.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  No purchases recorded for this dentist yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white print:overflow-visible print:rounded-none">
                  <table className="w-full border-collapse text-left text-sm print:text-xs">
                    <thead>
                      <tr>
                        <th className="border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                          Date
                        </th>
                        <th className="border-b border-gray-200 bg-gray-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                          Item Description
                        </th>
                        <th className="border-b border-gray-200 bg-gray-100 px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                          Quantity
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {purchases.map((p) => {
                        const joined = Array.isArray(p.items)
                          ? p.items[0]
                          : p.items;
                        return (
                          <tr
                            key={String(p.id)}
                            className="even:bg-gray-50 print:break-inside-avoid"
                          >
                            <td className="whitespace-nowrap px-3 py-1.5 text-slate-700 tabular-nums">
                              {formatLedgerDate(p.created_at)}
                            </td>
                            <td className="px-3 py-1.5 text-slate-900">
                              {joined?.description ?? "Unknown Item"}
                              {joined?.item_no != null && (
                                <span className="ml-1.5 text-xs text-slate-500">
                                  (#{joined.item_no})
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-right font-medium tabular-nums">
                              {p.quantity}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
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
