// Makes a one-time sign-in link for the organizer without sending an email.
// Needs SUPABASE_SECRET_KEY in .env.secret.local (never deployed, never committed).
// Usage: node scripts/organizer-link.mjs you@example.com https://your-site.vercel.app
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function readEnv(file) {
  try {
    return Object.fromEntries(
      readFileSync(file, "utf8")
        .split(/\r?\n/)
        .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
        .filter(Boolean)
        .map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")])
    );
  } catch {
    return {};
  }
}

const env = { ...readEnv(".env.local"), ...readEnv(".env.secret.local") };
const email = process.argv[2];
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SECRET_KEY;

if (!email) throw new Error("Pass the organizer's email address.");
if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is missing from .env.local.");
if (!key) throw new Error("SUPABASE_SECRET_KEY is missing from .env.secret.local.");

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await admin.auth.admin.generateLink({
  type: "magiclink",
  email,
  options: { redirectTo: `${(process.argv[3] ?? "http://localhost:3000").replace(/\/$/, "")}/admin` },
});
if (error) throw new Error(error.message);
console.log(data.properties.action_link);
