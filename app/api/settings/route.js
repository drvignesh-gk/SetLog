import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// GET -> current app settings (weight_unit, weekly_session_goal)
export async function GET() {
  const sb = supabaseAdmin();
  const { data, error } = await sb.from("app_settings").select("weight_unit, weekly_session_goal").eq("id", 1).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ settings: data });
}

// PUT { weight_unit?, weekly_session_goal? } -> update global preferences
export async function PUT(req) {
  const sb = supabaseAdmin();
  const body = await req.json();
  const patch = {};
  if ("weight_unit" in body) {
    if (!["kg", "lbs"].includes(body.weight_unit)) {
      return NextResponse.json({ error: "weight_unit must be 'kg' or 'lbs'" }, { status: 400 });
    }
    patch.weight_unit = body.weight_unit;
  }
  if ("weekly_session_goal" in body) {
    patch.weekly_session_goal = body.weekly_session_goal === "" ? null : body.weekly_session_goal;
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }
  const { error } = await sb.from("app_settings").update(patch).eq("id", 1);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
