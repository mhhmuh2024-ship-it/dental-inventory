import { connection, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET() {
  // Ensure this route runs dynamically on every incoming request
  // (compatible with nextConfig.cacheComponents without using force-dynamic)
  await connection();

  const { error } = await supabase.from("items").select("id").limit(1);

  if (error) {
    return NextResponse.json(
      { ok: false, error: "Database ping failed" },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  }

  return NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}
