// Supabase Edge Function: send-contact-email
// Sends Contact page submissions to admin@lumbinitechnologies.com via Resend.
//
// Required secret (set in Supabase Dashboard -> Edge Functions -> Secrets):
// - RESEND_API_KEY
//
// Optional:
// - FROM_EMAIL (default: "Lumbini Technologies <admin@lumbinitechnologies.com>")
// - ADMIN_NOTIFY_EMAIL (default: "admin@lumbinitechnologies.com")

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...corsHeaders,
    },
  });
}

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  try {
    const body = (await req.json().catch(() => null)) as {
      name?: string;
      email?: string;
      message?: string;
    } | null;

    const name = body?.name?.trim() || "";
    const email = body?.email?.trim().toLowerCase() || "";
    const message = body?.message?.trim() || "";

    if (!name || name.length > 150) {
      return json(400, { error: "Please enter a valid name." });
    }
    if (!email || !isValidEmail(email) || email.length > 254) {
      return json(400, { error: "Please enter a valid email address." });
    }
    if (!message || message.length > 5000) {
      return json(400, { error: "Please enter a message (under 5000 characters)." });
    }

    const DEFAULT_ADMIN_EMAIL = "admin@lumbinitechnologies.com";
    const DEFAULT_FROM_EMAIL = "Lumbini Technologies <admin@lumbinitechnologies.com>";

    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("FROM_EMAIL") || DEFAULT_FROM_EMAIL;

    if (!resendKey) {
      return json(500, {
        ok: false,
        error: "Email service is not configured yet (missing RESEND_API_KEY).",
      });
    }

    // Always deliver to admin@lumbinitechnologies.com unless ADMIN_NOTIFY_EMAIL overrides it
    const recipientSet = new Set<string>();
    const extraEnv = Deno.env.get("ADMIN_NOTIFY_EMAIL") || "";
    for (const raw of extraEnv.split(",")) {
      const e = raw.trim().toLowerCase();
      if (e) recipientSet.add(e);
    }
    if (recipientSet.size === 0) {
      recipientSet.add(DEFAULT_ADMIN_EMAIL);
    }

    const recipients = Array.from(recipientSet);
    const subject = `New Contact Inquiry from ${name}`;

    const html = `
      <div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
        <div style="background:#0f172a;padding:20px 24px;border-bottom:3px solid #facc15;">
          <div style="color:#facc15;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;font-weight:700;">Lumbini Technologies Website</div>
          <h2 style="margin:6px 0 0;color:#ffffff;font-size:20px;">New Contact Message</h2>
        </div>
        <div style="padding:20px 24px;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e5e7eb;margin-bottom:16px;">
            <tr>
              <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#64748b;font-weight:600;width:120px;">Name</td>
              <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#0f172a;">${escapeHtml(name)}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;color:#64748b;font-weight:600;">Email</td>
              <td style="padding:8px 12px;color:#0f172a;"><a href="mailto:${escapeHtml(email)}" style="color:#2563eb;">${escapeHtml(email)}</a></td>
            </tr>
          </table>
          <div style="font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:6px;">Message</div>
          <div style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:14px;line-height:1.6;white-space:pre-wrap;word-break:break-word;color:#0f172a;">${escapeHtml(message)}</div>
          <p style="margin:18px 0 0;color:#94a3b8;font-size:11px;">
            Reply directly to this email to respond to ${escapeHtml(name)} (${escapeHtml(email)}).
          </p>
        </div>
      </div>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: recipients,
        reply_to: email,
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return json(502, {
        ok: false,
        error: `Resend failed: ${res.status} ${errText}`.trim(),
      });
    }

    return json(200, { ok: true, emailSent: true });
  } catch (e) {
    return json(500, {
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
});
