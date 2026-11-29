import { createClient } from "npm:@supabase/supabase-js@2";

// Log in with a phone number + password. Finds the holder login(s) tied to that phone,
// tries the password on each, and returns the session for the one that matches.
// Locks a phone number for 15 minutes after 5 wrong tries. Same answer for "no account" and "wrong password".
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const NOPE = "That phone number and password don't match. Check them and try again.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { phone, password } = await req.json();
    const pw = String(password ?? "");
    const { data: look } = await admin.rpc("phone_login_lookup", { p_phone: String(phone ?? "") });
    if (!look?.ok) return json({ error: "Type the 10-digit phone number on your account." }, 400);
    if (look.locked) return json({ error: "Too many wrong tries. Wait 15 minutes, or tap \"Text me a sign-in link\"." }, 429);
    if (pw.length < 1) return json({ error: NOPE }, 400);
    for (const uid of (look.users ?? []) as string[]) {
      const { data: u } = await admin.auth.admin.getUserById(uid);
      const email = u?.user?.email;
      if (!email) continue;
      const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
      const { data: s, error } = await client.auth.signInWithPassword({ email, password: pw });
      if (!error && s?.session) {
        await admin.rpc("phone_login_record", { p_phone: look.phone, p_ok: true });
        return json({ ok: true, access_token: s.session.access_token, refresh_token: s.session.refresh_token });
      }
    }
    await admin.rpc("phone_login_record", { p_phone: look.phone, p_ok: false });
    return json({ error: NOPE }, 400);
  } catch (_e) {
    return json({ error: "Something went wrong. Try again." }, 500);
  }
});
