// Partner emails (Brevo). Runs every 15 minutes from pg_cron.
// Sends: "a holder claimed one of your codes", weekly summary (queued Mondays), and staff invites.
// Partners can turn claim + weekly alerts off on their partner page (staff invites always send).
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://usinit.com";
const ADDRESS = "Us In It, 330 S Second Ave, Minneapolis, MN 55401";
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const money = (c: number) => "$" + (Math.max(0, Number(c) || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function layout(body: string, why: string) {
  return `<!doctype html><html><body style="margin:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111">
  <div style="max-width:560px;margin:0 auto;padding:20px 16px;font-size:16px;line-height:1.55">
    ${body}
    <p style="margin-top:24px">Jermaine, Us In It</p>
    <p style="margin-top:28px;font-size:12px;color:#777;border-top:1px solid #eee;padding-top:12px">
      ${esc(why)} To stop these emails, turn off alerts on your partner page: <a href="${SITE}/partner" style="color:#777">${SITE}/partner</a><br>
      ${esc(ADDRESS)}
    </p>
  </div></body></html>`;
}

function build(a: { kind: string; payload: Record<string, unknown>; partner: string }) {
  const p = a.payload || {};
  if (a.kind === "claimed") {
    return {
      subject: `A holder just claimed code ${p.code}`,
      html: `<p>Good news. Code <b>${esc(p.code)}</b> from ${esc(a.partner)} was just claimed${p.name ? ` by ${esc(p.name)}` : ""}.</p>
        <p>Every scan of their code now pays them, and part of Us In It's share goes to you.</p>
        <p><a href="${SITE}/partner" style="color:#c2410c">See your holders</a></p>`,
      why: "You're getting this because you're an Us In It partner.",
    };
  }
  if (a.kind === "weekly") {
    return {
      subject: `Your Us In It week: ${p.scans} scans`,
      html: `<p>Here's your week at ${esc(a.partner)}:</p>
        <p>Holders: <b>${p.holders}</b> (${p.new_holders} new)<br>
        Scans: <b>${p.scans}</b><br>
        Paid to your holders: <b>${money(p.paid_to_holders_cents as number)}</b><br>
        Your share: <b>${money(p.share_cents as number)}</b></p>
        <p><a href="${SITE}/partner" style="color:#c2410c">Open your partner page</a></p>`,
      why: "You're getting this weekly summary because you're an Us In It partner.",
    };
  }
  // staff_invite
  return {
    subject: `${a.partner} added you to Us In It`,
    html: `<p>Hi${p.name ? " " + esc(p.name) : ""},</p>
      <p>${esc(a.partner)} added you as staff on their Us In It partner page.</p>
      <p>To get in, sign up or log in at usinit.com with this email address, then open your partner page.</p>
      <p><a href="${SITE}/partner" style="color:#c2410c">Log in to Us In It</a></p>`,
    why: `You're getting this because ${a.partner} added you as staff.`,
  };
}

async function send(to: string, subject: string, html: string) {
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
    }),
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

Deno.serve(async (req) => {
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cfg } = await db.from("app_private_cfg").select("value").eq("key", "mailer_key").single();
    if (!cfg?.value || req.headers.get("x-mailer-key") !== cfg.value) return json({ error: "Not allowed." }, 403);

    const { data: queue, error } = await db.rpc("partner_mail_queue");
    if (error) throw error;
    let sent = 0; const errors: string[] = [];
    for (const a of (queue ?? []) as { id: string; kind: string; payload: Record<string, unknown>; partner: string; to: string }[]) {
      try {
        if (a.to) { const m = build(a); await send(a.to, m.subject, layout(m.html, m.why)); sent++; }
        await db.from("partner_alerts").update({ sent_at: new Date().toISOString() }).eq("id", a.id);
      } catch (e) { errors.push(String(e)); }
    }
    return json({ ok: true, sent, errors });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
