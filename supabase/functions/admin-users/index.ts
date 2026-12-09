// Admin tools for data only (test) accounts.
// create { email, first_name }      admin or mailer key: makes a confirmed login (no password) + an active, data only holder.
// set_password { email, password }  admin only (signed in): the admin types the password in the Admin page.
// attach_code { email, code }       admin or mailer key: puts a starter code on that data only holder.
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mailer-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: isAdmin } = await user.rpc("is_admin");
    let byKey = false;
    const mk = req.headers.get("x-mailer-key");
    if (mk) { const { data: cfg } = await db.from("app_private_cfg").select("value").eq("key", "mailer_key").single(); byKey = !!cfg?.value && mk === cfg.value; }
    const body = await req.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    const holderFor = async () => {
      const { data: uid } = await db.rpc("user_id_by_email", { p_email: email });
      if (!uid) throw new Error("No account with that email.");
      const { data: h } = await db.from("holders").select("*").eq("user_id", uid).maybeSingle();
      if (!h) throw new Error("That account has no holder profile.");
      if (!h.data_only) throw new Error("Only data only accounts can be changed here.");
      return { uid, h };
    };

    if (body.action === "set_password") {
      if (isAdmin !== true) return json({ error: "Admins only." }, 403);
      const pw = String(body.password ?? "");
      if (pw.length < 6) return json({ error: "Passwords need at least 6 characters." }, 400);
      const { uid } = await holderFor();
      const { error } = await db.auth.admin.updateUserById(uid, { password: pw });
      if (error) throw error;
      return json({ ok: true });
    }
    if (isAdmin !== true && !byKey) return json({ error: "Admins only." }, 403);

    if (body.action === "create") {
      if (!/^data\d+@usinit\.com$/.test(email)) return json({ error: "Data accounts use dataN@usinit.com." }, 400);
      const { data: existing } = await db.rpc("user_id_by_email", { p_email: email });
      let uid = existing as string | null;
      if (!uid) {
        const { data: cu, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { role: "holder", data_only: true } });
        if (error) throw error; uid = cu.user!.id;
      }
      const { data: h } = await db.from("holders").select("id").eq("user_id", uid).maybeSingle();
      if (!h) {
        const { error } = await db.from("holders").insert({ user_id: uid, first_name: String(body.first_name || email.split("@")[0]), status: "active", data_only: true, agreement_accepted_at: new Date().toISOString(), approved_at: new Date().toISOString(), show_name: false });
        if (error) throw error;
      } else await db.from("holders").update({ data_only: true, status: "active" }).eq("id", h.id);
      return json({ ok: true, email });
    }

    if (body.action === "attach_code") {
      const code = String(body.code ?? "").trim().toUpperCase();
      const { h } = await holderFor();
      const { data: sc } = await db.from("starter_codes").select("*").eq("code", code).maybeSingle();
      const { data: taken } = await db.from("holders").select("id").eq("holder_code", code).maybeSingle();
      if (taken && taken.id !== h.id) return json({ error: "That code already belongs to someone." }, 400);
      if (sc && !["open", "reserved"].includes(sc.status)) return json({ error: `That starter code is ${sc.status}.` }, 400);
      if (!sc && !taken) return json({ error: "That code isn't a starter code." }, 400);
      const { error } = await db.from("holders").update({ holder_code: code }).eq("id", h.id);
      if (error) throw error;
      if (sc) await db.from("starter_codes").update({ status: "claimed", claimed_holder: h.id, claimed_at: new Date().toISOString() }).eq("code", code);
      return json({ ok: true, code });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: (e as Error)?.message ?? String(e) }, 500);
  }
});
