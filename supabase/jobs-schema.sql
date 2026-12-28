-- ============================================================
-- LUMBINI TECHNOLOGIES - JOB POSTINGS & APPLICATIONS SCHEMA
-- Run this in Supabase SQL Editor (idempotent / safe to re-run)
-- ============================================================

-- Ensure helper function exists (already created in timesheets-schema.sql)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE lower(email) = lower(auth.jwt() ->> 'email')
  );
$$;

-- 1. JOBS TABLE
CREATE TABLE IF NOT EXISTS public.jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    department TEXT,
    location TEXT DEFAULT 'Vijayawada / Hybrid',
    employment_type TEXT NOT NULL DEFAULT 'FULL_TIME'
        CHECK (employment_type IN ('FULL_TIME', 'PART_TIME', 'INTERNSHIP', 'CONTRACT', 'REMOTE')),
    experience TEXT,
    salary_range TEXT,
    description TEXT NOT NULL,
    requirements TEXT,
    responsibilities TEXT,
    apply_deadline DATE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. EXTEND EXISTING APPLICATIONS TABLE FOR JOB POSTINGS
-- Reuses public.applications so AdminDashboard & UserDashboard work seamlessly.
ALTER TABLE public.applications
    ADD COLUMN IF NOT EXISTS job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS job_title TEXT,
    ADD COLUMN IF NOT EXISTS experience TEXT,
    ADD COLUMN IF NOT EXISTS portfolio_url TEXT;

-- 3. INDEXES
CREATE INDEX IF NOT EXISTS idx_jobs_active_created
    ON public.jobs (is_active, is_deleted, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_applications_job_id
    ON public.applications (job_id);

CREATE INDEX IF NOT EXISTS idx_applications_type
    ON public.applications (application_type);

-- Optional: prevent duplicate applications from the same user to the same job
CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_unique_user_job
    ON public.applications (user_id, job_id)
    WHERE job_id IS NOT NULL AND user_id IS NOT NULL;

-- 4. AUTO-UPDATE updated_at ON JOBS
CREATE OR REPLACE FUNCTION public.set_jobs_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_jobs_updated_at ON public.jobs;
CREATE TRIGGER trg_jobs_updated_at
    BEFORE UPDATE ON public.jobs
    FOR EACH ROW
    EXECUTE FUNCTION public.set_jobs_updated_at();

-- 5. ROW LEVEL SECURITY (RLS) FOR JOBS
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Jobs public read active" ON public.jobs;
CREATE POLICY "Jobs public read active"
    ON public.jobs
    FOR SELECT
    TO anon, authenticated
    USING (is_active = true AND is_deleted = false);

DROP POLICY IF EXISTS "Jobs admin select all" ON public.jobs;
CREATE POLICY "Jobs admin select all"
    ON public.jobs
    FOR SELECT
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Jobs admin insert" ON public.jobs;
CREATE POLICY "Jobs admin insert"
    ON public.jobs
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Jobs admin update" ON public.jobs;
CREATE POLICY "Jobs admin update"
    ON public.jobs
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Jobs admin delete" ON public.jobs;
CREATE POLICY "Jobs admin delete"
    ON public.jobs
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- Ensure authenticated users can insert their own applications (safe check)
-- NOTE: If you already have custom policies on public.applications, review before running.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'applications'
          AND policyname = 'Users can insert own applications'
    ) THEN
        CREATE POLICY "Users can insert own applications"
            ON public.applications
            FOR INSERT
            TO authenticated
            WITH CHECK (auth.uid() = user_id);
    END IF;
END $$;
