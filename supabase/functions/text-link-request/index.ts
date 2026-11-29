import { createClient } from "npm:@supabase/supabase-js@2";

// "Text me a sign-in link": a holder types the phone number on their account.
// We record the request for Admin and email team@usinit.com, so the admin can text a one-time link
// from their own phone. The answer never says whether the number has an account.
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
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { phone } = await req.json();
    const { data: r, error } = await db.rpc("log_signin_request", { p_phone: String(phone ?? "") });
    if (error) return json({ error: "Something went wrong. Try again." }, 500);
    if (!r?.ok) return json({ error: r?.error ?? "Type a 10-digit phone number." }, 400);
    if (r.found && !r.recent) {
      const key = Deno.env.get("BREVO_API_KEY");
      if (key) {
        await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            sender: { name: "Us In It", email: "team@usinit.com" },
            to: [{ email: "team@usinit.com" }],
            subject: `Sign-in link request: holder #${r.code}`,
            textContent: `Holder #${r.code} asked for a sign-in link by text.\n\nOpen usinit.com/admin. At the top, under "Sign-in link requests", tap "Make link and text it", then send the text from your phone.`,
          }),
        }).catch(() => {});
      }
    }
    return json({ ok: true });
  } catch (_e) {
    return json({ error: "Something went wrong. Try again." }, 500);
  }
});
