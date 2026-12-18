import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// GET ?date=YYYY-MM-DD  -> entries+sets for one day (Daily Log tab)
// GET ?all=1            -> entries+sets for every logged day (Progress/Dashboard calcs)
export async function GET(req) {
  const sb = supabaseAdmin();
  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");
  const all = searchParams.get("all");

  let entryQuery = sb.from("daily_entries").select("id, entry_date, drill_name, position, skipped").order("position");
  if (date) entryQuery = entryQuery.eq("entry_date", date);
  if (!date && !all) {
    return NextResponse.json({ error: "provide ?date= or ?all=1" }, { status: 400 });
  }

  const { data: entries, error: eErr } = await entryQuery;
  if (eErr) return NextResponse.json({ error: eErr.message }, { status: 500 });

  const ids = entries.map((e) => e.id);
  let sets = [];
  if (ids.length) {
    const { data: setsData, error: sErr } = await sb
      .from("sets")
      .select("id, entry_id, set_number, weight_kg, reps")
      .in("entry_id", ids)
      .order("set_number");
    if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });
    sets = setsData;
  }

  const result = entries.map((e) => ({
    ...e,
    sets: sets.filter((s) => s.entry_id === e.id).sort((a, b) => a.set_number - b.set_number),
  }));

  return NextResponse.json({ entries: result });
}

// POST { entry_date, drill_name } -> creates the entry row plus 4 blank sets
export async function POST(req) {
  const sb = supabaseAdmin();
  const body = await req.json();
  const entryDate = body.entry_date;
  const drillName = (body.drill_name || "").trim();
  if (!entryDate) return NextResponse.json({ error: "entry_date is required" }, { status: 400 });

  const { data: entry, error: eErr } = await sb
    .from("daily_entries")
    .insert({ entry_date: entryDate, drill_name: drillName })
    .select()
    .single();
  if (eErr) return NextResponse.json({ error: eErr.message }, { status: 500 });

  const setsToInsert = [1, 2, 3, 4].map((n) => ({ entry_id: entry.id, set_number: n }));
  const { data: sets, error: sErr } = await sb.from("sets").insert(setsToInsert).select();
  if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });

  return NextResponse.json({ entry: { ...entry, sets } });
}
