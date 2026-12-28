import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { supabase } from "../services/supabase";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);

  // Cache admin lookup per normalized email so route changes never re-query
  const adminCacheRef = useRef(new Map());
  const userIdRef = useRef(null);

  const checkIsAdmin = useCallback(async (email) => {
    const normalized = email?.trim().toLowerCase();
    if (!normalized) {
      setIsAdmin(false);
      setAdminLoading(false);
      return false;
    }

    if (adminCacheRef.current.has(normalized)) {
      const cached = adminCacheRef.current.get(normalized);
      setIsAdmin(cached);
      setAdminLoading(false);
      return cached;
    }

    setAdminLoading(true);
    try {
      const { data, error: adminError } = await supabase
        .from("admins")
        .select("id")
        .eq("email", normalized)
        .maybeSingle();

      if (adminError) throw adminError;
      const result = !!data;
      adminCacheRef.current.set(normalized, result);
      setIsAdmin(result);
      return result;
    } catch (err) {
      console.error("[AuthContext] Admin check error:", err);
      setIsAdmin(false);
      return false;
    } finally {
      setAdminLoading(false);
    }
  }, []);

  // Get session on mount
  useEffect(() => {
    let active = true;

    const getInitialSession = async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!active) return;

        const nextSession = data.session;
        const nextUser = nextSession?.user || null;
        userIdRef.current = nextUser?.id || null;
        setSession(nextSession);
        setUser(nextUser);

        if (nextUser?.email) {
          await checkIsAdmin(nextUser.email);
        } else {
          setIsAdmin(false);
          setAdminLoading(false);
        }
      } catch (err) {
        if (!active) return;
        console.error("[AuthContext] Session error:", err);
        setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    getInitialSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      const nextUser = nextSession?.user || null;
      const nextId = nextUser?.id || null;

      setSession(nextSession);

      // Avoid replacing the user object on TOKEN_REFRESHED when it's the same user,
      // preventing downstream dashboards from resetting loading state & refetching.
      if (event === "TOKEN_REFRESHED" && userIdRef.current === nextId) {
        return;
      }

      const userChanged = userIdRef.current !== nextId;
      userIdRef.current = nextId;
      setUser(nextUser);

      if (!nextUser) {
        adminCacheRef.current.clear();
        setIsAdmin(false);
        setAdminLoading(false);
      } else if (userChanged || event === "SIGNED_IN") {
        checkIsAdmin(nextUser.email);
      }
    });

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [checkIsAdmin]);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    adminCacheRef.current.clear();
    userIdRef.current = null;
    setSession(null);
    setUser(null);
    setIsAdmin(false);
    setAdminLoading(false);
  }, []);

  const value = useMemo(
    () => ({
      session,
      user,
      loading,
      error,
      isAdmin,
      adminLoading,
      checkIsAdmin,
      logout,
    }),
    [session, user, loading, error, isAdmin, adminLoading, checkIsAdmin, logout]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
};
