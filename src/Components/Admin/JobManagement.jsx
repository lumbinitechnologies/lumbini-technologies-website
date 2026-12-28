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

const parseLines = (text) =>
  (text || "")
    .split("\n")
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);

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

  // Create / Edit Modal & View Details Modal
  const [showModal, setShowModal] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [viewingJob, setViewingJob] = useState(null);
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
    if (
      !window.confirm(
        `Delete "${job.title}"? Existing applications will be preserved.`
      )
    ) {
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
      j.location?.toLowerCase().includes(q) ||
      j.description?.toLowerCase().includes(q)
    );
  });

  const fmtDate = (d) => {
    if (!d) return "—";
    const parsed = d.length === 10 ? new Date(`${d}T00:00:00`) : new Date(d);
    if (Number.isNaN(parsed.getTime())) return d;
    return parsed.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="jm-root">
      <style>{`
        .jm-root {
          min-height: 100vh;
          background: transparent;
          color: #e2e8f0;
          font-family: 'Plus Jakarta Sans', sans-serif;
          padding-top: 72px;
          padding-bottom: 5rem;
          overflow-x: hidden;
        }
        .jm-root *, .jm-root *::before, .jm-root *::after {
          box-sizing: border-box;
        }

        /* ── Topbar ── */
        .jm-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
          padding: 16px clamp(16px, 4vw, 40px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(8, 12, 18, 0.94);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          position: sticky;
          top: 70px;
          z-index: 50;
        }
        .jm-title-group {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }
        .jm-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #38bdf8;
          box-shadow: 0 0 12px rgba(56, 189, 248, 0.7);
          flex-shrink: 0;
        }
        .jm-title {
          font-family: 'Syne', sans-serif;
          font-size: 1.05rem;
          font-weight: 800;
          color: #fff;
          letter-spacing: 0.02em;
        }
        .jm-subtitle {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          color: rgba(148, 163, 184, 0.8);
          margin-top: 2px;
        }
        .jm-topbar-actions {
          display: flex;
          gap: 8px;
          align-items: center;
          flex-wrap: wrap;
        }

        .jm-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 9px 15px;
          border-radius: 8px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.18s ease;
          border: 1px solid transparent;
          white-space: nowrap;
        }
        .jm-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .jm-btn-ghost {
          background: rgba(255, 255, 255, 0.05);
          border-color: rgba(255, 255, 255, 0.12);
          color: #cbd5e1;
        }
        .jm-btn-ghost:hover:not(:disabled) {
          color: #facc15;
          border-color: rgba(250, 204, 21, 0.4);
          background: rgba(250, 204, 21, 0.06);
        }
        .jm-btn-primary {
          background: #facc15;
          color: #090d14;
        }
        .jm-btn-primary:hover:not(:disabled) {
          background: #fde047;
          box-shadow: 0 4px 18px rgba(250, 204, 21, 0.28);
          transform: translateY(-1px);
        }

        /* ── Container ── */
        .jm-body {
          padding: 28px clamp(16px, 4vw, 40px);
          max-width: 1280px;
          width: 100%;
          margin: 0 auto;
        }

        /* ── Stats ── */
        .jm-stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
          margin-bottom: 24px;
        }
        .jm-stat {
          background: rgba(10, 14, 22, 0.9);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(255, 255, 255, 0.09);
          border-top: 2px solid var(--stat-accent, #facc15);
          border-radius: 12px;
          padding: 18px 20px;
          min-width: 0;
        }
        .jm-stat-label {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          color: #94a3b8;
          text-transform: uppercase;
          letter-spacing: 0.12em;
          margin-bottom: 8px;
        }
        .jm-stat-num {
          font-family: 'Syne', sans-serif;
          font-size: 2rem;
          font-weight: 800;
          line-height: 1;
          color: var(--stat-accent, #facc15);
        }

        /* ── Toolbar ── */
        .jm-controls {
          display: flex;
          gap: 12px;
          align-items: center;
          flex-wrap: wrap;
          margin-bottom: 20px;
          background: rgba(10, 14, 22, 0.88);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          border: 1px solid rgba(255, 255, 255, 0.09);
          border-radius: 12px;
          padding: 12px;
        }
        .jm-search {
          flex: 1 1 260px;
          min-width: 0;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          padding: 10px 14px;
          color: #f1f5f9;
          font-family: 'Plus Jakarta Sans', sans-serif;
          font-size: 14px;
          outline: none;
          transition: border-color 0.18s;
        }
        .jm-search::placeholder { color: #64748b; }
        .jm-search:focus { border-color: rgba(250, 204, 21, 0.5); }

        .jm-tabs {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .jm-tab {
          padding: 8px 14px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.09);
          color: #94a3b8;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          cursor: pointer;
          transition: all 0.18s;
        }
        .jm-tab:hover { color: #f8fafc; }
        .jm-tab.active {
          background: rgba(250, 204, 21, 0.14);
          border-color: rgba(250, 204, 21, 0.45);
          color: #facc15;
        }

        /* ── Compact Job Cards List ── */
        .jm-list {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 12px;
        }
        .jm-card {
          background: rgba(10, 14, 22, 0.92);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          padding: 16px 20px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 0;
          max-width: 100%;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
          transition: border-color 0.18s ease;
        }
        .jm-card:hover {
          border-color: rgba(250, 204, 21, 0.32);
        }
        .jm-card.closed {
          border-color: rgba(248, 113, 113, 0.22);
          opacity: 0.85;
        }

        .jm-card-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 14px;
          flex-wrap: wrap;
        }
        .jm-card-heading {
          flex: 1 1 280px;
          min-width: 0;
        }
        .jm-title-row {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          margin-bottom: 6px;
        }
        .jm-card-title {
          font-family: 'Syne', sans-serif;
          font-size: 1.08rem;
          font-weight: 800;
          color: #ffffff;
          line-height: 1.3;
          overflow-wrap: anywhere;
          word-break: break-word;
          margin: 0;
          cursor: pointer;
          transition: color 0.15s;
        }
        .jm-card-title:hover { color: #facc15; }

        .jm-status {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
          border-radius: 999px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.06em;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .jm-status.open {
          background: rgba(57, 255, 20, 0.12);
          color: #4ade80;
          border: 1px solid rgba(74, 222, 128, 0.35);
        }
        .jm-status.closed {
          background: rgba(248, 113, 113, 0.12);
          color: #f87171;
          border: 1px solid rgba(248, 113, 113, 0.35);
        }

        .jm-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 10.5px;
        }
        .jm-chip {
          padding: 3px 8px;
          border-radius: 5px;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #cbd5e1;
          overflow-wrap: anywhere;
          word-break: break-word;
          max-width: 100%;
        }
        .jm-chip.type {
          color: #38bdf8;
          border-color: rgba(56, 189, 248, 0.3);
          background: rgba(56, 189, 248, 0.09);
          font-weight: 700;
        }
        .jm-chip.salary {
          color: #facc15;
          border-color: rgba(250, 204, 21, 0.28);
          background: rgba(250, 204, 21, 0.08);
        }

        .jm-desc-preview {
          font-size: 13px;
          line-height: 1.55;
          color: #94a3b8;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          overflow-wrap: anywhere;
          word-break: break-word;
          margin: 0;
        }

        .jm-card-footer {
          padding-top: 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.07);
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }
        .jm-dates {
          display: flex;
          gap: 14px;
          flex-wrap: wrap;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          color: #64748b;
        }
        .jm-actions {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
          align-items: center;
        }
        .jm-act {
          padding: 6px 12px;
          border-radius: 7px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          font-weight: 700;
          border: 1px solid transparent;
          cursor: pointer;
          transition: all 0.16s ease;
          white-space: nowrap;
        }
        .jm-act:disabled { opacity: 0.45; cursor: not-allowed; }
        .jm-act-view {
          background: rgba(255, 255, 255, 0.06);
          border-color: rgba(255, 255, 255, 0.15);
          color: #e2e8f0;
        }
        .jm-act-view:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.12);
          color: #fff;
        }
        .jm-act-edit {
          background: rgba(250, 204, 21, 0.1);
          border-color: rgba(250, 204, 21, 0.3);
          color: #facc15;
        }
        .jm-act-edit:hover:not(:disabled) { background: rgba(250, 204, 21, 0.2); }
        .jm-act-toggle {
          background: rgba(56, 189, 248, 0.1);
          border-color: rgba(56, 189, 248, 0.3);
          color: #38bdf8;
        }
        .jm-act-toggle:hover:not(:disabled) { background: rgba(56, 189, 248, 0.2); }
        .jm-act-del {
          background: rgba(248, 113, 113, 0.1);
          border-color: rgba(248, 113, 113, 0.3);
          color: #f87171;
        }
        .jm-act-del:hover:not(:disabled) { background: rgba(248, 113, 113, 0.2); }

        .jm-apps-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 12px;
          border-radius: 7px;
          background: rgba(74, 222, 128, 0.1);
          border: 1px solid rgba(74, 222, 128, 0.3);
          color: #4ade80;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.16s ease;
        }
        .jm-apps-btn:hover { background: rgba(74, 222, 128, 0.2); }

        /* ── View Details Modal Sections ── */
        .jm-section { min-width: 0; margin-bottom: 16px; }
        .jm-section:last-child { margin-bottom: 0; }
        .jm-section-label {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: #94a3b8;
          margin-bottom: 8px;
        }
        .jm-section-label.yellow { color: #facc15; }
        .jm-section-label.green { color: #4ade80; }
        .jm-desc-full {
          font-size: 13.5px;
          line-height: 1.7;
          color: #e2e8f0;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
          word-break: break-word;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.07);
          border-radius: 10px;
          padding: 14px 16px;
        }
        .jm-list-box {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.07);
          border-radius: 10px;
          padding: 14px 16px;
          min-width: 0;
        }
        .jm-bullets {
          margin: 0;
          padding-left: 18px;
          font-size: 13.5px;
          line-height: 1.65;
          color: #cbd5e1;
        }
        .jm-bullets li {
          margin-bottom: 4px;
          overflow-wrap: anywhere;
          word-break: break-word;
        }
        .jm-bullets li:last-child { margin-bottom: 0; }

        .jm-empty {
          text-align: center;
          padding: 64px 24px;
          background: rgba(10, 14, 22, 0.88);
          border: 1px dashed rgba(250, 204, 21, 0.22);
          border-radius: 14px;
          color: #94a3b8;
          font-family: 'JetBrains Mono', monospace;
          font-size: 13px;
        }

        /* ── Create / Edit Modal ── */
        .jm-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(2, 6, 12, 0.82);
          z-index: 1200;
          display: flex;
          align-items: center;
          justify-content: center;
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          padding: 20px;
        }
        .jm-modal {
          background: #0c111a;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 16px;
          width: min(720px, 100%);
          max-height: 90vh;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
        }
        .jm-modal-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 18px 24px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          flex-shrink: 0;
        }
        .jm-modal-title {
          font-family: 'Syne', sans-serif;
          font-size: 1.15rem;
          font-weight: 800;
          color: #fff;
        }
        .jm-close {
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.14);
          color: #cbd5e1;
          width: 32px;
          height: 32px;
          border-radius: 8px;
          cursor: pointer;
          font-size: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.18s;
        }
        .jm-close:hover {
          color: #f87171;
          border-color: rgba(248, 113, 113, 0.45);
          background: rgba(248, 113, 113, 0.1);
        }
        .jm-modal-form {
          display: flex;
          flex-direction: column;
          min-height: 0;
          flex: 1;
        }
        .jm-modal-scroll {
          padding: 20px 24px;
          overflow-y: auto;
          flex: 1;
        }
        .jm-form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }
        .jm-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
        }
        .jm-field.full { grid-column: 1 / -1; }
        .jm-label {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          font-weight: 700;
          color: rgba(250, 204, 21, 0.85);
          text-transform: uppercase;
          letter-spacing: 0.1em;
        }
        .jm-input, .jm-select, .jm-textarea {
          width: 100%;
          min-width: 0;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 8px;
          padding: 10px 12px;
          color: #f1f5f9;
          font-size: 13.5px;
          font-family: 'Plus Jakarta Sans', sans-serif;
          outline: none;
          color-scheme: dark;
          transition: border-color 0.18s;
        }
        .jm-input:focus, .jm-select:focus, .jm-textarea:focus {
          border-color: rgba(250, 204, 21, 0.55);
        }
        .jm-select option { background: #0c121d; color: #fff; }
        .jm-textarea {
          resize: vertical;
          line-height: 1.6;
        }
        .jm-check {
          display: flex;
          align-items: center;
          gap: 8px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          color: #cbd5e1;
          margin-top: 16px;
          cursor: pointer;
        }
        .jm-modal-foot {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
          padding: 14px 24px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(255, 255, 255, 0.02);
          flex-shrink: 0;
        }

        .jm-toast {
          position: fixed;
          bottom: 28px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 1300;
          padding: 10px 22px;
          border-radius: 999px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          font-weight: 700;
          white-space: nowrap;
          box-shadow: 0 8px 28px rgba(0, 0, 0, 0.5);
        }
        .jm-toast.success { background: #4ade80; color: #052e16; }
        .jm-toast.error { background: #f87171; color: #450a0a; }

        @media (max-width: 900px) {
          .jm-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .jm-topbar { top: 60px; }
        }
        @media (max-width: 640px) {
          .jm-form-grid { grid-template-columns: minmax(0, 1fr); }
          .jm-card { padding: 14px 16px; }
          .jm-actions { width: 100%; }
          .jm-act { flex: 1; text-align: center; }
        }
      `}</style>

      {/* Topbar */}
      <div className="jm-topbar">
        <div className="jm-title-group">
          <div className="jm-dot" />
          <div>
            <div className="jm-title">Job Postings</div>
            <div className="jm-subtitle">Manage open roles &amp; applicants</div>
          </div>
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
          <div className="jm-stat" style={{ "--stat-accent": "#facc15" }}>
            <div className="jm-stat-label">Total Postings</div>
            <div className="jm-stat-num">{jobs.length}</div>
          </div>
          <div className="jm-stat" style={{ "--stat-accent": "#4ade80" }}>
            <div className="jm-stat-label">Open Positions</div>
            <div className="jm-stat-num">{openCount}</div>
          </div>
          <div className="jm-stat" style={{ "--stat-accent": "#f87171" }}>
            <div className="jm-stat-label">Closed</div>
            <div className="jm-stat-num">{closedCount}</div>
          </div>
          <div className="jm-stat" style={{ "--stat-accent": "#38bdf8" }}>
            <div className="jm-stat-label">Job Applications</div>
            <div className="jm-stat-num">{totalJobApps}</div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="jm-controls">
          <input
            className="jm-search"
            placeholder="Search by title, department, location, or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="jm-tabs">
            {[
              { key: "all", label: `All (${jobs.length})` },
              { key: "open", label: `Open (${openCount})` },
              { key: "closed", label: `Closed (${closedCount})` },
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
          <div className="jm-list">
            {filtered.map((job) => {
              const count = appCounts[job.id] || 0;
              const busy = actingId === job.id;

              return (
                <article
                  key={job.id}
                  className={`jm-card${job.is_active ? "" : " closed"}`}
                >
                  <div className="jm-card-top">
                    <div className="jm-card-heading">
                      <div className="jm-title-row">
                        <h2
                          className="jm-card-title"
                          onClick={() => setViewingJob(job)}
                        >
                          {job.title}
                        </h2>
                        <span className={`jm-status ${job.is_active ? "open" : "closed"}`}>
                          {job.is_active ? "● OPEN" : "○ CLOSED"}
                        </span>
                      </div>
                      <div className="jm-meta">
                        <span className="jm-chip type">
                          {formatEmploymentType(job.employment_type)}
                        </span>
                        {job.department && <span className="jm-chip">{job.department}</span>}
                        {job.location && <span className="jm-chip">{job.location}</span>}
                        {job.experience && <span className="jm-chip">{job.experience}</span>}
                        {job.salary_range && (
                          <span className="jm-chip salary">{job.salary_range}</span>
                        )}
                      </div>
                    </div>

                    <button
                      className="jm-apps-btn"
                      onClick={() =>
                        navigate(`/admin-dashboard?jobId=${encodeURIComponent(job.id)}`)
                      }
                    >
                      {count} Applicant{count === 1 ? "" : "s"} →
                    </button>
                  </div>

                  <p className="jm-desc-preview">{job.description}</p>

                  <div className="jm-card-footer">
                    <div className="jm-dates">
                      <span>Posted: {fmtDate(job.created_at)}</span>
                      {job.apply_deadline && (
                        <span>Deadline: {fmtDate(job.apply_deadline)}</span>
                      )}
                    </div>

                    <div className="jm-actions">
                      <button
                        className="jm-act jm-act-view"
                        onClick={() => setViewingJob(job)}
                      >
                        View Details
                      </button>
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
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* View Details Modal */}
      {viewingJob && (() => {
        const vResp = parseLines(viewingJob.responsibilities);
        const vReq = parseLines(viewingJob.requirements);
        const vCount = appCounts[viewingJob.id] || 0;
        return (
          <div className="jm-modal-overlay" onClick={() => setViewingJob(null)}>
            <div className="jm-modal" onClick={(e) => e.stopPropagation()}>
              <div className="jm-modal-head">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="jm-title-row" style={{ marginBottom: 8 }}>
                    <div className="jm-modal-title" style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}>
                      {viewingJob.title}
                    </div>
                    <span className={`jm-status ${viewingJob.is_active ? "open" : "closed"}`}>
                      {viewingJob.is_active ? "● OPEN" : "○ CLOSED"}
                    </span>
                  </div>
                  <div className="jm-meta">
                    <span className="jm-chip type">{formatEmploymentType(viewingJob.employment_type)}</span>
                    {viewingJob.department && <span className="jm-chip">{viewingJob.department}</span>}
                    {viewingJob.location && <span className="jm-chip">{viewingJob.location}</span>}
                    {viewingJob.experience && <span className="jm-chip">{viewingJob.experience}</span>}
                    {viewingJob.salary_range && <span className="jm-chip salary">{viewingJob.salary_range}</span>}
                  </div>
                </div>
                <button
                  type="button"
                  className="jm-close"
                  aria-label="Close details"
                  onClick={() => setViewingJob(null)}
                >
                  ✕
                </button>
              </div>

              <div className="jm-modal-scroll">
                <div className="jm-section">
                  <div className="jm-section-label">Description</div>
                  <div className="jm-desc-full">{viewingJob.description}</div>
                </div>

                {vResp.length > 0 && (
                  <div className="jm-section">
                    <div className="jm-list-box">
                      <div className="jm-section-label yellow">Responsibilities</div>
                      <ul className="jm-bullets">
                        {vResp.map((item, idx) => <li key={idx}>{item}</li>)}
                      </ul>
                    </div>
                  </div>
                )}

                {vReq.length > 0 && (
                  <div className="jm-section">
                    <div className="jm-list-box">
                      <div className="jm-section-label green">Requirements</div>
                      <ul className="jm-bullets">
                        {vReq.map((item, idx) => <li key={idx}>{item}</li>)}
                      </ul>
                    </div>
                  </div>
                )}

                <div className="jm-dates" style={{ marginTop: 12 }}>
                  <span>Posted: {fmtDate(viewingJob.created_at)}</span>
                  {viewingJob.apply_deadline && (
                    <span>Deadline: {fmtDate(viewingJob.apply_deadline)}</span>
                  )}
                  {viewingJob.created_by && <span>By: {viewingJob.created_by}</span>}
                </div>
              </div>

              <div className="jm-modal-foot">
                <button
                  type="button"
                  className="jm-btn jm-btn-ghost"
                  onClick={() => setViewingJob(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="jm-apps-btn"
                  style={{ padding: "9px 14px" }}
                  onClick={() => {
                    const id = viewingJob.id;
                    setViewingJob(null);
                    navigate(`/admin-dashboard?jobId=${encodeURIComponent(id)}`);
                  }}
                >
                  {vCount} Applicant{vCount === 1 ? "" : "s"} →
                </button>
                <button
                  type="button"
                  className="jm-btn jm-btn-primary"
                  onClick={() => {
                    const jobToEdit = viewingJob;
                    setViewingJob(null);
                    openEditModal(jobToEdit);
                  }}
                >
                  Edit Job
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="jm-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="jm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="jm-modal-head">
              <div className="jm-modal-title">
                {editingJob ? "Edit Job Posting" : "Post New Job"}
              </div>
              <button
                type="button"
                className="jm-close"
                aria-label="Close modal"
                onClick={() => setShowModal(false)}
              >
                ✕
              </button>
            </div>

            <form className="jm-modal-form" onSubmit={handleSave}>
              <div className="jm-modal-scroll">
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
                      rows={5}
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
              </div>

              <div className="jm-modal-foot">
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
