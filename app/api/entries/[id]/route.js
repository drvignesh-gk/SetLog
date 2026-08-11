import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// PUT { drill_name } -> rename a daily log row
export async function PUT(req, { params }) {
  const sb = supabaseAdmin();
  const body = await req.json();
  const { error } = await sb
    .from("daily_entries")
    .update({ drill_name: body.drill_name })
    .eq("id", params.id);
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
