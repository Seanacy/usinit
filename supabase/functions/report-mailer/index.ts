// Local Impact Report (free, every two weeks). Sends only to people who opted in.
// Flow: cron "run" (every 15 min, x-mailer-key) -> sends the welcome email to new sign ups, and makes a DRAFT
// issue when one is due (then emails the admins that it is ready). Nothing goes to readers until an admin taps
// Approve in Admin. Admin "send_test" mails the draft to the admin only. Admin "send" mails the approved issue.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mailer-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const SITE = "https://usinit.com";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const day = (d: Date) => d.toISOString().slice(0, 10);

// Rounded but real. Under 20 is exact. Above that, round down to a clean number and say "more than".
function rough(n: number): string {
  n = Math.max(0, Math.floor(n || 0));
  if (n < 20) return String(n);
  const step = n < 100 ? 10 : n < 1000 ? 50 : 100;
  return "more than " + (Math.floor(n / step) * step).toLocaleString("en-US");
}
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const CTA: Record<string, { text: string; label: string; href: string }> = {
  business: { text: "Want people in your area to see your business and help unsheltered locals at the same time?", label: "Run an ad with Us In It", href: `${SITE}/advertise` },
  resident: { text: "Curious what a scan looks like? Next time you see someone holding an Us In It code, scan it. It takes a few seconds and costs you nothing.", label: "See how a scan works", href: `${SITE}/how` },
  nonprofit: { text: "Want to see this grow with a partner at your side?", label: "Become a partner or supporter", href: `${SITE}/support` },
  other: { text: "Want to be part of it?", label: "See how Us In It works", href: `${SITE}/how` },
};

function layout(inner: string, footerAddress: string) {
  return `<!doctype html><html><body style="margin:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111">
  <div style="max-width:560px;margin:0 auto;padding:20px 16px;font-size:16px;line-height:1.55">
    ${inner}
    <p style="margin-top:24px">Jermaine, Us In It</p>
    <p style="margin-top:28px;font-size:12px;color:#777;border-top:1px solid #eee;padding-top:12px">
      You are getting this because you asked for the Us In It Local Impact Report.<br>
      <a href="{{UNSUB}}" style="color:#777">Unsubscribe</a><br>
      Us In It · Many Ways Up LLC${footerAddress ? " · " + esc(footerAddress) : " · Minneapolis, MN"}
    </p>
  </div></body></html>`;
}

function numbersBlock(s: any) {
  const paidTotal = Number(s.paid_total), practiceTotal = Number(s.practice_total);
  const scanners = Number(s.scanners_total), areas = Number(s.areas), holders = Number(s.holders);
  const lines: string[] = [];
  lines.push(`<b>${rough(paidTotal)}</b> paid ${plural(paidTotal, "scan", "scans")} so far, paid to people holding codes on the street`);
  lines.push(`<b>${rough(scanners)}</b> ${plural(scanners, "person", "different people")} who scanned`);
  lines.push(`<b>${rough(holders)}</b> ${plural(holders, "code holder", "code holders")} earning${areas > 0 ? ` in <b>${rough(areas)}</b> ${plural(areas, "area", "areas")} of Minneapolis` : " in Minneapolis"}`);
  if (practiceTotal > 0) lines.push(`<b>${rough(practiceTotal)}</b> more scans that were not paid (practice and awareness scans, counted separately so the paid numbers stay honest)`);
  return `<p>${lines.map((l) => "• " + l).join("<br>")}</p>`;
}

function periodLine(s: any) {
  const p = Number(s.paid_period), f = Number(s.fund_paid_period), a = Number(s.advertiser_paid_period), pr = Number(s.practice_period);
  if (p === 0 && pr === 0) return `<p>It was a quiet two weeks. No new scans yet. We are building, one corner at a time.</p>`;
  const parts: string[] = [];
  parts.push(`In the last two weeks there ${p === 1 ? "was" : "were"} <b>${rough(p)}</b> paid ${plural(p, "scan", "scans")}`);
  const src: string[] = [];
  if (f > 0) src.push(`${rough(f)} paid from the Community Fund`);
  if (a > 0) src.push(`${rough(a)} paid by local advertisers`);
  return `<p>${parts[0]}${src.length ? " (" + src.join(", ") + ")" : ""}${pr > 0 ? `, plus ${rough(pr)} not paid` : ""}.</p>`;
}

const benefit = `<p><b>What this does for locals:</b><br>
• <b>Residents</b> see a simple, safe way to help unsheltered neighbors without handing over cash.<br>
• <b>Earners</b> get paid for every real scan of their code, with no strings.<br>
• <b>Local businesses</b> put their name in front of nearby people and fund the pay at the same time.</p>`;

function buildIssue(s: any, from: string, to: string) {
  const subject = `Local Impact Report: ${new Date(from + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })} to ${new Date(to + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
  const inner = `<p><b>Us In It Local Impact Report</b></p>
    ${periodLine(s)}
    <p><b>Where we are so far</b></p>${numbersBlock(s)}
    ${benefit}
    <p>{{CTA}}</p>
    <p>Numbers are rounded down. Every count comes straight from our system.</p>`;
  return { subject, html: layout(inner, s.footer_address || "") };
}

function personalize(html: string, kind: string | null, token: string) {
  const c = CTA[kind ?? "other"] ?? CTA.other;
  return html.replace("{{CTA}}", `${esc(c.text)}<br><a href="${c.href}" style="color:#c2410c">${esc(c.label)}</a>`)
    .replaceAll("{{UNSUB}}", `${SITE}/unsubscribe?r=${token}`);
}

function welcomeEmail(s: any, kind: string | null, token: string) {
  const inner = `<p>Thanks for signing up.</p>
    <p><b>What Us In It is:</b> unsheltered locals hold a QR code. When someone scans it, the holder gets paid. Local advertisers and our Community Fund cover the pay. The scanner pays nothing.</p>
    <p><b>Where we are so far</b></p>${numbersBlock(s)}
    <p>Every two weeks you will get a short report like this with fresh numbers. Nothing else. No spam.</p>
    <p>{{CTA}}</p>
    <p><a href="${SITE}/how" style="color:#c2410c">See how it works</a></p>`;
  const f = layout(inner, s.footer_address || "");
  return { subject: "Welcome to the Us In It Local Impact Report", html: personalize(f, kind, token) };
}

async function send(to: string, subject: string, html: string, unsubUrl: string) {
  const key = Deno.env.get("BREVO_API_KEY");
  if (!key) throw new Error("BREVO_API_KEY missing");
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Us In It", email: "team@usinit.com" },
      replyTo: { email: "team@usinit.com", name: "Us In It" },
      to: [{ email: to }], subject, htmlContent: html,
      textContent: html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/gi, "$2: $1").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim(),
      headers: { "List-Unsubscribe": `<${unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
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
    const today = new Date();
    const to = day(new Date(today.getTime() - 86400000));
    const from = day(new Date(today.getTime() - 14 * 86400000));

    // ---------- Admin actions ----------
    if (body.action === "send_test" || body.action === "send") {
      const auth = req.headers.get("Authorization") ?? "";
      const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
      const { data: isAdmin } = await userClient.rpc("is_admin");
      const { data: u } = await userClient.auth.getUser();
      if (isAdmin !== true || !u?.user?.email) return json({ error: "Admins only." }, 403);
      const { data: issue } = await db.from("report_issues").select("*").eq("id", body.id).single();
      if (!issue) return json({ error: "Issue not found." }, 404);

      if (body.action === "send_test") {
        await send(u.user.email, "[TEST] " + issue.subject, personalize(issue.html, "business", "00000000-0000-0000-0000-000000000000"), `${SITE}/unsubscribe`);
        return json({ ok: true, to: u.user.email });
      }
      // Real send: only an issue that was approved, claimed once so it can never double send.
      const { data: claimed } = await db.from("report_issues").update({ status: "sending" }).eq("id", issue.id).eq("status", "approved").select("id");
      if (!claimed?.length) return json({ error: "This issue is not approved, or is already sending." }, 409);
      const { data: p } = await db.rpc("report_mail_pending");
      let sent = 0, failed = 0;
      for (const r of (p?.readers ?? []) as any[]) {
        try { await send(r.email, issue.subject, personalize(issue.html, r.kind, r.token), `${SITE}/unsubscribe?r=${r.token}`); sent++; }
        catch (_e) { failed++; }
      }
      await db.from("report_issues").update({ status: "sent", sent_at: new Date().toISOString(), sent_count: sent }).eq("id", issue.id);
      return json({ ok: true, sent, failed });
    }

    // ---------- Scheduled run (pg_cron) ----------
    const { data: cfg } = await db.from("app_private_cfg").select("value").eq("key", "mailer_key").single();
    if (!cfg?.value || req.headers.get("x-mailer-key") !== cfg.value) return json({ error: "Not allowed." }, 403);

    const out: Record<string, unknown> = {};
    const { data: stats, error: se } = await db.rpc("report_stats", { p_from: from, p_to: to });
    if (se) throw se;

    // 1. Welcome emails for new sign ups
    const { data: p } = await db.rpc("report_mail_pending");
    let welcomed = 0;
    for (const w of ((p?.welcome ?? []) as any[]).slice(0, 25)) {
      try {
        const m = welcomeEmail(stats, w.kind, w.token);
        await send(w.email, m.subject, m.html, `${SITE}/unsubscribe?r=${w.token}`);
        await db.from("update_subscribers").update({ welcome_sent_at: new Date().toISOString() }).eq("id", w.id);
        welcomed++;
      } catch (_e) { /* retry next run */ }
    }
    out.welcomed = welcomed;

    // 2. Make a draft when one is due (every 14 days), then tell the admins
    const { data: last } = await db.from("report_issues").select("period_end,status").order("period_end", { ascending: false }).limit(1);
    const lastEnd = last?.[0]?.period_end ? new Date(last[0].period_end + "T00:00:00Z").getTime() : 0;
    const due = !last?.length || (new Date(to + "T00:00:00Z").getTime() - lastEnd) >= 14 * 86400000;
    if (due) {
      const issue = buildIssue(stats, from, to);
      const { data: ins, error: ie } = await db.from("report_issues")
        .insert({ period_start: from, period_end: to, stats, subject: issue.subject, html: issue.html }).select("id").single();
      if (!ie && ins) {
        const { data: admins } = await db.from("admins").select("user_id");
        for (const a of admins ?? []) {
          const { data: au } = await db.auth.admin.getUserById(a.user_id);
          if (au?.user?.email) {
            try { await send(au.user.email, "Your Local Impact Report draft is ready", `<p>Your biweekly report draft is ready.</p><p>Open Admin, find the Local Impact Report card, read it, then tap Approve and send.</p><p><a href="${SITE}/admin">${SITE}/admin</a></p><p>Nothing goes out until you approve it.</p>`, `${SITE}/unsubscribe`); } catch (_e) { /* ignore */ }
          }
        }
        out.draft = ins.id;
      }
    }
    return json({ ok: true, ...out });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
