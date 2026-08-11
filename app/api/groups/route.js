import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// GET: all groups, each with its nested drills
export async function GET() {
  const sb = supabaseAdmin();
  const { data: groups, error: gErr } = await sb
    .from("groups")
    .select("id, name, position")
    .order("position", { ascending: true });
  if (gErr) return NextResponse.json({ error: gErr.message }, { status: 500 });

  const { data: drills, error: dErr } = await sb
    .from("drills")
    .select("id, group_id, name, position")
    .order("position", { ascending: true });
  if (dErr) return NextResponse.json({ error: dErr.message }, { status: 500 });

  const result = groups.map((g) => ({
    ...g,
    drills: drills.filter((d) => d.group_id === g.id),
  }));

  return NextResponse.json({ groups: result });
}

// POST: create a new group { name }
export async function POST(req) {
  const sb = supabaseAdmin();
  const body = await req.json();
  const name = (body.name || "").trim();
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  const { data, error } = await sb
    .from("groups")
    .insert({ name })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ group: data });
}
