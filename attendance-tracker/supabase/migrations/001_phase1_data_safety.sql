-- Phase 1 migration: data safety foundation
-- Adds immutable snapshot columns to attendance_records and new student fields.

-- Enable RLS on all tables (idempotent)
ALTER TABLE IF EXISTS students ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS timetable ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS attendance_records ENABLE ROW LEVEL SECURITY;

-- Add snapshot columns to attendance_records if they do not exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'attendance_records' AND column_name = 'subject_name') THEN
    ALTER TABLE attendance_records ADD COLUMN subject_name TEXT DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'attendance_records' AND column_name = 'subject_code') THEN
    ALTER TABLE attendance_records ADD COLUMN subject_code TEXT DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'attendance_records' AND column_name = 'start_time') THEN
    ALTER TABLE attendance_records ADD COLUMN start_time TEXT DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'attendance_records' AND column_name = 'end_time') THEN
    ALTER TABLE attendance_records ADD COLUMN end_time TEXT DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'attendance_records' AND column_name = 'lecture_count') THEN
    ALTER TABLE attendance_records ADD COLUMN lecture_count NUMERIC DEFAULT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'attendance_records' AND column_name = 'batch') THEN
    ALTER TABLE attendance_records ADD COLUMN batch TEXT DEFAULT 'ALL';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'attendance_records' AND column_name = 'notes') THEN
    ALTER TABLE attendance_records ADD COLUMN notes TEXT DEFAULT '';
  END IF;
END $$;

-- Add new columns to students if they do not exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'students' AND column_name = 'subject_goals') THEN
    ALTER TABLE students ADD COLUMN subject_goals JSONB DEFAULT '{}';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'students' AND column_name = 'semester_id') THEN
    ALTER TABLE students ADD COLUMN semester_id UUID DEFAULT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'students' AND column_name = 'updated_at') THEN
    ALTER TABLE students ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
  END IF;
END $$;

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON attendance_records (student_id, record_date);
CREATE INDEX IF NOT EXISTS idx_timetable_student_day ON timetable (student_id, day_of_week);

-- RPC: atomic account deletion
CREATE OR REPLACE FUNCTION delete_student_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM attendance_records WHERE student_id = auth.uid();
  DELETE FROM timetable WHERE student_id = auth.uid();
  DELETE FROM students WHERE id = auth.uid();
END;
$$;

-- RPC: secure roll number check
CREATE OR REPLACE FUNCTION is_roll_number_taken(roll_number TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  taken BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM students
    WHERE roll_number = is_roll_number_taken.roll_number
      AND id != auth.uid()
  ) INTO taken;
  RETURN taken;
END;
$$;

-- RLS policies (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'students_self' AND tablename = 'students') THEN
    CREATE POLICY students_self ON students
      USING (id = auth.uid())
      WITH CHECK (id = auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'timetable_self' AND tablename = 'timetable') THEN
    CREATE POLICY timetable_self ON timetable
      USING (student_id = auth.uid())
      WITH CHECK (student_id = auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'attendance_records_self' AND tablename = 'attendance_records') THEN
    CREATE POLICY attendance_records_self ON attendance_records
      USING (student_id = auth.uid())
      WITH CHECK (student_id = auth.uid());
  END IF;
END $$;
