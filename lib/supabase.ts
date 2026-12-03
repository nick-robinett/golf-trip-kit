import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

// Without the database values (a build before Supabase is connected) this points nowhere, so the
// site still builds and shows its starting details instead of crashing.
export const supabase = createClient(SUPABASE_URL || "http://127.0.0.1:9", SUPABASE_KEY || "not-set");
