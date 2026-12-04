"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatDentistDisplay,
  supabase,
  type Dentist,
} from "@/lib/supabase";

type Props = {
  value: string;
  onChange: (dentistId: string) => void;
  required?: boolean;
};

export default function DentistCombobox({
  value,
  onChange,
  required = false,
}: Props) {
  const [dentists, setDentists] = useState<Dentist[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDentists() {
      const { data, error } = await supabase
        .from("dentists")
        .select("id, name, clinic_name, phone")
        .order("name", { ascending: true });

      if (cancelled) return;
      setLoading(false);

      if (error) {
        setFetchError(error.message);
        return;
      }

      setDentists((data ?? []) as Dentist[]);
    }

    void loadDentists();

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedDentist = useMemo(
    () => (value ? dentists.find((d) => String(d.id) === value) ?? null : null),
    [dentists, value]
  );

  const filteredDentists = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (
      !q ||
      (selectedDentist && searchText === formatDentistDisplay(selectedDentist))
    ) {
      return dentists;
    }
    return dentists.filter(
      (d) =>
        (d.name ?? "").toLowerCase().includes(q) ||
        (d.clinic_name ?? "").toLowerCase().includes(q) ||
        (d.phone ?? "").toLowerCase().includes(q)
    );
  }, [dentists, searchText, selectedDentist]);

  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  function handleSelect(dentist: Dentist) {
    onChange(String(dentist.id));
    setSearchText(formatDentistDisplay(dentist));
    setDropdownOpen(false);
  }

  function handleClear() {
    onChange("");
    setSearchText("");
    setDropdownOpen(true);
    inputRef.current?.focus();
  }

  return (
    <div>
      <label
        htmlFor="dentist-combobox"
        className="block text-sm font-medium text-slate-700"
      >
        Select Dentist/Clinic{" "}
        {required && <span className="text-red-600">*</span>}
      </label>

      <div ref={containerRef} className="relative mt-1">
        <input
          ref={inputRef}
          id="dentist-combobox"
          type="text"
          role="combobox"
          aria-expanded={dropdownOpen}
          aria-controls="dentist-combobox-listbox"
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={
            loading
              ? "Loading dentists..."
              : "Search dentist or clinic name..."
          }
          value={searchText}
          onFocus={() => setDropdownOpen(true)}
          onClick={() => setDropdownOpen(true)}
          onChange={(e) => {
            setSearchText(e.target.value);
            onChange("");
            setDropdownOpen(true);
          }}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
        />
        {searchText && (
          <button
            type="button"
            aria-label="Clear dentist selection"
            onClick={handleClear}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            &times;
          </button>
        )}

        {dropdownOpen && (
          <ul
            id="dentist-combobox-listbox"
            role="listbox"
            className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-md"
          >
            {loading ? (
              <li className="px-3 py-2 text-sm text-slate-500">
                Loading dentists...
              </li>
            ) : fetchError ? (
              <li className="px-3 py-2 text-sm text-red-600">
                Failed to load dentists: {fetchError}
              </li>
            ) : filteredDentists.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-500">
                {dentists.length === 0
                  ? "No dentists found. Add one via 'Dentists' in the header."
                  : "No matching dentist or clinic."}
              </li>
            ) : (
              filteredDentists.map((dentist) => {
                const isSelected = String(dentist.id) === value;
                return (
                  <li
                    key={String(dentist.id)}
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelect(dentist)}
                    className={`flex cursor-pointer items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-sm last:border-b-0 ${
                      isSelected
                        ? "bg-blue-50 font-medium text-blue-800"
                        : "text-slate-800 hover:bg-slate-50"
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{dentist.name}</span>
                      {dentist.clinic_name && (
                        <span className="text-slate-500">
                          {" "}
                          &middot; {dentist.clinic_name}
                        </span>
                      )}
                    </span>
                    {dentist.phone && (
                      <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                        {dentist.phone}
                      </span>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>

      {!selectedDentist && searchText.trim() !== "" && (
        <p className="mt-1 text-xs text-amber-600">
          Click a dentist in the dropdown list to select them.
        </p>
      )}
    </div>
  );
}
