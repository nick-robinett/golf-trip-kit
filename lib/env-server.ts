// Server-only: the Supabase secret key, which can create logins. Vercel's Supabase integration saves it as
// SUPABASE_SECRET_KEY (older projects: SUPABASE_SERVICE_ROLE_KEY). Never import this from a page.
export const SUPABASE_SECRET = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
