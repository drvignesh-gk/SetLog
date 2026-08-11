import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// POST: add a drill to a group { group_id, name }
export async function POST(req) {
  const sb = supabaseAdmin();
  const body = await req.json();
  const groupId = body.group_id;
  const name = (body.name || "").trim();
  if (!groupId || !name) {
    return NextResponse.json({ error: "group_id and name are required" }, { status: 400 });
  }

  const { data, error } = await sb
    .from("drills")
    .insert({ group_id: groupId, name })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ drill: data });
}
