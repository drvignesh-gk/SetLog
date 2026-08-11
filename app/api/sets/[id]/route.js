import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// PUT { weight_kg, reps } -> update one set. Either field may be omitted.
export async function PUT(req, { params }) {
  const sb = supabaseAdmin();
  const body = await req.json();
  const patch = {};
  if ("weight_kg" in body) patch.weight_kg = body.weight_kg === "" ? null : body.weight_kg;
  if ("reps" in body) patch.reps = body.reps === "" ? null : body.reps;

  const { error } = await sb.from("sets").update(patch).eq("id", params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
