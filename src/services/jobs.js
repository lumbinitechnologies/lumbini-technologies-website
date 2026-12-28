import { supabase } from "./supabase";

export const EMPLOYMENT_TYPES = [
  { value: "FULL_TIME", label: "Full-Time" },
  { value: "PART_TIME", label: "Part-Time" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "CONTRACT", label: "Contract" },
  { value: "REMOTE", label: "Remote" },
];

export const formatEmploymentType = (type) => {
  const match = EMPLOYMENT_TYPES.find((t) => t.value === type);
  return match ? match.label : type || "Full-Time";
};

/**
 * Public: Fetch active, non-deleted job postings.
 */
export async function getActiveJobs() {
  try {
    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("is_active", true)
      .eq("is_deleted", false)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return { data: data || [], error: null };
  } catch (err) {
    console.error("[Jobs] getActiveJobs error:", err);
    return { data: [], error: err.message };
  }
}

/**
 * Public / Apply page: Fetch a single job posting by ID.
 */
export async function getJobById(jobId) {
  try {
    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("id", jobId)
      .eq("is_deleted", false)
      .maybeSingle();

    if (error) throw error;
    return { data, error: null };
  } catch (err) {
    console.error("[Jobs] getJobById error:", err);
    return { data: null, error: err.message };
  }
}

/**
 * Admin: Fetch all non-deleted job postings (active + closed).
 */
export async function getAllJobs() {
  try {
    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("is_deleted", false)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return { data: data || [], error: null };
  } catch (err) {
    console.error("[Jobs] getAllJobs error:", err);
    return { data: [], error: err.message };
  }
}

/**
 * Admin: Create a new job posting.
 */
export async function createJob({
  title,
  department = "",
  location = "Vijayawada / Hybrid",
  employmentType = "FULL_TIME",
  experience = "",
  salaryRange = "",
  description,
  requirements = "",
  responsibilities = "",
  applyDeadline = null,
  isActive = true,
  createdBy = null,
}) {
  try {
    const { data, error } = await supabase
      .from("jobs")
      .insert([
        {
          title: title.trim(),
          department: department.trim() || null,
          location: location.trim() || "Vijayawada / Hybrid",
          employment_type: employmentType,
          experience: experience.trim() || null,
          salary_range: salaryRange.trim() || null,
          description: description.trim(),
          requirements: requirements.trim() || null,
          responsibilities: responsibilities.trim() || null,
          apply_deadline: applyDeadline || null,
          is_active: !!isActive,
          created_by: createdBy,
        },
      ])
      .select()
      .single();

    if (error) throw error;
    return { data, error: null };
  } catch (err) {
    console.error("[Jobs] createJob error:", err);
    return { data: null, error: err.message };
  }
}

/**
 * Admin: Update an existing job posting.
 */
export async function updateJob(jobId, updates) {
  try {
    const { data, error } = await supabase
      .from("jobs")
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", jobId)
      .select()
      .single();

    if (error) throw error;
    return { data, error: null };
  } catch (err) {
    console.error("[Jobs] updateJob error:", err);
    return { data: null, error: err.message };
  }
}

/**
 * Admin: Soft delete a job posting so historical applications stay intact.
 */
export async function deleteJob(jobId) {
  return updateJob(jobId, { is_deleted: true, is_active: false });
}

/**
 * Admin: Get count of applications grouped by job_id.
 */
export async function getApplicationCountsByJob() {
  try {
    const { data, error } = await supabase
      .from("applications")
      .select("job_id")
      .not("job_id", "is", null);

    if (error) throw error;
    const counts = {};
    for (const row of data || []) {
      counts[row.job_id] = (counts[row.job_id] || 0) + 1;
    }
    return { data: counts, error: null };
  } catch (err) {
    console.error("[Jobs] getApplicationCountsByJob error:", err);
    return { data: {}, error: err.message };
  }
}

/**
 * Check if a user has already applied to a specific job.
 */
export async function hasUserAppliedToJob(userId, jobId) {
  if (!userId || !jobId) return false;
  try {
    const { data } = await supabase
      .from("applications")
      .select("id")
      .eq("user_id", userId)
      .eq("job_id", jobId)
      .maybeSingle();
    return !!data;
  } catch {
    return false;
  }
}

/**
 * Notify admin email(s) via the `notify-admin-application` Supabase Edge Function (Resend).
 * Never throws so a submitted application is always preserved cleanly.
 */
export async function notifyAdminOfApplication(application) {
  if (!application?.id) {
    return { sent: false, channel: null, reason: "Missing application ID." };
  }

  try {
    const { data, error } = await supabase.functions.invoke(
      "notify-admin-application",
      { body: { applicationId: application.id } }
    );
    if (error) {
      console.warn("[NotifyAdmin] Edge function error:", error.message);
      return { sent: false, channel: null, reason: error.message };
    }
    if (data?.emailSent) {
      return { sent: true, channel: "resend" };
    }
    const reason = data?.reason || data?.error || "Email was not sent.";
    console.warn("[NotifyAdmin] Resend notification skipped/failed:", reason);
    return { sent: false, channel: null, reason };
  } catch (err) {
    const reason = err?.message || String(err);
    console.warn("[NotifyAdmin] Invocation failed:", reason);
    return { sent: false, channel: null, reason };
  }
}
