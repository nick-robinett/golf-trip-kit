import { revalidatePath } from "next/cache";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

// Called by the setup wizard after it saves, so the site shows the new names and plan right away
// instead of within the minute. Only the signed-in organizer can trigger it: their sign-in token is
// checked against the database (is_admin) before anything is refreshed.
export async function POST(req: Request) {
  const url = SUPABASE_URL;
  const key = SUPABASE_KEY;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!url || !key || !token) return Response.json({ ok: false }, { status: 401 });
  try {
    const res = await fetch(`${url}/rest/v1/rpc/is_admin`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
    });
    if (!res.ok || (await res.json()) !== true) return Response.json({ ok: false }, { status: 403 });
  } catch {
    return Response.json({ ok: false }, { status: 502 });
  }
  revalidatePath("/", "layout");
  return Response.json({ ok: true });
}
