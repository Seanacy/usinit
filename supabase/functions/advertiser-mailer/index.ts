// Emails to advertisers: a monthly results report and a low ad money notice.
// Safety: the switch setting "advertiser_mailer_on" is OFF by default. While it is off, the scheduled run sends nothing.
// Admin "send_test" always works and only ever mails the admin who asked (never the advertiser).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mailer-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://usinit.com";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const money = (c: number) => "$" + (Math.round(c) / 100).toFixed(2);
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? " AM" : " PM"}`;
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function layout(inner: string) {
  return `<!doctype html><html><body style="margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111">
  <div style="max-width:560px;margin:0 auto;padding:20px 16px;font-size:16px;line-height:1.55">${inner}
    <p style="margin-top:24px">Jermaine, Us In It</p>
    <p style="margin-top:28px;font-size:12px;color:#777;border-top:1px solid #eee;padding-top:12px">
      You are getting this because you advertise with Us In It. Every number comes straight from our records.<br>
      Us In It · Many Ways Up LLC · Minneapolis, MN</p></div></body></html>`;
}

function monthly(r: any) {
  const best = [...r.by_hour].sort((a: any, b: any) => b.n - a.n)[0];
  const bestDay = [...r.by_weekday].sort((a: any, b: any) => b.n - a.n)[0];
  const zone = (r.by_zone as any[])[0];
  const lines = [
    `<b>${r.paid_scans}</b> real ${r.paid_scans === 1 ? "scan" : "scans"} of your ads`,
    `<b>${r.people}</b> different ${r.people === 1 ? "person" : "people"} who scanned`,
    `<b>${r.holders}</b> ${r.holders === 1 ? "unsheltered local" : "unsheltered locals"} you helped earn`,
    `You spent <b>${money(r.spent_cents)}</b>`,
  ];
  if (r.coupons_saved > 0) lines.push(`<b>${r.coupons_saved}</b> coupons saved, <b>${r.walk_ins}</b> used in your store`);
  const extra: string[] = [];
  if (best) extra.push(`Most scans came around <b>${hourLabel(best.hour)}</b>${bestDay ? `, mostly on <b>${DOW[bestDay.dow]}s</b>` : ""}.`);
  if (zone && zone.zone !== "Other") extra.push(`Your busiest area was <b>${esc(zone.zone)}</b>.`);
  const body = r.paid_scans === 0
    ? `<p>Your ads did not get a paid scan in the last 30 days. ${r.balance_cents < 50 ? "Your ad money is empty, so your ads are paused. " : ""}Add ad money or check your zones in your account and they will start again.</p>`
    : `<p>${lines.map((l) => "• " + l).join("<br>")}</p>${extra.length ? `<p>${extra.join(" ")}</p>` : ""}`;
  return {
    subject: `Your Us In It results for the last 30 days`,
    html: layout(`<p><b>${esc(r.advertiser)}</b>, here are your results from the last 30 days.</p>${body}
      <p>Ad money left: <b>${money(r.balance_cents)}</b> (about ${r.scans_left} scans).</p>
      <p><a href="${SITE}/advertise?tab=results" style="color:#c2410c">See all your results</a></p>`),
  };
}

function low(r: any) {
  return {
    subject: `Your Us In It ad money is running low`,
    html: layout(`<p><b>${esc(r.advertiser)}</b>, you have <b>${money(r.balance_cents)}</b> of ad money left, about <b>${r.scans_left}</b> scans.</p>
      <p>When it runs out your ads stop showing. Add money any time and they start again right away.</p>
      <p><a href="${SITE}/advertise?tab=money" style="color:#c2410c">Add ad money</a></p>`),
  };
}

async function send(to: string, subject: string, html: string) {
  const key = Deno.env.get("BREVO_API_KEY");
  if (!key) throw new Error("BREVO_API_KEY missing");
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Us In It", email: "team@usinit.com" }, replyTo: { email: "team@usinit.com", name: "Us In It" },
      to: [{ email: to }], subject, htmlContent: html,
      textContent: html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim(),
    }),
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));

    // Admin test: mails the admin only, never the advertiser.
    if (body.action === "send_test") {
      const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      const { data: isAdmin } = await userClient.rpc("is_admin");
      const { data: u } = await userClient.auth.getUser();
      if (isAdmin !== true || !u?.user?.email) return json({ error: "Admins only." }, 403);
      const { data: r } = await db.rpc("advertiser_report_for", { p_adv: body.advertiser_id, p_days: 30 });
      if (!r) return json({ error: "Advertiser not found." }, 404);
      const m = body.kind === "low" ? low(r) : monthly(r);
      await send(u.user.email, "[TEST] " + m.subject, m.html);
      return json({ ok: true, to: u.user.email });
    }

    // Scheduled run
    const { data: cfg } = await db.from("app_private_cfg").select("value").eq("key", "mailer_key").single();
    if (!cfg?.value || req.headers.get("x-mailer-key") !== cfg.value) return json({ error: "Not allowed." }, 403);
    const { data: sw } = await db.from("settings").select("value").eq("key", "advertiser_mailer_on").maybeSingle();
    if (sw?.value !== true) return json({ ok: true, skipped: "switch is off" });

    const chicago = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Chicago" }));
    const ym = `${chicago.getFullYear()}-${String(chicago.getMonth() + 1).padStart(2, "0")}`;
    const doy = Math.floor((chicago.getTime() - new Date(chicago.getFullYear(), 0, 0).getTime()) / 86400000);
    const lowPeriod = `${chicago.getFullYear()}-${Math.floor(doy / 14)}`;
    const { data: advs } = await db.from("advertisers").select("id,user_id").eq("status", "approved");
    let monthlySent = 0, lowSent = 0;
    for (const a of advs ?? []) {
      const { data: au } = await db.auth.admin.getUserById(a.user_id);
      const to = au?.user?.email;
      if (!to) continue;
      const { data: r } = await db.rpc("advertiser_report_for", { p_adv: a.id, p_days: 30 });
      if (!r) continue;
      const hasAds = (r.paid_scans > 0) || (r.balance_cents > 0);
      if (chicago.getDate() <= 5 && hasAds) {
        const { data: claim } = await db.from("advertiser_emails_sent").insert({ advertiser_id: a.id, kind: "monthly", period: ym }).select("id");
        if (claim?.length) { try { const m = monthly(r); await send(to, m.subject, m.html); monthlySent++; } catch (_e) { await db.from("advertiser_emails_sent").delete().eq("id", claim[0].id); } }
      }
      if (r.paid_scans > 0 && r.scans_left < 20) {
        const { data: claim } = await db.from("advertiser_emails_sent").insert({ advertiser_id: a.id, kind: "low", period: lowPeriod }).select("id");
        if (claim?.length) { try { const m = low(r); await send(to, m.subject, m.html); lowSent++; } catch (_e) { await db.from("advertiser_emails_sent").delete().eq("id", claim[0].id); } }
      }
    }
    return json({ ok: true, monthlySent, lowSent });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
