# Smart College Attendance Tracker

Mobile-first attendance tracker built from the requirements in the root README.

## Run locally

```bash
cd attendance-tracker
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## What is implemented

- Mobile-only shell with bottom tab bar and safe-area insets.
- Google Sign-In via Supabase (falls back to offline stub if no credentials).
- Batch + roll number onboarding (`Batch 1`, `Batch 2`, `ALL`).
- College timetable auto-seeded; manual timetable editor available in Settings.
- Home screen shows the selected day's lectures sorted by time.
- Three attendance states per lecture: **Attended**, **Not Attended**, **Cancelled**.
- Lecture-count calculation from duration (1 hour = 1 lecture).
- Upsert logic prevents double-counting when changing status.
- Overall and subject-wise attendance percentages.
- Stats screen with circular progress ring, CSV export, and share.
- Bunk calculator.
- Settings: goal %, batch, notifications, dark mode, edit timetable, logout.
- PWA manifest and service worker via `vite-plugin-pwa`.

## Data storage

The app supports two modes:

1. **Supabase mode** — when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set, all data is stored in Postgres and synced across devices.
2. **Local-only mode** — when Supabase credentials are missing, data is stored in `localStorage` so the app works immediately without backend setup.

## Supabase setup

1. Create a free project at https://supabase.com.
2. Copy the SQL below into **Database → SQL Editor → New query → Run**:

```sql
-- 1. Students / Users table
CREATE TABLE students (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  roll_number TEXT,
  batch VARCHAR(20) DEFAULT 'Batch 1',
  attendance_goal_percent NUMERIC DEFAULT 75,
  notifications_enabled BOOLEAN DEFAULT TRUE,
  theme VARCHAR(10) DEFAULT 'light',
  onboarding_complete BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Ensure one roll number can only belong to one account.
CREATE UNIQUE INDEX unique_roll_number ON students (roll_number) WHERE roll_number <> '';

-- 2. Master Weekly Timetable
CREATE TABLE timetable (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE NOT NULL,
  day_of_week VARCHAR(10) NOT NULL,
  subject_name TEXT NOT NULL,
  subject_code TEXT,
  teacher_name TEXT,
  room_number TEXT,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  batch VARCHAR(20) DEFAULT 'ALL',
  lecture_count NUMERIC GENERATED ALWAYS AS (
    EXTRACT(EPOCH FROM (end_time - start_time)) / 3600
  ) STORED,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Daily Attendance Records
CREATE TABLE attendance_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE NOT NULL,
  timetable_id UUID REFERENCES timetable(id) ON DELETE CASCADE NOT NULL,
  record_date DATE NOT NULL,
  status VARCHAR(15) CHECK (status IN ('attended', 'not_attended', 'cancelled')) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_lecture_per_date UNIQUE (student_id, timetable_id, record_date)
);

-- 4. Row Level Security (RLS) policies
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE timetable ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own student profile"
  ON students FOR ALL
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can manage own timetable"
  ON timetable FOR ALL
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Users can manage own attendance records"
  ON attendance_records FOR ALL
  USING (
    auth.uid() = student_id
    AND EXISTS (
      SELECT 1 FROM timetable t
      WHERE t.id = attendance_records.timetable_id
        AND t.student_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = student_id
    AND EXISTS (
      SELECT 1 FROM timetable t
      WHERE t.id = attendance_records.timetable_id
        AND t.student_id = auth.uid()
    )
  );
```

3. Enable Google OAuth:
   - In Supabase, go to **Authentication → Providers → Google** and enable it.
   - Get a Google OAuth 2.0 client ID/secret from https://console.cloud.google.com/apis/credentials.
   - Add the Supabase redirect URI: `https://<your-project>.supabase.co/auth/v1/callback`.
4. Copy `.env.sample` to `.env` and fill in your credentials:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

5. Restart the dev server (`npm run dev`).

## Timetable OCR (dev-only)

There is **no upload/OCR flow in the app itself**. Instead, a dev-only Node script at `tools/ollamaTimetableParser.js` parses timetable images using a local Ollama vision model (e.g. `llava`). The script writes `tools/parsed-timetable.json`, which you can copy into the app's manual timetable preview.

### Requirements

- [Ollama](https://ollama.com) running locally
- A vision model pulled, e.g. `ollama pull llava`
- `dotenv` already installed via `npm install`

### Usage

1. Copy `.env.sample` to `.env` and set the Ollama variables:
   ```
   OLLAMA_URL=http://localhost:11434
   OLLAMA_MODEL=llava
   ```
2. Run the parser:
   ```bash
   node tools/ollamaTimetableParser.js path/to/your/timetable.png
   ```
3. Open `tools/parsed-timetable.json` and paste the JSON into the app's manual timetable editor.

## Next steps to go live

1. Add Supabase project URL and anon key to `.env`.
2. Run the SQL schema in Supabase.
3. Configure Google OAuth provider.
4. Generate proper PNG PWA icons (192px and 512px).
5. Deploy to Vercel/Netlify and add the same env vars in the hosting dashboard.
