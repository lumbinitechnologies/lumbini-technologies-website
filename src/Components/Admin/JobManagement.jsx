import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  EMPLOYMENT_TYPES,
  createJob,
  deleteJob,
  formatEmploymentType,
  getAllJobs,
  getApplicationCountsByJob,
  updateJob,
} from "../../services/jobs";

const EMPTY_FORM = {
  title: "",
  department: "",
  location: "Vijayawada / Hybrid",
  employmentType: "FULL_TIME",
  experience: "",
  salaryRange: "",
  applyDeadline: "",
  description: "",
  requirements: "",
  responsibilities: "",
  isActive: true,
};

export default function JobManagement() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [jobs, setJobs] = useState([]);
  const [appCounts, setAppCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [actingId, setActingId] = useState(null);
  const [toast, setToast] = useState({ msg: "", type: "" });
  const [filter, setFilter] = useState("all"); // all | open | closed
  const [search, setSearch] = useState("");

  // Create / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: "", type: "" }), 4000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [jobsRes, countsRes] = await Promise.all([
        getAllJobs(),
        getApplicationCountsByJob(),
      ]);
      if (jobsRes.error) {
        setLoadError(jobsRes.error);
        setJobs([]);
      } else {
        setJobs(jobsRes.data);
      }
      setAppCounts(countsRes.data || {});
    } catch (err) {
      setLoadError(err.message || "Failed to load job postings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingJob(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEditModal = (job) => {
    setEditingJob(job);
    setForm({
      title: job.title || "",
      department: job.department || "",
      location: job.location || "",
      employmentType: job.employment_type || "FULL_TIME",
      experience: job.experience || "",
      salaryRange: job.salary_range || "",
      applyDeadline: job.apply_deadline || "",
      description: job.description || "",
      requirements: job.requirements || "",
      responsibilities: job.responsibilities || "",
      isActive: !!job.is_active,
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      showToast("Title and description are required.", "error");
      return;
    }

    setSaving(true);
    try {
      if (editingJob) {
        const { error } = await updateJob(editingJob.id, {
          title: form.title.trim(),
          department: form.department.trim() || null,
          location: form.location.trim() || "Vijayawada / Hybrid",
          employment_type: form.employmentType,
          experience: form.experience.trim() || null,
          salary_range: form.salaryRange.trim() || null,
          apply_deadline: form.applyDeadline || null,
          description: form.description.trim(),
          requirements: form.requirements.trim() || null,
          responsibilities: form.responsibilities.trim() || null,
          is_active: !!form.isActive,
        });
        if (error) throw new Error(error);
        showToast("Job posting updated.");
      } else {
        const { error } = await createJob({
          ...form,
          createdBy: user?.email || null,
        });
        if (error) throw new Error(error);
        showToast("Job posting published!");
      }
      setShowModal(false);
      setEditingJob(null);
      setForm(EMPTY_FORM);
      await loadData();
    } catch (err) {
      showToast(err.message || "Could not save job posting.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (job) => {
    setActingId(job.id);
    const { error } = await updateJob(job.id, { is_active: !job.is_active });
    setActingId(null);
    if (error) {
      showToast(error, "error");
    } else {
      showToast(job.is_active ? "Job closed." : "Job reopened.");
      loadData();
    }
  };

  const handleDelete = async (job) => {
    if (!window.confirm(`Delete "${job.title}"? Existing applications will be preserved.`)) {
      return;
    }
    setActingId(job.id);
    const { error } = await deleteJob(job.id);
    setActingId(null);
    if (error) {
      showToast(error, "error");
    } else {
      showToast("Job posting deleted.");
      loadData();
    }
  };

  const openCount = jobs.filter((j) => j.is_active).length;
  const closedCount = jobs.length - openCount;
  const totalJobApps = Object.values(appCounts).reduce((sum, n) => sum + n, 0);

  const filtered = jobs.filter((j) => {
    if (filter === "open" && !j.is_active) return false;
    if (filter === "closed" && j.is_active) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      j.title?.toLowerCase().includes(q) ||
      j.department?.toLowerCase().includes(q) ||
      j.location?.toLowerCase().includes(q)
    );
  });

  const fmtDate = (d) =>
    d
      ? new Date(d).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "—";

  return (
    <div className="jm-root">
      <style>{`
        .jm-root {
          min-height: 100vh;
          background: transparent;
          color: #e2e8f0;
          font-family: 'Syne', sans-serif;
          padding-top: 70px;
          padding-bottom: 5rem;
        }
        .jm-topbar {
          display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
          padding: 18px 36px;
          border-bottom: 1px solid rgba(250,204,21,0.08);
          background: rgba(4,4,4,0.88);
          backdrop-filter: blur(10px);
          position: sticky; top: 70px; z-index: 50;
        }
        .jm-title {
          display: flex; align-items: center; gap: 10px;
          font-size: 1rem; font-weight: 800; color: #fff; letter-spacing: 0.04em;
        }
        .jm-dot {
          width: 10px; height: 10px; border-radius: 50%;
          background: #38bdf8; box-shadow: 0 0 10px rgba(56,189,248,0.6);
        }
        .jm-topbar-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
        .jm-btn {
          display: inline-flex; align-items: center; gap: 6px;
          padding: 8px 14px; border-radius: 8px;
          font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700;
          cursor: pointer; transition: all 0.2s; border: 1px solid transparent; white-space: nowrap;
        }
        .jm-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .jm-btn-ghost {
          background: rgba(255,255,255,0.03); border-color: rgba(255,255,255,0.09); color: #94a3b8;
        }
        .jm-btn-ghost:hover:not(:disabled) { color: #facc15; border-color: rgba(250,204,21,0.3); }
        .jm-btn-primary {
          background: #facc15; color: #000;
        }
        .jm-btn-primary:hover:not(:disabled) {
          background: #fde047; box-shadow: 0 0 20px rgba(250,204,21,0.25);
        }

        .jm-body { padding: 32px 36px; max-width: 1360px; margin: 0 auto; }

        .jm-stats {
          display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px;
        }
        .jm-stat {
          background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.06);
          border-radius: 10px; padding: 16px 20px;
        }
        .jm-stat-label {
          font-family: 'JetBrains Mono', monospace; font-size: 10px;
          color: rgba(255,255,255,0.35); text-transform: uppercase; letter-spacing: 0.12em; margin-bottom: 6px;
        }
        .jm-stat-num { font-size: 1.9rem; font-weight: 800; line-height: 1; }

        .jm-controls {
          display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 20px;
        }
        .jm-search {
          flex: 1; min-width: 220px;
          background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08);
          border-radius: 8px; padding: 10px 16px; color: #e2e8f0;
          font-family: 'Syne', sans-serif; font-size: 14px; outline: none;
        }
        .jm-search:focus { border-color: rgba(250,204,21,0.35); }
        .jm-tabs { display: flex; gap: 6px; }
        .jm-tab {
          padding: 7px 14px; border-radius: 8px;
          background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.08);
          color: #94a3b8; font-family: 'JetBrains Mono', monospace; font-size: 11px;
          font-weight: 700; text-transform: uppercase; cursor: pointer; transition: all 0.2s;
        }
        .jm-tab.active {
          background: rgba(250,204,21,0.1); border-color: rgba(250,204,21,0.35); color: #facc15;
        }

        .jm-grid {
          display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 16px;
        }
        .jm-card {
          background: rgba(8,12,18,0.82); backdrop-filter: blur(8px);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 12px; padding: 20px;
          display: flex; flex-direction: column; gap: 12px;
          transition: border-color 0.2s;
        }
        .jm-card:hover { border-color: rgba(250,204,21,0.28); }
        .jm-card.closed { opacity: 0.72; }
        .jm-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
        .jm-card-title { font-size: 1.05rem; font-weight: 800; color: #fff; line-height: 1.3; }
        .jm-status {
          display: inline-flex; align-items: center; gap: 5px;
          padding: 3px 10px; border-radius: 999px;
          font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 700;
          white-space: nowrap; flex-shrink: 0;
        }
        .jm-status.open {
          background: rgba(57,255,20,0.1); color: #39ff14; border: 1px solid rgba(57,255,20,0.25);
        }
        .jm-status.closed {
          background: rgba(248,113,113,0.1); color: #f87171; border: 1px solid rgba(248,113,113,0.25);
        }
        .jm-meta {
          display: flex; flex-wrap: wrap; gap: 6px;
          font-family: 'JetBrains Mono', monospace; font-size: 11px;
        }
        .jm-chip {
          padding: 3px 9px; border-radius: 6px;
          background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
          color: #cbd5e1;
        }
        .jm-chip.type { color: #38bdf8; border-color: rgba(56,189,248,0.25); background: rgba(56,189,248,0.06); }
        .jm-desc {
          font-size: 13px; color: #94a3b8; line-height: 1.55;
          display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
        }
        .jm-footer-meta {
          display: flex; justify-content: space-between; align-items: center;
          font-family: 'JetBrains Mono', monospace; font-size: 11px; color: rgba(255,255,255,0.35);
          border-top: 1px solid rgba(255,255,255,0.06); padding-top: 12px;
        }
        .jm-apps-link {
          background: none; border: none; color: #facc15;
          font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 700;
          cursor: pointer; padding: 0;
        }
        .jm-apps-link:hover { text-decoration: underline; }
        .jm-actions { display: flex; gap: 6px; flex-wrap: wrap; }
        .jm-act {
          flex: 1; min-width: 72px; padding: 6px 10px; border-radius: 6px;
          font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 600;
          border: 1px solid transparent; cursor: pointer; transition: all 0.2s;
        }
        .jm-act:disabled { opacity: 0.45; cursor: not-allowed; }
        .jm-act-edit { background: rgba(250,204,21,0.08); border-color: rgba(250,204,21,0.25); color: #facc15; }
        .jm-act-edit:hover:not(:disabled) { background: rgba(250,204,21,0.16); }
        .jm-act-toggle { background: rgba(56,189,248,0.08); border-color: rgba(56,189,248,0.25); color: #38bdf8; }
        .jm-act-toggle:hover:not(:disabled) { background: rgba(56,189,248,0.16); }
        .jm-act-del { background: rgba(248,113,113,0.08); border-color: rgba(248,113,113,0.25); color: #f87171; }
        .jm-act-del:hover:not(:disabled) { background: rgba(248,113,113,0.16); }

        .jm-empty {
          text-align: center; padding: 64px 20px;
          background: rgba(255,255,255,0.015); border: 1px dashed rgba(250,204,21,0.15);
          border-radius: 12px; color: rgba(255,255,255,0.35);
          font-family: 'JetBrains Mono', monospace; font-size: 13px;
        }

        /* Modal */
        .jm-modal-overlay {
          position: fixed; inset: 0; background: rgba(0,0,0,0.82);
          z-index: 1200; display: flex; align-items: center; justify-content: center;
          backdrop-filter: blur(5px); padding: 18px; overflow-y: auto;
        }
        .jm-modal {
          background: #0a0f16; border: 1px solid rgba(250,204,21,0.22);
          border-radius: 14px; width: min(680px, 100%); max-height: 90vh; overflow-y: auto;
          padding: 26px;
        }
        .jm-modal-head {
          display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px;
        }
        .jm-modal-title { font-size: 1.15rem; font-weight: 800; color: #fff; }
        .jm-close {
          background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12);
          color: #94a3b8; width: 30px; height: 30px; border-radius: 6px; cursor: pointer; font-size: 15px;
        }
        .jm-close:hover { color: #f87171; border-color: rgba(248,113,113,0.35); }
        .jm-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .jm-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
        .jm-field.full { grid-column: 1 / -1; }
        .jm-label {
          font-family: 'JetBrains Mono', monospace; font-size: 10px;
          color: rgba(250,204,21,0.7); text-transform: uppercase; letter-spacing: 0.1em;
        }
        .jm-input, .jm-select, .jm-textarea {
          width: 100%; background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.1); border-radius: 8px;
          padding: 9px 12px; color: #e2e8f0; font-size: 13px;
          font-family: 'Plus Jakarta Sans', sans-serif; outline: none; color-scheme: dark;
        }
        .jm-input:focus, .jm-select:focus, .jm-textarea:focus {
          border-color: rgba(250,204,21,0.45);
        }
        .jm-select option { background: #0c121d; color: #fff; }
        .jm-textarea { resize: vertical; line-height: 1.5; }
        .jm-check {
          display: flex; align-items: center; gap: 8px;
          font-family: 'JetBrains Mono', monospace; font-size: 12px; color: #cbd5e1;
          margin: 6px 0 18px; cursor: pointer;
        }
        .jm-modal-actions { display: flex; gap: 10px; justify-content: flex-end; }

        .jm-toast {
          position: fixed; bottom: 28px; left: 50%; transform: translateX(-50%);
          z-index: 1300; padding: 10px 22px; border-radius: 999px;
          font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700;
          white-space: nowrap;
        }
        .jm-toast.success { background: #39ff14; color: #000; }
        .jm-toast.error { background: #f87171; color: #000; }

        @media (max-width: 900px) {
          .jm-stats { grid-template-columns: repeat(2, 1fr); }
          .jm-topbar { top: 60px; padding: 14px 16px; }
          .jm-body { padding: 20px 16px; }
          .jm-grid { grid-template-columns: 1fr; }
          .jm-form-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      {/* Topbar */}
      <div className="jm-topbar">
        <div className="jm-title">
          <div className="jm-dot" />
          Job Postings
        </div>
        <div className="jm-topbar-actions">
          <button
            className="jm-btn jm-btn-ghost"
            onClick={() => navigate("/admin-dashboard")}
          >
            ← Admin Dashboard
          </button>
          <button className="jm-btn jm-btn-ghost" onClick={loadData}>
            ↻ Refresh
          </button>
          <button className="jm-btn jm-btn-primary" onClick={openCreateModal}>
            + Post New Job
          </button>
        </div>
      </div>

      <div className="jm-body">
        {/* Stats */}
        <div className="jm-stats">
          <div className="jm-stat">
            <div className="jm-stat-label">Total Postings</div>
            <div className="jm-stat-num" style={{ color: "#facc15" }}>{jobs.length}</div>
          </div>
          <div className="jm-stat">
            <div className="jm-stat-label">Open Positions</div>
            <div className="jm-stat-num" style={{ color: "#39ff14" }}>{openCount}</div>
          </div>
          <div className="jm-stat">
            <div className="jm-stat-label">Closed</div>
            <div className="jm-stat-num" style={{ color: "#f87171" }}>{closedCount}</div>
          </div>
          <div className="jm-stat">
            <div className="jm-stat-label">Job Applications</div>
            <div className="jm-stat-num" style={{ color: "#38bdf8" }}>{totalJobApps}</div>
          </div>
        </div>

        {/* Controls */}
        <div className="jm-controls">
          <input
            className="jm-search"
            placeholder="Search by title, department, or location..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="jm-tabs">
            {[
              { key: "all", label: "All" },
              { key: "open", label: "Open" },
              { key: "closed", label: "Closed" },
            ].map((t) => (
              <button
                key={t.key}
                className={`jm-tab${filter === t.key ? " active" : ""}`}
                onClick={() => setFilter(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="jm-empty" style={{ color: "#facc15" }}>
            // Loading job postings...
          </div>
        ) : loadError ? (
          <div className="jm-empty" style={{ color: "#f87171" }}>
            // Could not load jobs: {loadError}
          </div>
        ) : filtered.length === 0 ? (
          <div className="jm-empty">
            <p style={{ marginBottom: 14 }}>
              // {jobs.length === 0 ? "No job postings yet." : "No matching job postings."}
            </p>
            {jobs.length === 0 && (
              <button className="jm-btn jm-btn-primary" onClick={openCreateModal}>
                + Post Your First Job
              </button>
            )}
          </div>
        ) : (
          <div className="jm-grid">
            {filtered.map((job) => {
              const count = appCounts[job.id] || 0;
              const busy = actingId === job.id;
              return (
                <div key={job.id} className={`jm-card${job.is_active ? "" : " closed"}`}>
                  <div className="jm-card-top">
                    <div className="jm-card-title">{job.title}</div>
                    <span className={`jm-status ${job.is_active ? "open" : "closed"}`}>
                      {job.is_active ? "● OPEN" : "○ CLOSED"}
                    </span>
                  </div>

                  <div className="jm-meta">
                    <span className="jm-chip type">{formatEmploymentType(job.employment_type)}</span>
                    {job.department && <span className="jm-chip">{job.department}</span>}
                    {job.location && <span className="jm-chip">{job.location}</span>}
                    {job.experience && <span className="jm-chip">{job.experience}</span>}
                    {job.salary_range && <span className="jm-chip">{job.salary_range}</span>}
                  </div>

                  <div className="jm-desc">{job.description}</div>

                  <div className="jm-footer-meta">
                    <span>
                      Posted {fmtDate(job.created_at)}
                      {job.apply_deadline ? ` · Due ${fmtDate(job.apply_deadline)}` : ""}
                    </span>
                    <button
                      className="jm-apps-link"
                      onClick={() => navigate(`/admin-dashboard?jobId=${encodeURIComponent(job.id)}`)}
                    >
                      {count} applicant{count === 1 ? "" : "s"} →
                    </button>
                  </div>

                  <div className="jm-actions">
                    <button
                      className="jm-act jm-act-edit"
                      disabled={busy}
                      onClick={() => openEditModal(job)}
                    >
                      Edit
                    </button>
                    <button
                      className="jm-act jm-act-toggle"
                      disabled={busy}
                      onClick={() => handleToggleActive(job)}
                    >
                      {job.is_active ? "Close" : "Reopen"}
                    </button>
                    <button
                      className="jm-act jm-act-del"
                      disabled={busy}
                      onClick={() => handleDelete(job)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="jm-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="jm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="jm-modal-head">
              <div className="jm-modal-title">
                {editingJob ? "Edit Job Posting" : "Post New Job"}
              </div>
              <button className="jm-close" onClick={() => setShowModal(false)}>✕</button>
            </div>

            <form onSubmit={handleSave}>
              <div className="jm-form-grid">
                <div className="jm-field full">
                  <label className="jm-label">Job Title *</label>
                  <input
                    className="jm-input"
                    required
                    placeholder="e.g. Full-Stack Software Engineer"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>

                <div className="jm-field">
                  <label className="jm-label">Department</label>
                  <input
                    className="jm-input"
                    placeholder="e.g. Engineering, AI/ML, Design"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                  />
                </div>

                <div className="jm-field">
                  <label className="jm-label">Employment Type</label>
                  <select
                    className="jm-select"
                    value={form.employmentType}
                    onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                  >
                    {EMPLOYMENT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>

                <div className="jm-field">
                  <label className="jm-label">Location</label>
                  <input
                    className="jm-input"
                    placeholder="e.g. Vijayawada / Hybrid / Remote"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                  />
                </div>

                <div className="jm-field">
                  <label className="jm-label">Experience</label>
                  <input
                    className="jm-input"
                    placeholder="e.g. Fresher / 0-2 Years"
                    value={form.experience}
                    onChange={(e) => setForm({ ...form, experience: e.target.value })}
                  />
                </div>

                <div className="jm-field">
                  <label className="jm-label">Salary / Stipend (Optional)</label>
                  <input
                    className="jm-input"
                    placeholder="e.g. ₹4–6 LPA / Competitive"
                    value={form.salaryRange}
                    onChange={(e) => setForm({ ...form, salaryRange: e.target.value })}
                  />
                </div>

                <div className="jm-field">
                  <label className="jm-label">Application Deadline (Optional)</label>
                  <input
                    type="date"
                    className="jm-input"
                    value={form.applyDeadline}
                    onChange={(e) => setForm({ ...form, applyDeadline: e.target.value })}
                  />
                </div>

                <div className="jm-field full">
                  <label className="jm-label">Description *</label>
                  <textarea
                    rows={4}
                    required
                    className="jm-textarea"
                    placeholder="Describe the role, team, and impact..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>

                <div className="jm-field full">
                  <label className="jm-label">Requirements (one per line)</label>
                  <textarea
                    rows={4}
                    className="jm-textarea"
                    placeholder={"Proficiency in React & Node.js\nStrong understanding of SQL / Supabase\nGood communication skills"}
                    value={form.requirements}
                    onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                  />
                </div>

                <div className="jm-field full">
                  <label className="jm-label">Responsibilities (one per line, optional)</label>
                  <textarea
                    rows={3}
                    className="jm-textarea"
                    placeholder={"Build and maintain web applications\nCollaborate in sprint reviews"}
                    value={form.responsibilities}
                    onChange={(e) => setForm({ ...form, responsibilities: e.target.value })}
                  />
                </div>
              </div>

              <label className="jm-check">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                Publish immediately (visible on Careers page)
              </label>

              <div className="jm-modal-actions">
                <button
                  type="button"
                  className="jm-btn jm-btn-ghost"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="jm-btn jm-btn-primary"
                  disabled={saving}
                >
                  {saving ? "Saving..." : editingJob ? "Save Changes" : "Publish Job"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast.msg && (
        <div className={`jm-toast ${toast.type}`}>{toast.msg}</div>
      )}
    </div>
  );
}
