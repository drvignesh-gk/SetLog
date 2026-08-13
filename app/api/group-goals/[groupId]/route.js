import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

// DELETE -> remove a group's session goal
export async function DELETE(_req, { params }) {
  const sb = supabaseAdmin();
  const { error } = await sb.from("group_goals").delete().eq("group_id", params.groupId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
