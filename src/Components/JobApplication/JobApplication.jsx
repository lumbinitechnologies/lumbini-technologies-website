import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "../../services/supabase";
import { useAuth } from "../../context/AuthContext";
import {
  formatEmploymentType,
  getJobById,
  hasUserAppliedToJob,
  notifyAdminOfApplication,
} from "../../services/jobs";

export default function JobApplication() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [job, setJob] = useState(null);
  const [jobLoading, setJobLoading] = useState(true);
  const [alreadyApplied, setAlreadyApplied] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    experience: "",
    university: "",
    degree: "",
    year: "",
    skills: "",
    portfolioUrl: "",
    motivation: "",
    resume: null,
    confirmed: false,
  });
  const [resumeFileName, setResumeFileName] = useState("");
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [refCode, setRefCode] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate(`/Login?redirect=${encodeURIComponent(`/apply/${jobId}`)}`, {
        replace: true,
      });
    }
  }, [authLoading, user, jobId, navigate]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setJobLoading(true);
      const { data } = await getJobById(jobId);
      if (cancelled) return;
      setJob(data);
      if (data && user?.id) {
        const applied = await hasUserAppliedToJob(user.id, data.id);
        if (!cancelled) setAlreadyApplied(applied);
      }
      setJobLoading(false);
    };
    if (jobId) load();
    return () => {
      cancelled = true;
    };
  }, [jobId, user?.id]);

  // Pre-fill full name from user metadata if available
  useEffect(() => {
    if (user?.user_metadata?.full_name) {
      setFormData((prev) =>
        prev.name ? prev : { ...prev, name: user.user_metadata.full_name }
      );
    }
  }, [user]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((p) => ({ ...p, [name]: type === "checkbox" ? checked : value }));
    if (errors[name]) setErrors((p) => ({ ...p, [name]: "" }));
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setErrors((p) => ({ ...p, resume: "Please upload a PDF file." }));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrors((p) => ({ ...p, resume: "Resume must be smaller than 10 MB." }));
      return;
    }
    setFormData((p) => ({ ...p, resume: file }));
    setResumeFileName(file.name);
    if (errors.resume) setErrors((p) => ({ ...p, resume: "" }));
  };

  const isInternshipRole = job?.employment_type === "INTERNSHIP";

  const validate = () => {
    const e = {};
    if (!formData.name.trim()) e.name = "Full name is required.";
    if (!formData.phone.trim()) e.phone = "Phone number is required.";
    if (!isInternshipRole && !formData.experience.trim()) {
      e.experience = "Experience level is required (e.g. Fresher, 1-2 Years).";
    }
    if (isInternshipRole && !formData.university.trim()) {
      e.university = "University is required for internships.";
    }
    if (!formData.skills.trim()) e.skills = "Please list your key skills.";
    if (!formData.resume) e.resume = "Resume PDF is required.";
    if (!formData.motivation.trim()) {
      e.motivation = "Please tell us why you're a good fit for this role.";
    }
    if (!formData.confirmed) e.confirmed = "Please confirm the information is accurate.";
    if (formData.portfolioUrl.trim()) {
      try {
        const u = new URL(formData.portfolioUrl.trim());
        if (u.protocol !== "https:" && u.protocol !== "http:") {
          e.portfolioUrl = "URL must start with https:// or http://";
        }
      } catch {
        e.portfolioUrl = "Enter a valid URL (e.g. https://github.com/you).";
      }
    }
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!job || !user) return;

    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setIsSubmitting(true);
    setErrors({});
    try {
      const fileExt = formData.resume.name.split(".").pop();
      const fileName = `job_${job.id}_${user.id}_${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("resumes")
        .upload(fileName, formData.resume, { contentType: "application/pdf" });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from("resumes")
        .getPublicUrl(fileName);

      const applicationPayload = {
        name: formData.name.trim(),
        email: user.email,
        phone: formData.phone.trim(),
        university: formData.university.trim() || null,
        degree: formData.degree.trim() || null,
        year: formData.year || null,
        experience: formData.experience.trim() || null,
        skills: formData.skills.trim(),
        portfolio_url: formData.portfolioUrl.trim() || null,
        motivation: formData.motivation.trim(),
        resume_url: urlData.publicUrl,
        status: "pending",
        application_type: isInternshipRole ? "internship" : "job",
        job_id: job.id,
        job_title: job.title,
        user_id: user.id,
      };

      const { data: inserted, error: insertError } = await supabase
        .from("applications")
        .insert([applicationPayload])
        .select()
        .single();

      if (insertError) {
        if (insertError.code === "23505") {
          setAlreadyApplied(true);
          return;
        }
        throw insertError;
      }

      // Send email notification to admin(s) without blocking submission success
      await notifyAdminOfApplication(inserted || applicationPayload);

      setRefCode(
        `APP-${Date.now().toString(36).toUpperCase()}-${Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase()}`
      );
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErrors({ _global: err.message || "Failed to submit application." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const styles = `
    .ja-page {
      min-height: 100vh;
      padding: 6.5rem clamp(1rem, 4vw, 2rem) 5rem;
      color: #e2e8f0;
      font-family: 'Plus Jakarta Sans', sans-serif;
    }
    .ja-inner { max-width: 780px; margin: 0 auto; }
    .ja-back {
      background: none; border: 1px solid rgba(255,255,255,0.12);
      color: rgba(255,255,255,0.55); border-radius: 6px;
      padding: 7px 14px; font-family: 'Share Tech Mono', monospace;
      font-size: 0.72rem; cursor: pointer; margin-bottom: 1.5rem;
      transition: all 0.2s;
    }
    .ja-back:hover { color: #facc15; border-color: rgba(250,204,21,0.4); }

    .ja-job-banner {
      background: rgba(8,12,18,0.85); backdrop-filter: blur(10px);
      border: 1px solid rgba(250,204,21,0.25); border-left: 4px solid #facc15;
      border-radius: 12px; padding: 1.5rem 1.75rem; margin-bottom: 1.75rem;
    }
    .ja-tag {
      font-family: 'Share Tech Mono', monospace; font-size: 0.65rem;
      color: #39ff14; letter-spacing: 0.16em; text-transform: uppercase; margin-bottom: 0.45rem;
    }
    .ja-title {
      font-family: 'Orbitron', sans-serif; font-size: clamp(1.2rem, 3vw, 1.75rem);
      font-weight: 800; color: #fff; margin-bottom: 0.75rem;
      overflow-wrap: anywhere; word-break: break-word; line-height: 1.25;
    }
    .ja-chips { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
    .ja-chip {
      font-family: 'Share Tech Mono', monospace; font-size: 0.68rem;
      padding: 3px 10px; border-radius: 6px;
      background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1;
      overflow-wrap: anywhere; word-break: break-word; max-width: 100%;
    }
    .ja-chip.type { color: #38bdf8; border-color: rgba(56,189,248,0.3); background: rgba(56,189,248,0.08); }

    .ja-form-card {
      background: rgba(8,12,18,0.85); backdrop-filter: blur(10px);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 14px; padding: clamp(1.4rem, 3vw, 2.2rem);
    }
    .ja-global-err {
      padding: 12px 14px; border-radius: 8px; margin-bottom: 18px;
      background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.35);
      color: #fca5a5; font-family: 'Share Tech Mono', monospace; font-size: 0.78rem;
    }
    .ja-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .ja-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
    .ja-field.full { grid-column: 1 / -1; }
    .ja-label {
      font-family: 'Share Tech Mono', monospace; font-size: 0.68rem;
      color: rgba(250,204,21,0.8); text-transform: uppercase; letter-spacing: 0.1em;
    }
    .ja-input, .ja-select, .ja-textarea {
      width: 100%; background: rgba(255,255,255,0.04);
      border: 1px solid rgba(255,255,255,0.12); border-radius: 8px;
      padding: 11px 14px; color: #fff; font-size: 0.9rem; outline: none;
      font-family: 'Plus Jakarta Sans', sans-serif; transition: border-color 0.2s;
    }
    .ja-input:focus, .ja-select:focus, .ja-textarea:focus {
      border-color: #facc15;
    }
    .ja-input.err, .ja-select.err, .ja-textarea.err { border-color: #f87171; }
    .ja-input:disabled { opacity: 0.6; cursor: not-allowed; }
    .ja-select option { background: #0c121d; color: #fff; }
    .ja-textarea { resize: vertical; line-height: 1.55; }
    .ja-err { color: #f87171; font-family: 'Share Tech Mono', monospace; font-size: 0.68rem; }

    .ja-file-box {
      display: flex; align-items: center; gap: 10px;
      padding: 14px 16px; border: 1px dashed rgba(250,204,21,0.35);
      border-radius: 8px; background: rgba(250,204,21,0.03);
      cursor: pointer; font-family: 'Share Tech Mono', monospace; font-size: 0.8rem;
      color: rgba(255,255,255,0.7); transition: all 0.2s;
    }
    .ja-file-box:hover { border-color: #facc15; background: rgba(250,204,21,0.06); }
    .ja-file-box.err { border-color: #f87171; }
    .ja-file-name { color: #39ff14; font-weight: 700; word-break: break-all; }

    .ja-check {
      display: flex; align-items: flex-start; gap: 10px;
      padding: 12px 14px; border-radius: 8px;
      background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);
      font-size: 0.8rem; color: #cbd5e1; margin: 6px 0 18px; cursor: pointer;
    }
    .ja-check.err { border-color: #f87171; }

    .ja-submit {
      width: 100%; padding: 14px; background: #facc15; color: #000;
      border: none; border-radius: 8px;
      font-family: 'Orbitron', sans-serif; font-size: 0.9rem; font-weight: 800;
      letter-spacing: 2px; text-transform: uppercase; cursor: pointer;
      transition: all 0.2s;
    }
    .ja-submit:hover:not(:disabled) {
      background: #fde047; box-shadow: 0 6px 24px rgba(250,204,21,0.35);
    }
    .ja-submit:disabled { opacity: 0.5; cursor: not-allowed; }

    .ja-state-card {
      max-width: 560px; margin: 2rem auto; text-align: center;
      background: rgba(8,12,18,0.88); backdrop-filter: blur(12px);
      border: 1px solid rgba(250,204,21,0.25); border-radius: 14px; padding: 2.5rem 2rem;
    }
    .ja-state-title {
      font-family: 'Orbitron', sans-serif; font-size: 1.4rem; font-weight: 800;
      color: #fff; margin: 0.75rem 0;
    }
    .ja-ref {
      display: inline-block; margin: 1rem 0 1.5rem; padding: 8px 16px;
      background: rgba(57,255,20,0.08); border: 1px solid rgba(57,255,20,0.3);
      color: #39ff14; border-radius: 6px; font-family: 'Share Tech Mono', monospace; font-size: 0.85rem;
    }

    @media (max-width: 640px) {
      .ja-grid { grid-template-columns: 1fr; }
    }
  `;

  if (authLoading || jobLoading) {
    return (
      <div className="ja-page" style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
        <style>{styles}</style>
        <div style={{ color: "#facc15", fontFamily: "'Share Tech Mono', monospace", fontSize: 13 }}>
          // LOADING POSITION...
        </div>
      </div>
    );
  }

  if (!job || !job.is_active) {
    return (
      <div className="ja-page">
        <style>{styles}</style>
        <div className="ja-state-card">
          <div className="ja-tag">// position_unavailable</div>
          <div className="ja-state-title">
            {job ? "Applications Closed" : "Position Not Found"}
          </div>
          <p style={{ color: "#94a3b8", fontSize: "0.9rem", marginBottom: "1.5rem" }}>
            {job
              ? `"${job.title}" is no longer accepting new applications.`
              : "This job posting may have been removed or the link is invalid."}
          </p>
          <button className="ja-submit" style={{ width: "auto", padding: "11px 24px" }} onClick={() => navigate("/Career")}>
            ← Back to Careers
          </button>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="ja-page">
        <style>{styles}</style>
        <motion.div
          className="ja-state-card"
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <div className="ja-tag">// transmission_complete</div>
          <div style={{ fontSize: "2.4rem", color: "#39ff14" }}>✓</div>
          <div className="ja-state-title">Application Submitted!</div>
          <p style={{ color: "#cbd5e1", fontSize: "0.9rem", lineHeight: 1.6 }}>
            Your application for <strong>{job.title}</strong> has been received and our team has been notified.
            You can track its status anytime in your dashboard.
          </p>
          <div className="ja-ref">REF: {refCode}</div>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <button className="ja-submit" style={{ width: "auto", padding: "11px 22px" }} onClick={() => navigate("/dashboard")}>
              Go to Dashboard
            </button>
            <button className="ja-back" style={{ margin: 0, padding: "11px 22px" }} onClick={() => navigate("/Career")}>
              ← Back to Careers
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (alreadyApplied) {
    return (
      <div className="ja-page">
        <style>{styles}</style>
        <div className="ja-state-card">
          <div className="ja-tag">// already_submitted</div>
          <div className="ja-state-title">You Already Applied</div>
          <p style={{ color: "#94a3b8", fontSize: "0.9rem", marginBottom: "1.5rem" }}>
            You've already submitted an application for <strong>{job.title}</strong>.
            Check your dashboard for status updates.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <button className="ja-submit" style={{ width: "auto", padding: "11px 22px" }} onClick={() => navigate("/dashboard")}>
              View Dashboard
            </button>
            <button className="ja-back" style={{ margin: 0, padding: "11px 22px" }} onClick={() => navigate("/Career")}>
              ← Back to Careers
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ja-page">
      <style>{styles}</style>
      <div className="ja-inner">
        <button className="ja-back" onClick={() => navigate("/Career")}>
          ← BACK TO CAREERS
        </button>

        <div className="ja-job-banner">
          <div className="ja-tag">// applying_for</div>
          <h1 className="ja-title">{job.title}</h1>
          <div className="ja-chips">
            <span className="ja-chip type">{formatEmploymentType(job.employment_type)}</span>
            {job.department && <span className="ja-chip">{job.department}</span>}
            {job.location && <span className="ja-chip">{job.location}</span>}
            {job.experience && <span className="ja-chip">{job.experience}</span>}
            {job.salary_range && <span className="ja-chip">{job.salary_range}</span>}
          </div>
        </div>

        <form className="ja-form-card" onSubmit={handleSubmit} noValidate>
          {errors._global && <div className="ja-global-err">// error: {errors._global}</div>}

          <div className="ja-grid">
            <div className="ja-field">
              <label className="ja-label">Full Name *</label>
              <input
                className={`ja-input${errors.name ? " err" : ""}`}
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Your full name"
              />
              {errors.name && <span className="ja-err">{errors.name}</span>}
            </div>

            <div className="ja-field">
              <label className="ja-label">Email</label>
              <input className="ja-input" value={user?.email || ""} disabled />
            </div>

            <div className="ja-field">
              <label className="ja-label">Phone *</label>
              <input
                className={`ja-input${errors.phone ? " err" : ""}`}
                name="phone"
                type="tel"
                value={formData.phone}
                onChange={handleChange}
                placeholder="+91 XXXXX XXXXX"
              />
              {errors.phone && <span className="ja-err">{errors.phone}</span>}
            </div>

            <div className="ja-field">
              <label className="ja-label">
                Experience {isInternshipRole ? "(Optional)" : "*"}
              </label>
              <input
                className={`ja-input${errors.experience ? " err" : ""}`}
                name="experience"
                value={formData.experience}
                onChange={handleChange}
                placeholder="e.g. Fresher / 1–2 Years"
              />
              {errors.experience && <span className="ja-err">{errors.experience}</span>}
            </div>

            <div className="ja-field">
              <label className="ja-label">
                University / College {isInternshipRole ? "*" : "(Optional)"}
              </label>
              <input
                className={`ja-input${errors.university ? " err" : ""}`}
                name="university"
                value={formData.university}
                onChange={handleChange}
                placeholder="Institution name"
              />
              {errors.university && <span className="ja-err">{errors.university}</span>}
            </div>

            <div className="ja-field">
              <label className="ja-label">Degree / Qualification (Optional)</label>
              <input
                className="ja-input"
                name="degree"
                value={formData.degree}
                onChange={handleChange}
                placeholder="e.g. B.Tech CSE / MCA"
              />
            </div>

            {isInternshipRole && (
              <div className="ja-field full">
                <label className="ja-label">Current Year / Semester (Optional)</label>
                <select
                  className="ja-select"
                  name="year"
                  value={formData.year}
                  onChange={handleChange}
                >
                  <option value="">Select year</option>
                  {[
                    "1st Year / Sem 1",
                    "1st Year / Sem 2",
                    "2nd Year / Sem 3",
                    "2nd Year / Sem 4",
                    "3rd Year / Sem 5",
                    "3rd Year / Sem 6",
                    "4th Year / Sem 7",
                    "4th Year / Sem 8",
                  ].map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="ja-field full">
              <label className="ja-label">Key Skills *</label>
              <input
                className={`ja-input${errors.skills ? " err" : ""}`}
                name="skills"
                value={formData.skills}
                onChange={handleChange}
                placeholder="React, Node.js, Python, SQL..."
              />
              {errors.skills && <span className="ja-err">{errors.skills}</span>}
            </div>

            <div className="ja-field full">
              <label className="ja-label">Portfolio / LinkedIn / GitHub (Optional)</label>
              <input
                className={`ja-input${errors.portfolioUrl ? " err" : ""}`}
                name="portfolioUrl"
                type="url"
                value={formData.portfolioUrl}
                onChange={handleChange}
                placeholder="https://github.com/username"
              />
              {errors.portfolioUrl && <span className="ja-err">{errors.portfolioUrl}</span>}
            </div>

            <div className="ja-field full">
              <label className="ja-label">Resume (PDF, max 10 MB) *</label>
              <label className={`ja-file-box${errors.resume ? " err" : ""}`}>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  style={{ display: "none" }}
                  onChange={handleFile}
                />
                <span>↑</span>
                {resumeFileName ? (
                  <span className="ja-file-name">{resumeFileName}</span>
                ) : (
                  <span>Click to upload your resume (PDF)</span>
                )}
              </label>
              {errors.resume && <span className="ja-err">{errors.resume}</span>}
            </div>

            <div className="ja-field full">
              <label className="ja-label">Why are you a great fit for this role? *</label>
              <textarea
                rows={5}
                className={`ja-textarea${errors.motivation ? " err" : ""}`}
                name="motivation"
                value={formData.motivation}
                onChange={handleChange}
                placeholder="Share your relevant experience, projects, or why you'd like to join us..."
              />
              {errors.motivation && <span className="ja-err">{errors.motivation}</span>}
            </div>
          </div>

          <label className={`ja-check${errors.confirmed ? " err" : ""}`}>
            <input
              type="checkbox"
              name="confirmed"
              checked={formData.confirmed}
              onChange={handleChange}
              style={{ marginTop: 3 }}
            />
            <span>I confirm that all information provided in this application is accurate and truthful.</span>
          </label>
          {errors.confirmed && (
            <div className="ja-err" style={{ marginTop: -12, marginBottom: 14 }}>
              {errors.confirmed}
            </div>
          )}

          <button type="submit" className="ja-submit" disabled={isSubmitting}>
            {isSubmitting ? "SUBMITTING..." : "SUBMIT APPLICATION"}
          </button>
        </form>
      </div>
    </div>
  );
}
