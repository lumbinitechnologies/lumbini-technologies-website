// Supabase Edge Function: notify-admin-application
// Sends an email notification to all admin emails whenever a user submits
// a job or internship application.
//
// Required env vars (set in Supabase Edge Functions secrets):
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY
//
// Optional:
// - FROM_EMAIL (default: "Lumbini Technologies <admin@lumbinitechnologies.com>")
// - ADMIN_NOTIFY_EMAIL (default: "admin@lumbinitechnologies.com")
// - SITE_URL (default: "https://www.lumbinitechnologies.com")

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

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

function requireEnv(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
    return null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  try {
    const SUPABASE_URL = requireEnv("SUPABASE_URL");
    const SUPABASE_ANON_KEY = requireEnv("SUPABASE_ANON_KEY");
    const SUPABASE_SERVICE_ROLE_KEY = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader) {
      return json(401, { error: "Missing Authorization header" });
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });

    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return json(401, { error: "Unauthorized" });
    }
    const requester = userData.user;

    const body = (await req.json().catch(() => null)) as {
      applicationId?: string;
    } | null;

    const applicationId = body?.applicationId?.trim();
    if (!applicationId) {
      return json(400, { error: "Missing applicationId" });
    }

    // Read the authoritative application row from the database
    const { data: app, error: appErr } = await adminClient
      .from("applications")
      .select("*")
      .eq("id", applicationId)
      .maybeSingle();

    if (appErr) return json(500, { error: appErr.message });
    if (!app) return json(404, { error: "Application not found" });

    // Only the applicant who created this row (or an admin) can trigger the notification
    if (app.user_id !== requester.id) {
      const { data: adminRow } = await adminClient
        .from("admins")
        .select("id")
        .eq("email", requester.email || "")
        .maybeSingle();
      if (!adminRow) {
        return json(403, { error: "Forbidden" });
      }
    }

    const DEFAULT_ADMIN_EMAIL = "admin@lumbinitechnologies.com";
    const DEFAULT_FROM_EMAIL = "Lumbini Technologies <admin@lumbinitechnologies.com>";

    // Always send admin notifications to admin@lumbinitechnologies.com
    // (or custom comma-separated ADMIN_NOTIFY_EMAIL secret if explicitly set).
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
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("FROM_EMAIL") || DEFAULT_FROM_EMAIL;

    if (!resendKey) {
      return json(200, {
        ok: true,
        emailSent: false,
        reason: "RESEND_API_KEY is not configured.",
        recipients,
      });
    }

    const siteUrl = (Deno.env.get("SITE_URL") || "https://www.lumbinitechnologies.com").replace(/\/$/, "");
    const isJob = app.application_type === "job";
    const positionLabel = app.job_title || (isJob ? "Job Opening" : "Student Internship");
    const subject = `New ${isJob ? "Job" : "Internship"} Application: ${positionLabel} — ${app.name}`;

    const resumeUrl = safeUrl(app.resume_url);
    const portfolioUrl = safeUrl(app.portfolio_url);

    const rowHtml = (label: string, val: string | null | undefined) => {
      if (!val) return "";
      return `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#64748b;font-weight:600;width:160px;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#0f172a;white-space:pre-wrap;word-break:break-word;">${escapeHtml(val)}</td>
        </tr>`;
    };

    const html = `
      <div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
        <div style="background:#0f172a;padding:20px 24px;border-bottom:3px solid #facc15;">
          <div style="color:#facc15;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;font-weight:700;">Lumbini Technologies Careers</div>
          <h2 style="margin:6px 0 0;color:#ffffff;font-size:20px;">New ${isJob ? "Job" : "Internship"} Application</h2>
        </div>
        <div style="padding:20px 24px;">
          <p style="margin:0 0 16px;color:#334155;font-size:14px;">
            <strong>${escapeHtml(app.name)}</strong> just applied for <strong>${escapeHtml(positionLabel)}</strong>.
          </p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e5e7eb;border-radius:6px;overflow:hidden;">
            ${rowHtml("Position", positionLabel)}
            ${rowHtml("Type", isJob ? "Job" : "Internship")}
            ${rowHtml("Full Name", app.name)}
            ${rowHtml("Email", app.email)}
            ${rowHtml("Phone", app.phone)}
            ${rowHtml("Experience", app.experience)}
            ${rowHtml("University", app.university)}
            ${rowHtml("Degree", app.degree)}
            ${rowHtml("Year", app.year)}
            ${rowHtml("Skills", app.skills)}
            ${portfolioUrl ? `
              <tr>
                <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#64748b;font-weight:600;width:160px;">Portfolio / Link</td>
                <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;"><a href="${escapeHtml(portfolioUrl)}" style="color:#2563eb;">${escapeHtml(portfolioUrl)}</a></td>
              </tr>` : ""}
            ${rowHtml("Cover Note / Motivation", app.motivation)}
          </table>

          <div style="margin-top:20px;display:flex;gap:12px;flex-wrap:wrap;">
            ${resumeUrl ? `<a href="${escapeHtml(resumeUrl)}" style="display:inline-block;padding:10px 18px;background:#facc15;color:#000000;text-decoration:none;border-radius:6px;font-weight:700;font-size:13px;margin-right:10px;">View Resume (PDF)</a>` : ""}
            <a href="${escapeHtml(`${siteUrl}/admin-dashboard`)}" style="display:inline-block;padding:10px 18px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700;font-size:13px;">Open Admin Dashboard</a>
          </div>
          <p style="margin:20px 0 0;color:#94a3b8;font-size:11px;">
            Application ID: ${escapeHtml(app.id)} · Reply directly to this email to contact ${escapeHtml(app.email)}.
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
        reply_to: app.email,
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return json(502, {
        ok: false,
        emailSent: false,
        error: `Resend failed: ${res.status} ${errText}`.trim(),
      });
    }

    return json(200, { ok: true, emailSent: true, recipients });
  } catch (e) {
    return json(500, { error: e instanceof Error ? e.message : String(e) });
  }
});
