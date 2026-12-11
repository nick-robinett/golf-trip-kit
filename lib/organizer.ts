// Puts the organizer on the trip as a golfer, so they don't have to "join their own trip" after setting it up.
// Runs once, after they save their name in setup: it adds them (status "in") the same way /welcome would,
// remembers them on this device, and links that golfer to their organizer login. Quietly does nothing if
// they're already linked; never blocks setup if it can't (they can still join at /welcome).
import { supabase } from "@/lib/supabase";
import { TRIP_SLUG, getPasscode, getToken, setToken } from "@/lib/board";

export async function joinAsOrganizer(name: string): Promise<void> {
  try {
    const { data: linked } = await supabase.rpc("admin_me");
    if (linked) return;
    const passcode = getPasscode();
    let token = getToken();
    if (!token) {
      const { data, error } = await supabase.rpc("submit_response", {
        p_slug: TRIP_SLUG, p_token: null, p_name: name, p_status: "in", p_answers: {}, p_passcode: passcode,
      });
      if (error || !data) return;
      token = data as string;
      setToken(token);
    }
    const { data: me } = await supabase.rpc("get_me", { p_slug: TRIP_SLUG, p_token: token, p_passcode: passcode });
    const id = (me as { id?: string } | null)?.id;
    if (id) await supabase.rpc("set_admin_golfer", { p_golfer_id: id });
  } catch {
    // Not worth stopping setup over: /welcome still works.
  }
}
