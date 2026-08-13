import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// GET -> all group goals { group_id, target_sessions }
export async function GET() {
  const sb = supabaseAdmin();
  const { data, error } = await sb.from("group_goals").select("group_id, target_sessions");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ groupGoals: data });
}

// POST { group_id, target_sessions } -> upsert a group's monthly session target
export async function POST(req) {
  const sb = supabaseAdmin();
  const body = await req.json();
  if (!body.group_id || body.target_sessions == null) {
    return NextResponse.json({ error: "group_id and target_sessions are required" }, { status: 400 });
  }
  const { error } = await sb.from("group_goals").upsert({ group_id: body.group_id, target_sessions: body.target_sessions });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
