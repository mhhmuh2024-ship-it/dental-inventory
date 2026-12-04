import { Suspense } from "react";
import { supabase, type Item } from "@/lib/supabase";
import InventoryList from "@/components/InventoryList";
import { MonthlyReportButton } from "@/components/MonthlyReportModal";
import { TransactionHistoryButton } from "@/components/TransactionHistoryModal";

const LOW_STOCK = 5;

function Shell({ subtitle, children }: { subtitle?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div
      data-main-inventory
      className="min-h-screen bg-slate-50 text-slate-900 print:min-h-0 print:bg-white"
    >
      <header className="border-b border-slate-200 bg-white print:border-slate-300">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-4 lg:px-8 print:max-w-none print:px-0 print:py-2">
          <div>
            <h1 className="text-xl font-bold">Dental Inventory</h1>
            <p className="text-sm text-slate-500">{subtitle ?? "Loading..."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <TransactionHistoryButton />
            <MonthlyReportButton />
          </div>
        </div>
      </header>
      <main className="container mx-auto px-4 lg:px-8 print:max-w-none print:px-0">{children}</main>
    </div>
  );
}

async function Inventory() {
  const { data, error } = await supabase
    .from("items")
    .select("id,item_no,category,description,length,size,current_stock")
    .order("item_no", { ascending: true });

  const items = (data ?? []) as Item[];
  const lowCount = items.filter((i) => i.current_stock < LOW_STOCK).length;

  return (
    <Shell
      subtitle={
        <>
          {items.length} items &middot;{" "}
          <span className={lowCount ? "font-semibold text-red-600" : ""}>
            {lowCount} low stock
          </span>
        </>
      }
    >
      {error ? (
        <p className="my-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">
          Failed to load items: {error.message}
        </p>
      ) : (
        <InventoryList items={items} />
      )}
    </Shell>
  );
}

export default function Dashboard() {
  return (
    <Suspense
      fallback={
        <Shell>
          <div className="grid grid-cols-1 gap-3 py-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-200" />
            ))}
          </div>
        </Shell>
      }
    >
      <Inventory />
    </Suspense>
  );
}
