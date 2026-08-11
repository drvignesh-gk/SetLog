import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// PUT { name?, position? } -> rename and/or reposition a drill
export async function PUT(req, { params }) {
  const sb = supabaseAdmin();
  const body = await req.json();
  const patch = {};
  if ("name" in body) {
    const name = (body.name || "").trim();
    if (!name) return NextResponse.json({ error: "name cannot be empty" }, { status: 400 });
    patch.name = name;
  }
  if ("position" in body) {
    patch.position = body.position;
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }

  const { error } = await sb.from("drills").update(patch).eq("id", params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE: remove a single drill from its group
export async function DELETE(_req, { params }) {
  const sb = supabaseAdmin();
  const { error } = await sb.from("drills").delete().eq("id", params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
