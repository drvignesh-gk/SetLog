import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// DELETE -> remove the body weight entry for one date
export async function DELETE(_req, { params }) {
  const sb = supabaseAdmin();
  const { error } = await sb.from("body_weights").delete().eq("entry_date", params.date);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
