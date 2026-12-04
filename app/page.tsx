import { Suspense } from "react";
import { supabase, type Item } from "@/lib/supabase";
import InventoryList from "@/components/InventoryList";

function LoadingFallback({ errorMessage }: { errorMessage?: string }) {
  return (
    <div
      data-main-inventory
      className="min-h-screen bg-slate-50 text-slate-900"
    >
      <header className="border-b border-slate-200 bg-white">
        <div className="container mx-auto px-4 py-4 lg:px-8">
          <h1 className="text-xl font-bold">Dental Inventory</h1>
          <p className="text-sm text-slate-500">
            {errorMessage ? "Error" : "Loading..."}
          </p>
        </div>
      </header>
      <main className="container mx-auto px-4 lg:px-8">
        {errorMessage ? (
          <p className="my-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">
            Failed to load items: {errorMessage}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 py-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-xl bg-slate-200"
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

async function Inventory() {
  const { data, error } = await supabase
    .from("items")
    .select("id,item_no,category,description,length,size,current_stock")
    .order("item_no", { ascending: true });

  if (error) {
    return <LoadingFallback errorMessage={error.message} />;
  }

  const items = (data ?? []) as Item[];
  return <InventoryList items={items} />;
}

export default function Dashboard() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <Inventory />
    </Suspense>
  );
}
