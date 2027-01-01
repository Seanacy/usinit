import { createClient } from "npm:@supabase/supabase-js@2";

// Claim a starter code with a phone number and no email.
// Makes the login with a placeholder email (already confirmed), finishes the claim,
// Nobody is logged in: the holder signs in later with a texted link or by adding an email.
// Bot check: the page sends bc = { ms, hp } (time on the form, hidden box only bots fill).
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
    const b = await req.json();
    const bc = b?.bc;
    if (!bc || typeof bc !== "object") return json({ error: "Please refresh this page and try again." }, 400);
    if (String(bc.hp ?? "") !== "" || !(Number(bc.ms) >= 1500)) return json({ error: "Something went wrong. Try again." }, 400);
    const code = String(b.code ?? "").trim();
    const password = String(b.password ?? "");
    if (!/^[0-9]{4}$/.test(code)) return json({ error: "This code was not found." }, 400);
    if (password.length < 8) return json({ error: "Your password needs at least 8 characters." }, 400);
    const { data: s } = await admin.from("starter_codes").select("status").eq("code", code).maybeSingle();
    if (!s) return json({ error: "This code was not found." }, 404);
    if (s.status === "claimed") return json({ error: "This code is already claimed." }, 400);

    const email = `holder-${code}@noemail.usinit.com`;
    let userId: string | null = null;
    const made = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { pw_set: true, no_email: true, bot_check: "passed" } });
    if (made.error) {
      // A login for this code may exist from an earlier try that did not finish: reuse it.
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const u = list?.users?.find((x) => x.email === email);
      if (!u) return json({ error: made.error.message }, 400);
      userId = u.id;
      await admin.auth.admin.updateUserById(u.id, { password, user_metadata: { pw_set: true, no_email: true } });
    } else userId = made.data.user!.id;

    const { data: r, error } = await admin.rpc("claim_starter_phone", {
      p_code: code, p_user: userId, p_name: b.name ?? "", p_phone: b.phone ?? "",
      p_pay_method: b.pay || null, p_pay_handle: b.pay ? (b.handle ?? null) : null, p_agree: !!b.agree,
    });
    if (error) return json({ error: error.message }, 400);

    // Nobody is logged in here: the person claiming may be using someone else's phone.
    return json({ ok: true, code: r.code });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
