import { supabase } from "@/lib/supabase";
import { TRIP_SLUG, getPasscode, getToken, setToken, type Me, type Viewer } from "@/lib/board";

// The signed-in organizer's linked golfer id, or null when this device isn't the organizer (or isn't linked yet).
async function organizerGolferId(): Promise<string | null | false> {
  const { data: session } = await supabase.auth.getSession();
  if (!session.session) return false;
  const { data: admin } = await supabase.rpc("is_admin");
  if (admin !== true) return false;
  const { data: gid } = await supabase.rpc("admin_me");
  return (gid as string | null) ?? null;
}

// The organizer is also a golfer on the trip. Once their sign-in is linked to their golfer, this device
// keeps that golfer's invite token too, so everything a golfer does (suggestions, deposits, the home page)
// works for them without claiming their own spot. Returns true when it saved a token.
export async function adoptOrganizerToken(): Promise<boolean> {
  if (getToken()) return false;
  const gid = await organizerGolferId();
  if (!gid) return false;
  const { data } = await supabase.from("golfers").select("token").eq("id", gid).maybeSingle();
  if (!data?.token) return false;
  setToken(data.token as string);
  return true;
}

// The signed-in organizer comes first (with their linked golfer, if any), so they keep organizer powers
// like editing anyone's profile; otherwise a golfer by their saved token.
export async function loadViewer(): Promise<Viewer> {
  const gid = await organizerGolferId();
  if (gid !== false) {
    if (!gid) return { kind: "organizer", me: null };
    await adoptOrganizerToken();
    const { data: me } = await supabase.rpc("admin_get_golfer", { p_golfer_id: gid });
    return { kind: "organizer", me: (me as Me) ?? null };
  }
  const token = getToken();
  if (token) {
    const { data } = await supabase.rpc("get_me", { p_slug: TRIP_SLUG, p_token: token, p_passcode: getPasscode() });
    if (data) return { kind: "golfer", me: data as Me };
  }
  return { kind: "none" };
}
