import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// DELETE -> unmark a date as a rest day
export async function DELETE(_req, { params }) {
  const sb = supabaseAdmin();
  const { error } = await sb.from("rest_days").delete().eq("entry_date", params.date);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
