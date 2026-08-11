import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// GET -> all body weight entries, sorted by date
export async function GET() {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("body_weights")
    .select("entry_date, weight_kg")
    .order("entry_date", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ bodyWeights: data });
}

// POST { entry_date, weight_kg } -> upsert (one entry per date)
export async function POST(req) {
  const sb = supabaseAdmin();
  const body = await req.json();
  if (!body.entry_date || body.weight_kg == null) {
    return NextResponse.json({ error: "entry_date and weight_kg are required" }, { status: 400 });
  }
  const { error } = await sb
    .from("body_weights")
    .upsert({ entry_date: body.entry_date, weight_kg: body.weight_kg });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
