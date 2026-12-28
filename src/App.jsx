import React, { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { motion } from "framer-motion";

import { AuthProvider, useAuth } from "./context/AuthContext";

import Navbar from "./Components/Navbar/Navbar";
import Footer from "./Components/Footer/Footer";
import AdminRoute from "./Components/Admin/AdminRoute";
import MouseFollower from "./Components/Effects/MouseFollower";
import MouseParallax from "./Components/Effects/MouseParallax";
import CustomCursor from "./Components/Effects/CustomCursor";
import AnimatedBackground from "./Components/Effects/AnimatedBackground";

// Exported lazy loaders so buttons/menus can prefetch routes on hover
const loadAdminDashboard = () => import("./Components/Admin/AdminDashboard");
const loadAnalyticsDashboard = () => import("./Components/Admin/AnalyticsDashboard");
const loadBlogManagement = () => import("./Components/Admin/BlogManagement");
const loadTimesheetManagement = () => import("./Components/Admin/TimesheetManagement");
const loadJobManagement = () => import("./Components/Admin/JobManagement");

const Home = lazy(() => import("./Components/Home/Home"));
const About = lazy(() => import("./Components/About/About"));
const ServicePage = lazy(() => import("./Components/ServicePage/ServicePage"));
const Gallery = lazy(() => import("./Components/Gallery/Gallery"));
const Career = lazy(() => import("./Components/Career/Career"));
const Contact = lazy(() => import("./Components/Contact/Contact"));
const Login = lazy(() => import("./Components/Login/Login"));
const Signup = lazy(() => import("./Components/SignUp/SignUp"));
const EmailVerified = lazy(() => import("./Components/EmailVerified/EmailVerified"));
const Products = lazy(() => import("./Components/Products/Products"));
const InternshipApplication = lazy(() => import("./Components/InternshipApplication/InternshipApplication"));
const JobApplication = lazy(() => import("./Components/JobApplication/JobApplication"));
const SkillArc = lazy(() => import("./Components/SkillArc/SkillArc"));
const MyApplications = lazy(() => import("./Components/Users/MyApplications"));
const UserDashboard = lazy(() => import("./Components/Users/UserDashboard"));
const AdminDashboard = lazy(loadAdminDashboard);
const AnalyticsDashboard = lazy(loadAnalyticsDashboard);
const PrivacyPolicy = lazy(() => import("./Components/PrivacyPolicy/PrivacyPolicy"));
const TermsAndConditions = lazy(() => import("./Components/TermsAndConditions/TermsAndConditions"));
const CertificateVerification = lazy(() => import("./Components/CertificateVerification/CertificateVerification"));

const Blogs = lazy(() => import("./Components/Blogs/Blogs"));
const BlogDetails = lazy(() => import("./Components/Blogs/BlogDetails"));

const WriteBlog = lazy(() => import("./Components/Users/WriteBlog"));
const MyBlogs = lazy(() => import("./Components/Users/MyBlogs"));

const BlogManagement = lazy(loadBlogManagement);
const TimesheetManagement = lazy(loadTimesheetManagement);
const JobManagement = lazy(loadJobManagement);

// ── Route Error Boundary (catches chunk load failures / crashes) ──
class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    const msg = error?.message || "";
    const isChunkError =
      error?.name === "ChunkLoadError" ||
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("Importing a module script failed") ||
      msg.includes("Loading chunk");
    return { hasError: true, isChunkError };
  }

  componentDidCatch(error, info) {
    console.error("[RouteErrorBoundary] Error rendering route:", error, info);
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, isChunkError: false });
    }
  }

  handleRetry = () => {
    if (this.state.isChunkError) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "70vh",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            gap: "14px",
            padding: "2rem",
            textAlign: "center",
            color: "#e2e8f0",
            fontFamily: "'Share Tech Mono', monospace",
          }}
        >
          <div style={{ color: "#facc15", fontSize: "0.9rem", letterSpacing: "0.1em" }}>
            {this.state.isChunkError
              ? "// A new version or network hiccup interrupted loading."
              : "// Something went wrong loading this page."}
          </div>
          <button
            type="button"
            onClick={this.handleRetry}
            style={{
              padding: "10px 22px",
              background: "#facc15",
              color: "#000",
              border: "none",
              borderRadius: "6px",
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
              letterSpacing: "0.08em",
            }}
          >
            {this.state.isChunkError ? "RELOAD PAGE" : "TRY AGAIN"}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

// ── Scroll to top + visitor tracking ─────────────────────────────
const ScrollToTop = () => {
  const { pathname } = useLocation();
  const { session, user, loading, isAdmin } = useAuth();
  const trackedUserIdRef = useRef(undefined);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // Prefetch admin sub-pages in background once an admin is confirmed
  useEffect(() => {
    if (!isAdmin) return;
    const id = window.setTimeout(() => {
      loadAdminDashboard().catch(() => {});
      loadAnalyticsDashboard().catch(() => {});
      loadBlogManagement().catch(() => {});
      loadTimesheetManagement().catch(() => {});
      loadJobManagement().catch(() => {});
    }, 600);
    return () => window.clearTimeout(id);
  }, [isAdmin]);

  useEffect(() => {
    if (loading) return;

    const currentUserId = user?.id || null;
    const sessionTracked = sessionStorage.getItem("tracked") === "true";
    const userJustSignedIn =
      trackedUserIdRef.current !== undefined &&
      trackedUserIdRef.current !== currentUserId &&
      currentUserId !== null;

    trackedUserIdRef.current = currentUserId;

    if (sessionTracked && !userJustSignedIn) return;

    const track = async () => {
      try {
        const visitorId = localStorage.getItem("vid") || crypto.randomUUID();
        localStorage.setItem("vid", visitorId);
        const token = session?.access_token;

        await fetch(
          "https://etcalajnegfqeykeegie.supabase.co/functions/v1/track-visitor",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token && { Authorization: `Bearer ${token}` }),
            },
            body: JSON.stringify({ visitor_id: visitorId }),
          }
        );
        sessionStorage.setItem("tracked", "true");
      } catch (e) {
        console.error("Tracking failed:", e);
      }
    };

    track();
  }, [loading, user?.id, session?.access_token]);

  return null;
};

// ── Page transition wrapper (enter-only to prevent blank-screen exit stalls) ──
const PageWrapper = ({ children }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.18, ease: "easeOut" }}
  >
    {children}
  </motion.div>
);

// ── Loader ────────────────────────────────────────────────────────
const LOADER_TEXTS = ["Initializing...", "Loading modules...", "Almost ready..."];

const PageLoader = () => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % LOADER_TEXTS.length);
    }, 800);
    return () => clearInterval(interval);
  }, []);

  return (
    <>
      <style>{`
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0; }
        }
        @keyframes fadeSwap {
          0%   { opacity: 0; transform: translateY(6px); }
          20%  { opacity: 1; transform: translateY(0); }
          80%  { opacity: 1; transform: translateY(0); }
          100% { opacity: 0; transform: translateY(-6px); }
        }
        .pl-text { animation: fadeSwap 0.8s ease forwards; }
        .pl-cursor {
          display: inline-block;
          width: 7px; height: 13px;
          background: #facc15;
          margin-left: 4px;
          vertical-align: middle;
          animation: blink 1s step-start infinite;
        }
        .pl-dot {
          width: 6px; height: 6px;
          border-radius: 50%;
          background: #facc15;
        }
      `}</style>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "80vh",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", gap: "6px", marginBottom: "4px" }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="pl-dot"
              style={{
                opacity: 0.3,
                animation: `blink 1.2s ease-in-out ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </div>
        <div
          key={index}
          className="pl-text"
          style={{
            color: "#facc15",
            fontFamily: "'Share Tech Mono', monospace",
            fontSize: 13,
            letterSpacing: "0.05em",
          }}
        >
          {LOADER_TEXTS[index]}
          <span className="pl-cursor" />
        </div>
      </div>
    </>
  );
};

// ── Routes (no AnimatePresence mode="wait" around Routes!) ────────
const AppRoutes = () => {
  const location = useLocation();
  return (
    <RouteErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<PageLoader />}>
        <Routes>

          {/* ── Public ── */}
          <Route path="/" element={<PageWrapper key="/"><Home /></PageWrapper>} />
          <Route path="/About" element={<PageWrapper key="/About"><About /></PageWrapper>} />
          <Route path="/Gallery" element={<PageWrapper key="/Gallery"><Gallery /></PageWrapper>} />
          <Route path="/ServicePage" element={<PageWrapper key="/ServicePage"><ServicePage /></PageWrapper>} />
          <Route path="/Career" element={<PageWrapper key="/Career"><Career /></PageWrapper>} />
          <Route path="/Contact" element={<PageWrapper key="/Contact"><Contact /></PageWrapper>} />
          <Route path="/verify-certificate/:certificateId" element={<PageWrapper key="/verify-cert-id"><CertificateVerification /></PageWrapper>} />
          <Route path="/verify-certificate" element={<PageWrapper key="/verify-cert"><CertificateVerification /></PageWrapper>} />
          <Route path="/Products" element={<PageWrapper key="/Products"><Products /></PageWrapper>} />
          <Route path="/Blogs" element={<PageWrapper key="/Blogs"><Blogs /></PageWrapper>} />
          <Route
            path="/blogs/:slug"
            element={<PageWrapper key={location.pathname}><BlogDetails /></PageWrapper>}
          />

          {/* Case-insensitive aliases */}
          <Route path="/about" element={<Navigate to="/About" replace />} />
          <Route path="/gallery" element={<Navigate to="/Gallery" replace />} />
          <Route path="/servicepage" element={<Navigate to="/ServicePage" replace />} />
          <Route path="/career" element={<Navigate to="/Career" replace />} />
          <Route path="/contact" element={<Navigate to="/Contact" replace />} />
          <Route path="/products" element={<Navigate to="/Products" replace />} />
          <Route path="/blogs" element={<Navigate to="/Blogs" replace />} />

          {/* ── Auth ── */}
          <Route path="/Login" element={<PageWrapper key="/Login"><Login /></PageWrapper>} />
          <Route path="/login" element={<Navigate to="/Login" replace />} />
          <Route path="/signup" element={<PageWrapper key="/signup"><Signup /></PageWrapper>} />
          <Route path="/email-confirmed" element={<PageWrapper key="/email-confirmed"><EmailVerified /></PageWrapper>} />

          {/* ── Internship & Job Applications ── */}
          <Route path="/internship-application" element={<PageWrapper key="/internship-application"><InternshipApplication /></PageWrapper>} />
          <Route path="/apply/:jobId" element={<PageWrapper key={location.pathname}><JobApplication /></PageWrapper>} />

          {/* ── User ── */}
          <Route path="/dashboard" element={<PageWrapper key="/dashboard"><UserDashboard /></PageWrapper>} />
          <Route path="/my-applications" element={<PageWrapper key="/my-applications"><MyApplications /></PageWrapper>} />
          <Route path="/my-blogs" element={<PageWrapper key="/my-blogs"><MyBlogs /></PageWrapper>} />
          <Route path="/write-blog" element={<PageWrapper key="/write-blog"><WriteBlog /></PageWrapper>} />

          {/* ── Admin ── */}
          <Route
            path="/admin-dashboard"
            element={
              <AdminRoute>
                <PageWrapper key="/admin-dashboard"><AdminDashboard /></PageWrapper>
              </AdminRoute>
            }
          />
          <Route
            path="/admin-analytics"
            element={
              <AdminRoute>
                <PageWrapper key="/admin-analytics"><AnalyticsDashboard /></PageWrapper>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/blogs"
            element={
              <AdminRoute>
                <PageWrapper key="/admin/blogs"><BlogManagement /></PageWrapper>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/timesheets"
            element={
              <AdminRoute>
                <PageWrapper key="/admin/timesheets"><TimesheetManagement /></PageWrapper>
              </AdminRoute>
            }
          />
          <Route
            path="/admin/jobs"
            element={
              <AdminRoute>
                <PageWrapper key="/admin/jobs"><JobManagement /></PageWrapper>
              </AdminRoute>
            }
          />

          {/* ── Legal ── */}
          <Route path="/privacy-policy" element={<PageWrapper key="/privacy-policy"><PrivacyPolicy /></PageWrapper>} />
          <Route path="/terms-and-conditions" element={<PageWrapper key="/terms-and-conditions"><TermsAndConditions /></PageWrapper>} />

          {/* ── SkillArc (do not touch) ── */}
          <Route path="/skillarc" element={<SkillArc />} />

          {/* ── 404 ── */}
          <Route
            path="*"
            element={
              <PageWrapper key="*">
                <div style={{ color: "white", textAlign: "center", padding: "6rem 3rem" }}>
                  Page Not Found
                </div>
              </PageWrapper>
            }
          />

        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  );
};

// ── Root App ──────────────────────────────────────────────────────
const App = () => {
  return (
    <Router basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
          <AnimatedBackground />
          <ScrollToTop />
          <MouseFollower />
          <MouseParallax />
          <CustomCursor />
          <Navbar />
          <main style={{ flex: 1 }}>
            <AppRoutes />
          </main>
          <Footer />
        </div>
      </AuthProvider>
    </Router>
  );
};

export default App;