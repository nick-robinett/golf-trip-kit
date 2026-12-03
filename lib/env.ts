// The Supabase address and public key, under whichever name they were saved.
// The one-click deploy (Vercel's Supabase integration) saves NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// older projects use NEXT_PUBLIC_SUPABASE_ANON_KEY; a hand setup may use NEXT_PUBLIC_SUPABASE_KEY.
// Each name is written out in full so Next.js can put the value into the browser code.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";
