import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { previewTags, readListing } from "@/lib/listing";

// Fills in lodging from a rental link: fetches the page once and reads only its link-preview tags
// (lib/listing.ts). Organizer only (their sign-in token). Only ordinary public web addresses are fetched.

const PRIVATE = /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[|::|fc|fd)/i;

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!SUPABASE_URL || !SUPABASE_KEY || !token) return Response.json({ error: "Sign in first." }, { status: 401 });
  const admin = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_admin`, {
    method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}", cache: "no-store",
  });
  if (!admin.ok || (await admin.json()) !== true) return Response.json({ error: "Organizer only." }, { status: 403 });

  let url: URL;
  try {
    url = new URL(String((await req.json()).url ?? "").trim());
  } catch {
    return Response.json({ error: "Paste the whole link, starting with https://" }, { status: 400 });
  }
  if (!/^https?:$/.test(url.protocol) || (url.port && url.port !== "443" && url.port !== "80") || PRIVATE.test(url.hostname)) {
    return Response.json({ error: "That link can't be read. Paste the listing's web address." }, { status: 400 });
  }
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; golf-trip-kit link preview)", Accept: "text/html" },
      redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return Response.json({ error: "The site didn't share the listing. Fill it in by hand." }, { status: 502 });
    const html = (await res.text()).slice(0, 2_000_000);
    const facts = readListing(previewTags(html), res.url || url.toString());
    if (!facts.name && !facts.stats.length && !facts.photo) return Response.json({ error: "Nothing to read on that page. Fill it in by hand." }, { status: 422 });
    return Response.json({ ok: true, ...facts, link: url.toString() });
  } catch {
    return Response.json({ error: "Couldn't reach that link. Fill it in by hand." }, { status: 502 });
  }
}
