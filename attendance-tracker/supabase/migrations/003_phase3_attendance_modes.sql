-- Phase 3 migration: dual attendance modes
-- Adds manual attendance summaries that merge with daily attendance records.

-- Create attendance_summaries table
CREATE TABLE IF NOT EXISTS attendance_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL CHECK (end_date >= start_date),
  subject_name TEXT DEFAULT '',
  subject_code TEXT DEFAULT '',
  attended INTEGER NOT NULL DEFAULT 0 CHECK (attended >= 0),
  eligible INTEGER NOT NULL DEFAULT 0 CHECK (eligible >= 0),
  not_attended INTEGER NOT NULL DEFAULT 0 CHECK (not_attended >= 0),
  cancelled INTEGER NOT NULL DEFAULT 0 CHECK (cancelled >= 0),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (student_id, start_date, end_date, subject_code, subject_name)
);

ALTER TABLE attendance_summaries ENABLE ROW LEVEL SECURITY;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_attendance_summaries_student_dates ON attendance_summaries (student_id, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_attendance_summaries_student_subject ON attendance_summaries (student_id, subject_code, subject_name);

-- RLS policies
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'attendance_summaries_self' AND tablename = 'attendance_summaries') THEN
    CREATE POLICY attendance_summaries_self ON attendance_summaries
      USING (student_id = auth.uid())
      WITH CHECK (student_id = auth.uid());
  END IF;
END $$;
