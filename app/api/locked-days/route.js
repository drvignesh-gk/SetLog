import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// GET -> all locked dates
export async function GET() {
  const sb = supabaseAdmin();
  const { data, error } = await sb.from("locked_days").select("entry_date").order("entry_date");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ lockedDays: data.map((r) => r.entry_date) });
}

// POST { entry_date } -> lock a day's log
export async function POST(req) {
  const sb = supabaseAdmin();
  const body = await req.json();
  if (!body.entry_date) return NextResponse.json({ error: "entry_date is required" }, { status: 400 });
  const { error } = await sb.from("locked_days").upsert({ entry_date: body.entry_date });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
