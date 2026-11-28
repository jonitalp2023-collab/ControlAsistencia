import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://psyxqjtufcokpolsfkps.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_wXT97nh-FwYupFzAa5BLIA__LdzFEMs";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false
  }
});

export async function adminRequest(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke("admin-api", {
    body: { action, ...payload }
  });
  if (error) {
    const details = error.context?.json ? await error.context.json().catch(() => null) : null;
    throw new Error(details?.error || error.message || "No se pudo completar la operación.");
  }
  if (data?.error) throw new Error(data.error);
  return data;
}