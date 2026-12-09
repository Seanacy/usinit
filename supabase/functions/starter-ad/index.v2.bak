// "Sign up backwards": build the ad first, then make the account, then pay, then confirm email.
// Actions:
//   image   { dataUrl }                                   -> uploads an ad picture, returns its link
//   start   { token?, business_name, email, password, ad, zone, amount_cents } -> makes account + ad (pending) + Stripe checkout
//   pay     { resume_key, amount_cents }                   -> new Stripe checkout for a started signup
//   confirm { starter_id }  (x-mailer-key, from stripe-webhook) -> emails the "confirm your email" link after payment
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mailer-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://usinit.com";
const ADDRESS = "Us In It, 330 S Second Ave, Minneapolis, MN 55401";
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function form(obj: Record<string, unknown>, prefix = ""): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") out.push(...form(v as Record<string, unknown>, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

async function checkout(db: any, st: { id: string; advertiser_id: string; email: string; resume_key: string; invite_token: string | null }, amt: number) {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new Error("Payments are not turned on yet.");
  if (!(amt >= 1000 && amt <= 1000000)) throw new Error("Pick between $10 and $10,000.");
  const { data: rows } = await db.from("settings").select("key,value");
  const s: Record<string, any> = Object.fromEntries((rows ?? []).map((r: any) => [r.key, r.value]));
  const pct = Number(s.stripe_fee_pct ?? 2.9) / 100, fixed = Number(s.stripe_fee_fixed_cents ?? 30);
  const onTop = s.advertiser_fee_on_top !== false;
  const total = onTop ? Math.ceil((amt + fixed) / (1 - pct)) : amt;
  const fee = total - amt;
  const items: Record<string, unknown> = { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: amt, product_data: { name: "Us In It ad balance" } } } };
  if (onTop && fee > 0) items[1] = { quantity: 1, price_data: { currency: "usd", unit_amount: fee, product_data: { name: "Card processing fee" } } };
  const back = `${SITE}/start-ad?resume=${st.resume_key}${st.invite_token ? `&t=${st.invite_token}` : ""}`;
  const session = {
    mode: "payment", line_items: items, customer_email: st.email,
    metadata: { kind: "ad_deposit", advertiser_id: st.advertiser_id, credit_cents: amt, fee_cents: fee, starter_id: st.id },
    success_url: `${SITE}/start-ad/done?resume=${st.resume_key}`,
    cancel_url: back,
  };
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" }, body: form(session).join("&"),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message || "Checkout failed.");
  return j.url as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === "image") {
      const m = /^data:(image\/(png|jpeg|webp));base64,(.+)$/.exec(body.dataUrl || "");
      if (!m) return json({ error: "Pick a JPG, PNG or WEBP picture." }, 400);
      const bytes = Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0));
      if (bytes.length > 5_000_000) return json({ error: "That picture is too big. Try one under 5 MB." }, 400);
      const name = `ads/${crypto.randomUUID()}.${m[2] === "jpeg" ? "jpg" : m[2]}`;
      const { error } = await db.storage.from("mockups").upload(name, bytes, { contentType: m[1] });
      if (error) throw error;
      return json({ url: `${url}/storage/v1/object/public/mockups/${name}` });
    }

    if (action === "check_email") {
      const email = clip(body.email, 200).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ exists: false });
      const { data: uid } = await db.rpc("user_id_by_email", { p_email: email });
      return json({ exists: !!uid });
    }

    if (action === "start") {
      const email = clip(body.email, 200).toLowerCase();
      const password = String(body.password ?? "");
      const bizName = clip(body.business_name, 80);
      const ad = body.ad ?? {}, zone = body.zone ?? {};
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a real email." }, 400);
      const { data: existingId } = await db.rpc("user_id_by_email", { p_email: email });
      if (!existingId && password.length < 8) return json({ error: "Your password needs at least 8 characters." }, 400);
      if (!bizName) return json({ error: "Add your business or band name." }, 400);
      const headline = clip(ad.headline, 60);
      if (!headline) return json({ error: "Your ad needs a headline." }, 400);
      const lat = Number(zone.lat), lng = Number(zone.lng), radius = Math.round(Number(zone.radius_m));
      if (!isFinite(lat) || !isFinite(lng)) return json({ error: "Pick where your ad shows on the map." }, 400);
      if (!(radius >= 23 && radius <= 50000)) return json({ error: "Your zone size isn't allowed. Make it bigger than 75 ft or smaller than 30 miles." }, 400);
      let invite: any = null;
      if (body.token) {
        const { data } = await db.from("ad_invites").select("*").eq("token", String(body.token)).maybeSingle();
        invite = data;
      }

      // 1) Account. New email: make it now (email confirmed after payment). Existing account: use it; they sign in after paying.
      let uid: string;
      const made = !existingId;
      if (existingId) uid = existingId as string;
      else {
        const { data: cu, error: ce } = await db.auth.admin.createUser({ email, password, email_confirm: false, user_metadata: { role: "business", signup: "starter_ad" } });
        if (ce || !cu?.user) return json({ error: ce?.message ?? "Could not make the account." }, 400);
        uid = cu.user.id;
      }
      try {
        // 2) Business, zone and ad (ad waits for Us In It approval and payment)
        let adv: any = null;
        if (!made) { const { data } = await db.from("advertisers").select("id").eq("user_id", uid).maybeSingle(); adv = data; }
        if (!adv) {
          const { data, error: ae } = await db.from("advertisers").insert({ user_id: uid, business_name: bizName, contact_name: clip(body.contact_name, 80) || null }).select("id").single();
          if (ae) throw ae; adv = data;
        }
        const { data: z, error: ze } = await db.from("advertising_zones").insert({ advertiser_id: adv.id, name: clip(zone.name, 80) || bizName, lat, lng, radius_m: radius }).select("id").single();
        if (ze) throw ze;
        const amt = Math.round(Number(body.amount_cents));
        const { data: a, error: ade } = await db.from("ads").insert({
          advertiser_id: adv.id, ad_type: "standard", status: "pending", approved: false,
          headline, body: clip(ad.body, 150) || null, image_url: clip(ad.image_url, 500) || null,
          button_text: clip(ad.button_text, 30) || null, button_url: /^https?:\/\//i.test(ad.button_url ?? "") ? clip(ad.button_url, 500) : null,
          zone_ids: [z.id], daily_budget_cents: Math.max(1000, Math.min(amt || 1000, 100000)),
        }).select("id").single();
        if (ade) throw ade;
        const { data: st, error: se } = await db.from("starter_signups").insert({ invite_token: invite?.token ?? null, user_id: uid, advertiser_id: adv.id, ad_id: a.id, email, business_name: bizName, existing_account: !made }).select("*").single();
        if (se) throw se;
        if (invite) await db.from("ad_invites").update({ status: "started", started_at: new Date().toISOString(), user_id: uid, advertiser_id: adv.id, ad_id: a.id }).eq("token", invite.token);
        // 3) Payment
        const checkoutUrl = await checkout(db, st, amt);
        return json({ ok: true, checkout_url: checkoutUrl, resume_key: st.resume_key });
      } catch (e) {
        // Undo a half-made NEW account so they can try again with the same email. Never touch an existing account.
        if (made) {
          await db.from("advertisers").delete().eq("user_id", uid);
          await db.auth.admin.deleteUser(uid).catch(() => {});
        }
        throw e;
      }
    }

    if (action === "pay") {
      const { data: st } = await db.from("starter_signups").select("*").eq("resume_key", String(body.resume_key ?? "")).maybeSingle();
      if (!st) return json({ error: "We couldn't find your ad. Start again at usinit.com/start-ad." }, 404);
      if (st.paid_at) return json({ error: "This ad is already paid. Check your email to confirm your account." }, 400);
      return json({ ok: true, checkout_url: await checkout(db, st, Math.round(Number(body.amount_cents))) });
    }

    if (action === "status") {
      const { data: st } = await db.from("starter_signups").select("email,business_name,paid_at,confirm_sent_at,ad_id,existing_account").eq("resume_key", String(body.resume_key ?? "")).maybeSingle();
      if (!st) return json({ error: "not found" }, 404);
      const { data: a } = await db.from("ads").select("headline,body,image_url,button_text").eq("id", st.ad_id).maybeSingle();
      const at = st.email.indexOf("@");
      return json({ business_name: st.business_name, email_hint: st.email.slice(0, 2) + "•••" + st.email.slice(at), paid: !!st.paid_at, confirm_sent: !!st.confirm_sent_at, existing: !!st.existing_account, ad: a });
    }

    if (action === "confirm") {
      const { data: cfg } = await db.from("app_private_cfg").select("value").eq("key", "mailer_key").single();
      if (!cfg?.value || req.headers.get("x-mailer-key") !== cfg.value) return json({ error: "Not allowed." }, 403);
      const { data: st } = await db.from("starter_signups").select("*").eq("id", String(body.starter_id ?? "")).maybeSingle();
      if (!st) return json({ error: "not found" }, 404);
      const now = new Date().toISOString();
      if (!st.paid_at) await db.from("starter_signups").update({ paid_at: now }).eq("id", st.id);
      if (st.invite_token) await db.from("ad_invites").update({ status: "paid", paid_at: now }).eq("token", st.invite_token);
      if (st.confirm_sent_at) return json({ ok: true, already: true });
      const { data: link, error: le } = await db.auth.admin.generateLink({ type: "magiclink", email: st.email, options: { redirectTo: `${SITE}/advertise` } });
      if (le) throw le;
      const brevo = Deno.env.get("BREVO_API_KEY");
      if (!brevo) throw new Error("BREVO_API_KEY missing");
      const action_link = (link as any)?.properties?.action_link;
      const html = `<!doctype html><html><body style="margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111">
<div style="max-width:560px;margin:0 auto;padding:20px 16px;font-size:16px;line-height:1.55">
<p style="font-size:22px;font-weight:bold;margin:0 0 12px"><span style="color:#FF6A00">[</span> Us In It <span style="color:#FF6A00">]</span></p>
<p>Thank you${st.business_name ? `, ${esc(st.business_name)}` : ""}! Your payment went through and your ad is waiting for a quick review.</p>
<p>${st.existing_account ? "Tap below to sign in and see your new ad, your balance and your scans." : "Tap below to confirm your email. This also logs you in so you can see your ad, your balance and your scans."}</p>
<p style="margin:24px 0"><a href="${action_link}" style="background:#FF6A00;color:#111;font-weight:bold;text-decoration:none;padding:14px 22px;border-radius:10px;display:inline-block">${st.existing_account ? "Sign in to see my ad" : "Confirm my email"}</a></p>
<p>Jermaine, Us In It<br>909.220.9671</p>
<p style="margin-top:28px;font-size:12px;color:#777;border-top:1px solid #eee;padding-top:12px">You're getting this because you paid for an Us In It ad. ${esc(ADDRESS)}</p>
</div></body></html>`;
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", headers: { "api-key": brevo, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ sender: { name: "Us In It", email: "team@usinit.com" }, replyTo: { email: "team@usinit.com", name: "Us In It" }, to: [{ email: st.email }], subject: st.existing_account ? "Sign in to see your new ad" : "Confirm your email to see your ad", htmlContent: html }),
      });
      if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
      await db.from("starter_signups").update({ confirm_sent_at: now }).eq("id", st.id);
      return json({ ok: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: (e as Error)?.message ?? String(e) }, 500);
  }
});
