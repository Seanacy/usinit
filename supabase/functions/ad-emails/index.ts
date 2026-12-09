// Ad emails to local groups (saved drafts in ad_email_drafts). Admin only.
// Actions: preview { key } -> { html, text }, send { key } -> sends through Brevo from team@usinit.com and marks it sent.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-mailer-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// A one off email (like a nonprofit partner pitch): parts.kind = "custom", parts.paras = paragraphs (plain text, **bold** allowed),
// parts.image + parts.caption at the top, optional parts.button + parts.link.
function renderCustom(p: Record<string, any>) {
  const fmt = (x: string) => esc(x).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
  const paras: string[] = p.paras ?? [];
  const body = paras.map((x) => `<p style="margin:0 0 14px">${fmt(x)}</p>`).join("");
  const html = `<!doctype html><html><body style="margin:0;background:#ececec;font-family:Arial,Helvetica,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;color:#ececec">${esc(p.preview)}</span>
<div style="max-width:600px;margin:0 auto;background:#ffffff">
<div style="background:#111111;padding:18px 24px;color:#ffffff;font-weight:900;font-size:22px"><span style="color:#FF6A00">[</span> Us In It <span style="color:#FF6A00">]</span></div>
${p.image ? `<div style="padding:16px 24px 0"><img src="${esc(p.image)}" width="552" style="width:100%;max-width:552px;border-radius:8px;display:block" alt="${esc(p.caption || "Us In It")}">${p.caption ? `<p style="color:#777777;font-size:12px;text-align:center;margin:8px 0 0">${esc(p.caption)}</p>` : ""}</div>` : ""}
<div style="padding:16px 24px 8px;color:#111111;font-size:16px;line-height:1.55">${body}
${p.button && p.link ? `<p style="margin:22px 0"><a href="${esc(p.link)}" style="background:#FF6A00;color:#111111;font-weight:900;text-decoration:none;padding:14px 22px;border-radius:10px;display:inline-block">${esc(p.button)}</a></p>` : ""}
<p style="margin:0 0 14px">${fmt(p.closing || "Thank you,")}<br><b>Jermaine Patterson</b><br>Us In It<br>909.220.9671 · <a href="https://usinit.com" style="color:#c2410c">usinit.com</a></p></div>
<div style="border-top:1px solid #eeeeee;padding:14px 24px;color:#888888;font-size:12px;line-height:1.5">Us In It, 330 S Second Ave, Minneapolis, MN 55401<br>Reply “stop” and we won’t email you again.</div>
</div></body></html>`;
  const text = paras.map((x) => x.replace(/\*\*/g, "")).join("\n\n") + (p.button && p.link ? `\n\n${p.button}: ${p.link}` : "") +
    `\n\n${p.closing || "Thank you,"}\nJermaine Patterson\nUs In It\n909.220.9671 · usinit.com\n\nUs In It, 330 S Second Ave, Minneapolis, MN 55401\nReply “stop” and we won’t email you again.`;
  return { html, text };
}

function render(p: Record<string, any>) {
  if (p.kind === "custom") return renderCustom(p);
  const paras = [
    `Hello ${esc(p.hello)},`,
    esc(p.personal),
    "<b>What if your next flier paid someone every time it was seen?</b>",
    `Picture this. Someone ${esc(p.where)} is holding a QR code. A person walking by scans it and sees ${esc(p.sees)}. The person holding the code just earned 40¢.`,
    "That’s Us In It. I’m Jermaine, and I started it here in Minneapolis so unsheltered people can earn by sharing local ads.",
    "I’ll be honest. We’re a small startup, and we’re brand new. We don’t have big numbers yet. What we do have is good intentions and a tool we believe can make real change.",
    "And it works for you too. Facebook reaches people where they live. We reach them where they are: already outside, nearby and able to show up. A scan even costs less than the average Facebook ad click. You only pay when someone scans, you pick the area, and you can watch your scans live.",
    `<b>Would you try one small ad for ${esc(p.askfor)}?</b> A good place to start is $10 to $20. That’s 20 to 40 people seeing it. It helps someone earn, and it helps our neighborhood.`,
  ];
  const body = paras.map((x) => `<p style="margin:0 0 14px">${x}</p>`).join("");
  const html = `<!doctype html><html><body style="margin:0;background:#ececec;font-family:Arial,Helvetica,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;color:#ececec">${esc(p.preview)}</span>
<div style="max-width:600px;margin:0 auto;background:#ffffff">
<div style="background:#111111;padding:18px 24px;color:#ffffff;font-weight:900;font-size:22px"><span style="color:#FF6A00">[</span> Us In It <span style="color:#FF6A00">]</span></div>
<div style="padding:16px 24px 0"><img src="${esc(p.mockup)}" width="552" style="width:100%;max-width:552px;border-radius:8px;display:block" alt="A sample Us In It ad for ${esc(p.hello)}">
<p style="color:#777777;font-size:12px;text-align:center;margin:8px 0 0">What your ad could look like when someone scans a holder’s code</p></div>
<div style="padding:16px 24px 8px;color:#111111;font-size:16px;line-height:1.55">${body}
<p style="margin:22px 0"><a href="${esc(p.link)}" style="background:#FF6A00;color:#111111;font-weight:900;text-decoration:none;padding:14px 22px;border-radius:10px;display:inline-block">Try one small ad</a></p>
<p style="margin:0 0 14px">Thank you for reading,<br><b>Jermaine Patterson</b><br>Us In It<br>909.220.9671 · <a href="https://usinit.com" style="color:#c2410c">usinit.com</a></p>
<p style="margin:0 0 14px;font-size:14px">P.S. We also started a petition asking the city to spend part of its ad money this way: <a href="https://c.org/wjvkgdgQNw" style="color:#c2410c">c.org/wjvkgdgQNw</a></p></div>
<div style="border-top:1px solid #eeeeee;padding:14px 24px;color:#888888;font-size:12px;line-height:1.5">Us In It, 330 S Second Ave, Minneapolis, MN 55401<br>Reply “stop” and we won’t email you again.</div>
</div></body></html>`;
  const text = paras.map((x) => x.replace(/<[^>]+>/g, "")).join("\n\n").replace(/&amp;/g, "&") +
    `\n\nTry one small ad: ${p.link}\n\nThank you for reading,\nJermaine Patterson\nUs In It\n909.220.9671 · usinit.com\n\nP.S. We also started a petition asking the city to spend part of its ad money this way: c.org/wjvkgdgQNw\n\nUs In It, 330 S Second Ave, Minneapolis, MN 55401\nReply “stop” and we won’t email you again.`;
  return { html, text };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // Admins (signed in) or the server's private mailer key may use this.
    const mk = req.headers.get("x-mailer-key");
    let allowed = false;
    if (mk) { const { data: cfg } = await db.from("app_private_cfg").select("value").eq("key", "mailer_key").single(); allowed = !!cfg?.value && mk === cfg.value; }
    if (!allowed) {
      const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      const { data: isAdmin } = await user.rpc("is_admin");
      allowed = isAdmin === true;
    }
    if (!allowed) return json({ error: "Admins only." }, 403);
    const body = await req.json().catch(() => ({}));
    const { data: d } = await db.from("ad_email_drafts").select("*").eq("key", String(body.key ?? "")).maybeSingle();
    if (!d) return json({ error: "Draft not found." }, 404);
    const out = render(d.parts);
    if (body.action === "preview") return json({ ...out, subject: d.subject, to: d.to_email, status: d.status });
    if (body.action === "send") {
      if (d.status === "sent") return json({ error: "Already sent." }, 400);
      if (!d.to_email) return json({ error: "Add their email first." }, 400);
      const key = Deno.env.get("BREVO_API_KEY");
      if (!key) throw new Error("BREVO_API_KEY missing");
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender: { name: "Jermaine at Us In It", email: "team@usinit.com" }, replyTo: { email: "team@usinit.com", name: "Jermaine Patterson" },
          to: [{ email: d.to_email }], subject: d.subject, htmlContent: out.html, textContent: out.text,
          headers: { "List-Unsubscribe": "<mailto:team@usinit.com?subject=stop>" },
        }),
      });
      if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
      await db.from("ad_email_drafts").update({ status: "sent", sent_at: new Date().toISOString() }).eq("key", d.key);
      return json({ ok: true });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: (e as Error)?.message ?? String(e) }, 500);
  }
});
