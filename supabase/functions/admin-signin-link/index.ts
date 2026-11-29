import { createClient } from "npm:@supabase/supabase-js@2";

// Admin only: make a one-time sign-in link for a holder, to text to them from the admin's own phone.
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
    const auth = req.headers.get("Authorization") ?? "";
    const asCaller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: isAdmin } = await asCaller.rpc("is_admin");
    if (isAdmin !== true) return json({ error: "Admins only." }, 403);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { holder_id } = await req.json();
    const { data: h } = await admin.from("holders").select("id,user_id,holder_code,answers").eq("id", holder_id).maybeSingle();
    if (!h?.user_id) return json({ error: "That holder has no login." }, 404);
    const { data: u } = await admin.auth.admin.getUserById(h.user_id);
    const email = u?.user?.email;
    if (!email) return json({ error: "That holder has no login." }, 404);
    const site = Deno.env.get("SITE_URL") || "https://usinit.com";
    const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email, options: { redirectTo: `${site}/holder` } });
    if (error) return json({ error: error.message }, 400);
    await admin.from("account_activity_log").insert({ actor: null, holder_id: h.id, action: "admin_signin_link" });
    return json({ ok: true, url: link.properties.action_link, phone: h.answers?.phone ?? null, code: h.holder_code });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
