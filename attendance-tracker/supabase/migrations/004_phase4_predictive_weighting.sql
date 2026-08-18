-- Phase 4 migration: predictive calculator and academic weighting
-- Adds credits to timetable and ensures students.subject_goals is present.

-- Add credits column to timetable if it does not exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'timetable' AND column_name = 'credits') THEN
    ALTER TABLE timetable ADD COLUMN credits NUMERIC NOT NULL DEFAULT 1 CHECK (credits > 0);
  END IF;
END $$;

-- Ensure students table has subject_goals JSONB column.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'students' AND column_name = 'subject_goals') THEN
    ALTER TABLE students ADD COLUMN subject_goals JSONB DEFAULT '{}';
  END IF;
END $$;

-- Index on subject_code + subject_name for weighted lookup.
CREATE INDEX IF NOT EXISTS idx_timetable_student_subject ON timetable (student_id, subject_code, subject_name);
