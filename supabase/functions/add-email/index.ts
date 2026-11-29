import { createClient } from "npm:@supabase/supabase-js@2";

// A holder who signed up with a phone only adds a real email to their own login.
// Only works for logins that still have the placeholder @noemail.usinit.com address.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await admin.auth.getUser(token);
    const user = who?.user;
    if (!user) return json({ error: "Log in first." }, 401);
    if (!String(user.email ?? "").endsWith("@noemail.usinit.com")) return json({ error: "Your account already has an email." }, 400);
    const { email } = await req.json();
    const e = String(email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || e.endsWith("@noemail.usinit.com")) return json({ error: "Type a real email address." }, 400);
    const { error } = await admin.auth.admin.updateUserById(user.id, { email: e, email_confirm: true, user_metadata: { ...(user.user_metadata ?? {}), no_email: false } });
    if (error) return json({ error: /already|registered|exists/i.test(error.message) ? "That email is already used by another account." : error.message }, 400);
    return json({ ok: true, email: e });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
