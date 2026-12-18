import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// PUT { drill_name?, skipped? } -> rename a daily log row and/or mark it skipped
export async function PUT(req, { params }) {
  const sb = supabaseAdmin();
  const body = await req.json();
  const patch = {};
  if ("drill_name" in body) patch.drill_name = body.drill_name;
  if ("skipped" in body) patch.skipped = !!body.skipped;
  const { error } = await sb.from("daily_entries").update(patch).eq("id", params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE -> remove a daily log row (its 4 sets cascade-delete)
export async function DELETE(_req, { params }) {
  const sb = supabaseAdmin();
  const { error } = await sb.from("daily_entries").delete().eq("id", params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
