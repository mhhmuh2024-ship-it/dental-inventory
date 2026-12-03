import { supabase, type Item } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const LOW_STOCK = 5;

export default async function Dashboard() {
  const { data, error } = await supabase
    .from("items")
    .select("id,item_no,description,length,size,current_stock")
    .order("item_no");

  const items = (data ?? []) as Item[];
  const lowCount = items.filter((i) => i.current_stock < LOW_STOCK).length;

  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-gray-50 text-gray-900">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-3">
        <h1 className="text-lg font-semibold">Dental Inventory</h1>
        <p className="text-xs text-gray-500">
          {items.length} items ·{" "}
          <span className={lowCount ? "font-medium text-red-600" : ""}>
            {lowCount} low stock
          </span>
        </p>
      </header>

      {error && (
        <p className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          Failed to load items: {error.message}
        </p>
      )}

      {!error && items.length === 0 && (
        <p className="p-8 text-center text-sm text-gray-500">No items yet.</p>
      )}

      <ul className="divide-y divide-gray-200">
        {items.map((item) => {
          const low = item.current_stock < LOW_STOCK;
          return (
            <li
              key={item.id}
              className={`flex items-center justify-between gap-3 px-4 py-3 ${
                low ? "border-l-4 border-red-600 bg-red-100" : "bg-white"
              }`}
            >
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${low ? "text-red-800" : ""}`}>
                  {item.item_no}
                </p>
                <p className="truncate text-sm text-gray-600">{item.description}</p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {item.size && <>Size: {item.size}</>}
                  {item.size && item.length != null && " · "}
                  {item.length != null && <>Length: {item.length}</>}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className={`text-xl font-bold ${low ? "text-red-700" : ""}`}>
                  {item.current_stock}
                </p>
                <p className="text-[10px] uppercase tracking-wide text-gray-500">
                  {low ? "Low stock" : "In stock"}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
