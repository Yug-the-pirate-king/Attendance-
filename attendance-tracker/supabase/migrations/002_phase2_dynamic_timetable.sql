-- Phase 2 migration: dynamic timetable engine
-- Adds effective date ranges, timetable overrides, and holidays.

-- Add timetable effective date columns if they do not exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'timetable' AND column_name = 'base_id') THEN
    ALTER TABLE timetable ADD COLUMN base_id UUID DEFAULT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'timetable' AND column_name = 'effective_from') THEN
    ALTER TABLE timetable ADD COLUMN effective_from DATE DEFAULT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'timetable' AND column_name = 'effective_until') THEN
    ALTER TABLE timetable ADD COLUMN effective_until DATE DEFAULT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'timetable' AND column_name = 'updated_at') THEN
    ALTER TABLE timetable ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
  END IF;
END $$;

-- Ensure base_id defaults to id.
UPDATE timetable SET base_id = id WHERE base_id IS NULL;

-- Create overrides table
CREATE TABLE IF NOT EXISTS timetable_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  timetable_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('CANCEL', 'RESCHEDULE', 'EXTRA')),
  subject_name TEXT DEFAULT '',
  subject_code TEXT DEFAULT '',
  teacher_name TEXT DEFAULT '',
  room_number TEXT DEFAULT '',
  start_time TEXT DEFAULT '',
  end_time TEXT DEFAULT '',
  lecture_count NUMERIC DEFAULT 0,
  batch TEXT DEFAULT 'ALL',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (student_id, date, timetable_id)
);

ALTER TABLE timetable_overrides ENABLE ROW LEVEL SECURITY;

-- Create holidays table
CREATE TABLE IF NOT EXISTS holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  title TEXT NOT NULL DEFAULT 'Holiday',
  is_academic_break BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (student_id, date)
);

ALTER TABLE holidays ENABLE ROW LEVEL SECURITY;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_timetable_student_day_effective ON timetable (student_id, day_of_week, effective_from, effective_until);
CREATE INDEX IF NOT EXISTS idx_overrides_student_date ON timetable_overrides (student_id, date);
CREATE INDEX IF NOT EXISTS idx_holidays_student_date ON holidays (student_id, date);

-- RLS policies
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'timetable_overrides_self' AND tablename = 'timetable_overrides') THEN
    CREATE POLICY timetable_overrides_self ON timetable_overrides
      USING (student_id = auth.uid())
      WITH CHECK (student_id = auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'holidays_self' AND tablename = 'holidays') THEN
    CREATE POLICY holidays_self ON holidays
      USING (student_id = auth.uid())
      WITH CHECK (student_id = auth.uid());
  END IF;
END $$;
