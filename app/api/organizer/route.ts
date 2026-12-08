import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/env";
import { SUPABASE_SECRET } from "@/lib/env-server";

// The organizer's login: an email and a password, made here on a brand-new site so nobody has to wait for
// (or trust) a sign-in email. It only works while the trip has no organizer yet; after that, everyone
// signs in normally and this refuses. The first person to make a login and sign in runs the trip.

const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { "Cache-Control": "no-store" } });

async function hasOrganizer(): Promise<boolean> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/admins?select=user_id&limit=1`, {
    headers: { apikey: SUPABASE_SECRET, Authorization: `Bearer ${SUPABASE_SECRET}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Couldn't check the organizer (${res.status}).`);
  return ((await res.json()) as unknown[]).length > 0;
}

// What the sign-in page should offer: make a login (no organizer yet) or sign in.
// create is false when the secret key isn't set (a hand setup), and the page falls back to email links.
export async function GET() {
  if (!SUPABASE_URL || !SUPABASE_SECRET) return json({ create: false, organizer: null });
  try {
    return json({ create: true, organizer: await hasOrganizer() });
  } catch {
    return json({ create: false, organizer: null });
  }
}

export async function POST(req: Request) {
  if (!SUPABASE_URL || !SUPABASE_SECRET) return json({ error: "This site can't make logins. Use the email link instead." }, 501);
  let email = "", password = "";
  try {
    const body = await req.json();
    email = String(body.email ?? "").trim().toLowerCase();
    password = String(body.password ?? "");
  } catch { /* checked below */ }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter your email address." }, 400);
  if (password.length < 8) return json({ error: "Use at least 8 characters for the password." }, 400);
  try {
    if (await hasOrganizer()) return json({ error: "This trip already has an organizer. Sign in instead." }, 409);
    const admin = createClient(SUPABASE_URL, SUPABASE_SECRET, { auth: { persistSession: false, autoRefreshToken: false } });
    const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (made.error) {
      // Already there (say, from an earlier email link that never finished): set the password on it instead.
      let found: { id: string } | undefined;
      for (let page = 1; !found && page <= 20; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        if (error) throw error;
        found = data.users.find((u) => u.email?.toLowerCase() === email);
        if (data.users.length < 200) break;
      }
      if (!found) throw made.error;
      const upd = await admin.auth.admin.updateUserById(found.id, { password, email_confirm: true });
      if (upd.error) throw upd.error;
    }
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message || "Couldn't make the login. Try again." }, 500);
  }
}
