// Pay first: build the ad, pick an amount, PAY, then sign up or sign in. Payment is the priority.
// Actions:
//   image          { dataUrl }                                        -> uploads an ad picture
//   checkout       { token?, business_name, ad, zone, amount_cents }  -> saves the draft, returns a Stripe checkout link (no account needed)
//   paid           { starter_id, email, credit_cents, fee_cents, session } (x-mailer-key, from stripe-webhook) -> marks paid, emails a "finish" link
//   status         { resume_key }                                     -> paid? claimed? the email they paid with
//   claim_new      { resume_key, email, password }                    -> makes the account, attaches the ad and balance, emails "confirm your email"
//   claim_existing { resume_key } + Authorization (signed in)         -> attaches the ad and balance to their account
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mailer-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://usinit.com";
const ADDRESS = "Us In It, 330 S Second Ave, Minneapolis, MN 55401";
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const isEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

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

async function brevo(to: string, subject: string, inner: string) {
  const key = Deno.env.get("BREVO_API_KEY");
  if (!key) throw new Error("BREVO_API_KEY missing");
  const html = `<!doctype html><html><body style="margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111">
<div style="max-width:560px;margin:0 auto;padding:20px 16px;font-size:16px;line-height:1.55">
<p style="font-size:22px;font-weight:bold;margin:0 0 12px"><span style="color:#FF6A00">[</span> Us In It <span style="color:#FF6A00">]</span></p>
${inner}
<p>Jermaine, Us In It<br>909.220.9671</p>
<p style="margin-top:28px;font-size:12px;color:#777;border-top:1px solid #eee;padding-top:12px">You're getting this because you paid for an Us In It ad. ${esc(ADDRESS)}</p>
</div></body></html>`;
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: "Us In It", email: "team@usinit.com" }, replyTo: { email: "team@usinit.com", name: "Us In It" }, to: [{ email: to }], subject, htmlContent: html }),
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
const button = (href: string, label: string) => `<p style="margin:24px 0"><a href="${href}" style="background:#FF6A00;color:#111;font-weight:bold;text-decoration:none;padding:14px 22px;border-radius:10px;display:inline-block">${label}</a></p>`;

function cleanDraft(body: any) {
  const ad = body.ad ?? {}, zone = body.zone ?? {};
  const bizName = clip(body.business_name, 80);
  const isMsg = ad.ad_type === "message";
  const headline = clip(ad.headline, isMsg ? 150 : 60);
  const lat = Number(zone.lat), lng = Number(zone.lng), radius = Math.round(Number(zone.radius_m));
  if (!bizName) throw new Error("Add your business or band name.");
  if (!headline) throw new Error(isMsg ? "Pick a message or write your own." : "Your ad needs a headline.");
  const goodUrl = /^https?:\/\//i.test(ad.button_url ?? "") ? clip(ad.button_url, 500) : "";
  if (isMsg) {
    const signed = clip(ad.signed_by, 60);
    if (!signed) throw new Error("Add the name to sign your message with.");
    let mode = ["words", "sentence"].includes(ad.link_mode) ? ad.link_mode : "none";
    const words = mode === "words" ? clip(ad.link_text, 80) : "";
    if (mode !== "none" && !goodUrl) throw new Error("Your link must start with https://");
    if (mode === "words" && (!words || !headline.toLowerCase().includes(words.toLowerCase()))) throw new Error("The link words must be in your message.");
    if (!isFinite(lat) || !isFinite(lng)) throw new Error("Pick where your message shows on the map.");
    if (!(radius >= 23 && radius <= 50000)) throw new Error("That zone size isn't allowed.");
    return {
      business_name: bizName,
      ad: { ad_type: "message", headline, body: "", image_url: "", button_text: "", button_url: mode === "none" ? "" : goodUrl, signed_by: signed, link_mode: mode, link_text: words },
      zone: { name: clip(zone.name, 80) || bizName, lat, lng, radius_m: radius },
    };
  }
  if (!isFinite(lat) || !isFinite(lng)) throw new Error("Pick where your ad shows on the map.");
  if (!(radius >= 23 && radius <= 50000)) throw new Error("That zone size isn't allowed.");
  return {
    business_name: bizName,
    ad: { headline, body: clip(ad.body, 150), image_url: clip(ad.image_url, 500), button_text: clip(ad.button_text, 30), button_url: /^https?:\/\//i.test(ad.button_url ?? "") ? clip(ad.button_url, 500) : "" },
    zone: { name: clip(zone.name, 80) || bizName, lat, lng, radius_m: radius },
  };
}

// Put the paid ad and its balance on an account.
async function attach(db: any, st: any, uid: string) {
  const { data: lock } = await db.from("starter_signups").update({ claimed_at: new Date().toISOString(), user_id: uid }).eq("id", st.id).is("claimed_at", null).select("id");
  if (!lock?.length) throw new Error("This ad is already set up. Log in at usinit.com/advertise to see it.");
  try {
    const d = st.draft;
    let { data: adv } = await db.from("advertisers").select("id").eq("user_id", uid).maybeSingle();
    if (!adv) {
      const r = await db.from("advertisers").insert({ user_id: uid, business_name: d.business_name }).select("id").single();
      if (r.error) throw r.error; adv = r.data;
    }
    const { data: z, error: ze } = await db.from("advertising_zones").insert({ advertiser_id: adv.id, name: d.zone.name, lat: d.zone.lat, lng: d.zone.lng, radius_m: d.zone.radius_m }).select("id").single();
    if (ze) throw ze;
    const { data: a, error: ade } = await db.from("ads").insert({
      advertiser_id: adv.id, ad_type: d.ad.ad_type === "message" ? "message" : "standard", status: "pending", approved: false,
      ...(d.ad.ad_type === "message" ? { signed_by: d.ad.signed_by, link_mode: d.ad.link_mode || "none", link_text: d.ad.link_text || null } : {}),
      headline: d.ad.headline, body: d.ad.body || null, image_url: d.ad.image_url || null, button_text: d.ad.button_text || null, button_url: d.ad.button_url || null,
      zone_ids: [z.id], daily_budget_cents: Math.max(1000, Math.min(st.paid_cents || 1000, 100000)),
    }).select("id").single();
    if (ade) throw ade;
    const { error: te } = await db.from("advertiser_transactions").insert({ advertiser_id: adv.id, kind: "deposit", amount_cents: st.paid_cents, fee_cents: st.fee_cents ?? 0, stripe_session_id: st.stripe_session });
    if (!te) await db.rpc("credit_advertiser", { p_adv: adv.id, p_cents: st.paid_cents });
    await db.from("starter_signups").update({ advertiser_id: adv.id, ad_id: a.id }).eq("id", st.id);
    if (st.invite_token) await db.from("ad_invites").update({ user_id: uid, advertiser_id: adv.id, ad_id: a.id }).eq("token", st.invite_token);
  } catch (e) {
    await db.from("starter_signups").update({ claimed_at: null, user_id: null }).eq("id", st.id);
    throw e;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const byKey = async () => {
      const { data } = await db.from("starter_signups").select("*").eq("resume_key", String(body.resume_key ?? "")).maybeSingle();
      if (!data) throw Object.assign(new Error("We couldn't find your ad."), { status: 404 });
      return data;
    };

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

    if (action === "checkout") {
      const key = Deno.env.get("STRIPE_SECRET_KEY");
      if (!key) return json({ error: "Payments are not turned on yet." }, 503);
      let draft;
      try { draft = cleanDraft(body); } catch (e) { return json({ error: (e as Error).message }, 400); }
      const amt = Math.round(Number(body.amount_cents));
      if (!(amt >= 1000 && amt <= 1000000)) return json({ error: "Pick $10 or more." }, 400);
      let token: string | null = null;
      if (body.token) { const { data } = await db.from("ad_invites").select("token").eq("token", String(body.token)).maybeSingle(); token = data?.token ?? null; }
      const { data: st, error: se } = await db.from("starter_signups").insert({ invite_token: token, draft, amount_cents: amt, business_name: draft.business_name }).select("*").single();
      if (se) throw se;
      if (token) await db.from("ad_invites").update({ status: "started", started_at: new Date().toISOString() }).eq("token", token);
      const { data: rows } = await db.from("settings").select("key,value");
      const s: Record<string, any> = Object.fromEntries((rows ?? []).map((r: any) => [r.key, r.value]));
      const pct = Number(s.stripe_fee_pct ?? 2.9) / 100, fixed = Number(s.stripe_fee_fixed_cents ?? 30);
      const onTop = s.advertiser_fee_on_top !== false;
      const total = onTop ? Math.ceil((amt + fixed) / (1 - pct)) : amt;
      const fee = total - amt;
      const items: Record<string, unknown> = { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: amt, product_data: { name: `${draft.ad.ad_type === "message" ? "Us In It kind message" : "Us In It ad"}: ${draft.ad.headline}`.slice(0, 120) } } } };
      if (onTop && fee > 0) items[1] = { quantity: 1, price_data: { currency: "usd", unit_amount: fee, product_data: { name: "Card processing fee" } } };
      const session = {
        mode: "payment", line_items: items,
        metadata: { kind: "starter_ad", starter_id: st.id, credit_cents: amt, fee_cents: fee },
        success_url: `${SITE}/ad/done?resume=${st.resume_key}`,
        cancel_url: `${SITE}/ad${token ? `?t=${token}` : ""}`,
      };
      const r = await fetch("https://api.stripe.com/v1/checkout/sessions", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" }, body: form(session).join("&") });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error?.message || "Checkout failed.");
      return json({ ok: true, checkout_url: j.url, resume_key: st.resume_key });
    }

    if (action === "paid") {
      const { data: cfg } = await db.from("app_private_cfg").select("value").eq("key", "mailer_key").single();
      if (!cfg?.value || req.headers.get("x-mailer-key") !== cfg.value) return json({ error: "Not allowed." }, 403);
      const { data: st } = await db.from("starter_signups").select("*").eq("id", String(body.starter_id ?? "")).maybeSingle();
      if (!st) return json({ error: "not found" }, 404);
      if (st.paid_at) return json({ ok: true, already: true });
      const email = clip(body.email, 200).toLowerCase() || null;
      await db.from("starter_signups").update({ paid_at: new Date().toISOString(), paid_cents: Number(body.credit_cents), fee_cents: Number(body.fee_cents ?? 0), stripe_session: String(body.session ?? ""), email }).eq("id", st.id);
      if (st.invite_token) await db.from("ad_invites").update({ status: "paid", paid_at: new Date().toISOString() }).eq("token", st.invite_token);
      if (email) {
        await brevo(email, "One last step to start your ad",
          `<p>Thank you${st.business_name ? `, ${esc(st.business_name)}` : ""}! Your payment went through.</p><p>One last step: make your account or sign in so your ad can start and you can watch your scans.</p>${button(`${SITE}/ad/done?resume=${st.resume_key}`, "Finish my ad")}`).catch(() => {});
        await db.from("starter_signups").update({ finish_email_sent_at: new Date().toISOString() }).eq("id", st.id);
      }
      return json({ ok: true });
    }

    if (action === "status") {
      const st = await byKey();
      return json({ business_name: st.business_name, paid: !!st.paid_at, claimed: !!st.claimed_at, email: st.email ?? "", amount_cents: st.paid_cents ?? st.amount_cents, draft: st.draft });
    }

    if (action === "claim_new") {
      const st = await byKey();
      if (!st.paid_at) return json({ error: "We haven't received your payment yet. Give it a moment and try again." }, 400);
      const email = clip(body.email, 200).toLowerCase();
      const password = String(body.password ?? "");
      if (!isEmail(email)) return json({ error: "Enter a real email." }, 400);
      if (password.length < 8) return json({ error: "Your password needs at least 8 characters." }, 400);
      const { data: existingId } = await db.rpc("user_id_by_email", { p_email: email });
      if (existingId) return json({ error: "That email already has an account. Tap Sign in instead.", taken: true }, 409);
      const { data: cu, error: ce } = await db.auth.admin.createUser({ email, password, email_confirm: false, user_metadata: { role: "business", signup: "starter_ad" } });
      if (ce || !cu?.user) return json({ error: ce?.message ?? "Could not make the account." }, 400);
      try { await attach(db, st, cu.user.id); } catch (e) { await db.auth.admin.deleteUser(cu.user.id).catch(() => {}); throw e; }
      await db.from("starter_signups").update({ email }).eq("id", st.id);
      const { data: link } = await db.auth.admin.generateLink({ type: "magiclink", email, options: { redirectTo: `${SITE}/advertise` } });
      const action_link = (link as any)?.properties?.action_link;
      if (action_link) {
        await brevo(email, "Confirm your email to see your ad",
          `<p>Your account is ready and your ad is waiting for a quick review.</p><p>Tap below to confirm your email. This also logs you in so you can see your ad, your balance and your scans.</p>${button(action_link, "Confirm my email")}`).catch(() => {});
        await db.from("starter_signups").update({ confirm_sent_at: new Date().toISOString() }).eq("id", st.id);
      }
      return json({ ok: true });
    }

    if (action === "claim_existing") {
      const st = await byKey();
      if (!st.paid_at) return json({ error: "We haven't received your payment yet. Give it a moment and try again." }, 400);
      const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      const { data: u } = await user.auth.getUser();
      if (!u?.user) return json({ error: "Please sign in first." }, 401);
      await attach(db, st, u.user.id);
      return json({ ok: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: (e as Error)?.message ?? String(e) }, (e as any)?.status ?? 500);
  }
});
