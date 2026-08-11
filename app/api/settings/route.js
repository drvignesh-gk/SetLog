import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// GET -> current app settings (weight_unit)
export async function GET() {
  const sb = supabaseAdmin();
  const { data, error } = await sb.from("app_settings").select("weight_unit").eq("id", 1).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ settings: data });
}

// PUT { weight_unit } -> update global unit preference
export async function PUT(req) {
  const sb = supabaseAdmin();
  const body = await req.json();
  if (!["kg", "lbs"].includes(body.weight_unit)) {
    return NextResponse.json({ error: "weight_unit must be 'kg' or 'lbs'" }, { status: 400 });
  }
  const { error } = await sb.from("app_settings").update({ weight_unit: body.weight_unit }).eq("id", 1);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
