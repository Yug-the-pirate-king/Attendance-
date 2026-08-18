# roll. — Full Academic Management System Transformation Plan

## 1. Executive Summary

This plan supersedes the previous UI-only overhaul scope. We will transform `roll.` from a basic daily-attendance tracker into a full academic management system with:

- **Immutable attendance history** decoupled from live timetable rows.
- **Dynamic timetable engine** with date-specific overrides, effective date ranges, and conflict detection.
- **Interactive monthly calendar** with attendance health indicators.
- **Dual attendance modes**: daily logs (Mode A) and manual attendance summaries (Mode B).
- **Predictive bunk & recovery calculator** driven by the live timetable.
- **Robust offline-first sync** with retry queue and atomic remote operations.
- **Responsive desktop dashboard** beyond the current 448 px phone frame.
- **Accessibility, security, and performance** fixes across the audit list.

The work is organized into **six phases**. Each phase produces a shippable, buildable increment that is verified by `npm run lint` and `npm run build` plus targeted manual smoke tests.

---

## 2. Guiding Principles

1. **Data safety first.** Attendance history must never retroactively change when the timetable is edited.
2. **Offline-first, sync-second.** All reads/writes work without a network connection; remote sync is a resilient background process.
3. **Incremental delivery.** Each phase ends with a working app; we do not leave `main` in a broken half-refactored state.
4. **Snapshot immutability.** Attendance records freeze the lecture metadata (`subject_name`, `times`, `lecture_count`) at the moment they are created.
5. **One source of truth per domain.** Auth, timetable, attendance, and settings each move to their own context/store slice.
6. **No silent failures.** All async operations surface user-visible feedback (toast or banner) and log diagnostics.

---

## 3. Architecture Changes Overview

### New core data models

```
student
  id, email, full_name, avatar_url, roll_number, batch,
  attendance_goal_percent, subject_goals, semester_id,
  notifications_enabled, theme, onboarding_complete,
  created_at, updated_at

timetable (recurring weekly template)
  id, student_id, day_of_week, subject_name, subject_code,
  teacher_name, room_number, start_time, end_time, batch,
  credits, effective_from, effective_until, created_at

timetable_overrides (single-date exceptions)
  id, student_id, date, timetable_id, action,
  subject_override, teacher_override, room_override,
  start_time_override, end_time_override, lecture_count_override

attendance_records (Mode A — daily)
  id, student_id, timetable_id, record_date, status,
  subject_name, subject_code, start_time, end_time,
  lecture_count, batch, notes, source, created_at

attendance_summaries (Mode B — manual)
  id, student_id, subject_name, subject_code, period_label,
  start_date, end_date, conducted, attended, absent, notes,
  overrides_daily, created_at

holidays (institutional)
  id, student_id, date, title, is_academic_break

sync_queue (offline retry)
  id, student_id, table, payload, operation, attempts,
  created_at, retry_after
```

### State management

Introduce a lightweight store layer using **React Context + hooks**, split into:

- `AuthContext` — session, profile, sign-in/out.
- `TimetableContext` — recurring rows, overrides, holidays, effective-date resolution.
- `AttendanceContext` — records, summaries, stats, projections.
- `SettingsContext` — theme, goal, batch, notifications, offline banner.
- `ToastContext` — global snackbar/toast notifications.

This replaces the refresh-key hacks and prop drilling in `App.jsx`.

### Remote layer

- `supabase/migrations/` with versioned SQL for tables, indexes, RLS policies, and RPC functions.
- Offline mutation queue using `IndexedDB` (`idb-keyval`) so failed writes retry automatically.
- Atomic deletions via Supabase RPC (`delete_student_account`).
- Roll-number uniqueness via RPC (`is_roll_number_taken`).

---

## 4. Phase-by-Phase Implementation Plan

### Phase 1 — Data Safety & Foundation Fixes
*Goal: make historical attendance immutable and fix the most dangerous bugs before building on top.*

| # | Task | Files | Notes |
|---|------|-------|-------|
| 1.1 | Snapshot lecture metadata into attendance records | `store.js`, `LectureCard.jsx`, `HomeScreen.jsx` | Store `subject_name`, `subject_code`, `start_time`, `end_time`, `lecture_count`, `batch` on every record. |
| 1.2 | Update `calculateStats` to read record snapshots | `store.js`, `StatsScreen.jsx`, `BunkCalcScreen.jsx` | No longer look up live timetable row for past records. |
| 1.3 | Fix date parsing timezone bug | `helpers.js`, `HomeScreen.jsx` | Use `parse(value, 'yyyy-MM-dd', new Date())`; format `toISODate` with local getters. |
| 1.4 | Fix overnight lecture duration | `store.js` | Add `24*60` when `endMinutes < startMinutes`. |
| 1.5 | Fix bunk calculator edge cases | `bunkCalculator.js`, `BunkCalcScreen.jsx` | Return `no_data` when `eligible === 0`; add epsilon rounding; weight by `lecture_count`. |
| 1.6 | Add schedule editor validation | `HomeScreen.jsx` | Validate `end > start`, detect batch/time overlaps, auto-sort by start time, allow custom minute duration. |
| 1.7 | Replace pending-writes counter with mutex | `store.js` | Use a `Map` of request IDs to serialize sync vs writes. |
| 1.8 | Move theme init to boot | `App.jsx`, `main.jsx`, `index.html` | Read `att_student.theme` before first paint to prevent flash. |
| 1.9 | Rename `ALL` batch label | `BatchSelector.jsx`, `AppShell.jsx` | "Entire Class (All Batches)". |
| 1.10 | Add ARIA labels & 44 px touch targets | `AppShell.jsx`, `HomeScreen.jsx`, `LectureCard.jsx` | Accessibility pass on icon-only buttons and selects. |
| 1.11 | Sanitize CSV export | `store.js` | Prefix formula-triggering characters with `'`. |
| 1.12 | Clear corrupted localStorage keys | `store.js` | When `JSON.parse` fails, wipe the key and warn. |
| 1.13 | Data migration helper | `store.js` | One-time migration that snapshots existing records from current timetable rows. |

**Phase 1 exit criteria:**
- `npm run lint` and `npm run build` pass.
- Editing a timetable slot no longer changes past attendance percentages.
- Date picker selects the calendar day the user tapped.
- Bunk calculator handles `0` eligible classes correctly.

---

### Phase 2 — Dynamic Timetable Engine & Interactive Calendar
*Goal: make the timetable time-aware and give users a real calendar.*

| # | Task | Files | Notes |
|---|------|-------|-------|
| 2.1 | Add effective date ranges to timetable rows | `store.js`, schema, `TimetablePreviewScreen.jsx` | `effective_from` / `effective_until`; migration defaults existing rows to an open-ended range. |
| 2.2 | Build timetable-version resolution | `store.js`, `TimetableContext` | Given a date + day + batch, pick the row version active on that date. |
| 2.3 | Add timetable override model | `store.js`, schema | CANCEL / RESCHEDULE / EXTRA actions for single dates. |
| 2.4 | Build `getScheduleForDate(date)` resolver | `store.js`, `TimetableContext` | Merges recurring template + overrides + holidays into the actual day schedule. |
| 2.5 | Add holidays data model and UI | `store.js`, schema, new screen/modal | Mark institutional holidays; auto-skip classes on those dates. |
| 2.6 | Build monthly calendar grid component | `src/components/CalendarGrid.jsx` | 7×5/6 matrix, month navigation, day health dots. |
| 2.7 | Replace date sheet with calendar view | `HomeScreen.jsx`, `AppShell.jsx` | Calendar opens a full-screen/bottom-sheet grid; clicking a date loads that day's schedule. |
| 2.8 | Calendar cell indicators | `CalendarGrid.jsx`, `store.js` | Green/Red/Grey/Yellow dots based on that day's record statuses. |
| 2.9 | Schedule editor v2 | `HomeScreen.jsx`, `TimetablePreviewScreen.jsx` | Duplicate slot to another day, inline delete confirmation, sticky save header. |
| 2.10 | Add lecture notes field | `store.js`, schema, `LectureCard.jsx` | Optional note attached to a daily record. |

**Phase 2 exit criteria:**
- Monthly calendar renders correctly with prev/next navigation.
- Pre-cancelling a future class works and is reflected in predictions.
- Adding a one-off Saturday extra class does not pollute the weekly template.
- Editing a timetable applies from a chosen effective date forward only.

---

### Phase 3 — Dual Attendance Modes (Daily + Manual Summary)
*Goal: support both daily logs and bulk manual summary entry without double-counting.*

| # | Task | Files | Notes |
|---|------|-------|-------|
| 3.1 | Add `attendance_summaries` model | `store.js`, schema | `id, subject_name, subject_code, period_label, start_date, end_date, conducted, attended, absent, notes, overrides_daily`. |
| 3.2 | Build manual summary modal | `src/components/ManualSummaryModal.jsx` | Inputs for subject, period, conducted, attended, absent with auto-calculation. |
| 3.3 | Validation for summary inputs | `ManualSummaryModal.jsx` | `conducted >= attended >= 0`; `absent = conducted - attended`. |
| 3.4 | Hybrid calculation engine | `store.js` | Merge Mode A records and Mode B summaries by date range; prevent overlap double-counting. |
| 3.5 | Summary CRUD tab in Stats | `StatsScreen.jsx` | List, edit, delete manual summaries. |
| 3.6 | Summary conflict resolution | `ManualSummaryModal.jsx`, `store.js` | Warn when a summary date range overlaps existing daily records; offer "override daily logs". |
| 3.7 | Subject rename/id stability | `store.js` | Normalized subject key (`subject_code` + lowercased name) so renames do not split history. |
| 3.8 | Semester isolation foundation | `store.js`, schema | Add `semester_id` to student and records; filter stats optionally by active semester. |

**Phase 3 exit criteria:**
- User can enter a manual monthly summary and see correct subject percentages.
- Daily logs + summaries for disjoint periods add cleanly.
- Overlapping periods show a conflict warning and an override option.

---

### Phase 4 — Predictive Calculator & Academic Weighting
*Goal: turn the bunk calculator into a forward-looking academic planning tool.*

| # | Task | Files | Notes |
|---|------|-------|-------|
| 4.1 | Subject-specific attendance goals | `store.js`, schema, `BunkCalcScreen.jsx` | `subject_goals` map; per-subject target in calculator. |
| 4.2 | Predictive attendance engine | `src/lib/predictor.js` | Given a target date and attendance scenario, project total/percentage using future schedule. |
| 4.3 | Predictive calculator UI | `BunkCalcScreen.jsx` | Date picker + scenario toggles (100% / 50% / 0% / custom). |
| 4.4 | Recovery projection | `BunkCalcScreen.jsx`, `src/lib/predictor.js` | "Attend N consecutive classes ≈ X weeks based on your weekly timetable." |
| 4.5 | Full-day bunk simulator | `BunkCalcScreen.jsx`, `src/lib/predictor.js` | Select a day of week; see impact across all subjects. |
| 4.6 | Course credit weighting | `store.js`, schema, `StatsScreen.jsx` | Add `credits` to timetable; compute unweighted and weighted overall percentage. |
| 4.7 | Goal breakdown header | `StatsScreen.jsx` | "4/6 subjects meeting goal". |
| 4.8 | Goal adjuster numeric input | `BunkCalcScreen.jsx` | Replace `±5` buttons with editable number field. |

**Phase 4 exit criteria:**
- Selecting a future date shows predicted attendance under multiple scenarios.
- Skipping a simulated full day updates subject percentages accurately.
- Weighted overall stats differ from unweighted when credits vary.

---

### Phase 5 — UI/UX Redesign & Responsive Desktop Dashboard
*Goal: modernize the visual layer and make it usable on desktop/tablet.*

| # | Task | Files | Notes |
|---|------|-------|-------|
| 5.1 | Responsive layout system | `index.css`, `AppShell.jsx` | Remove fixed `max-w-28rem` on desktop; mobile-first breakpoints `md:`/`lg:`. |
| 5.2 | Desktop dashboard layout | `AppShell.jsx`, `HomeScreen.jsx`, `StatsScreen.jsx` | Side-by-side calendar + daily schedule on desktop; stats sidebar. |
| 5.3 | Global toast system | `src/components/ToastProvider.jsx`, contexts | Feedback on save/sync/error/undo. |
| 5.4 | Undo snackbar for attendance changes | `AttendanceContext`, `LectureCard.jsx` | 4-second undo after marking status. |
| 5.5 | Improved empty states | `HomeScreen.jsx` | Differentiate "no timetable", "weekend", "holiday", "all done". |
| 5.6 | Dark mode contrast fix | `index.css` | Adjust `--sage-soft` / `--brick-soft` for WCAG AA on `--surface: #1B2129`. |
| 5.7 | Header icon standardization | `AppShell.jsx`, `HomeScreen.jsx` | Remove dead buttons; consistent icon semantics. |
| 5.8 | Animated tab indicator | `AppShell.jsx` | `framer-motion` `layoutId` sliding pill. |
| 5.9 | Animated stats ring | `StatsScreen.jsx` | Entry animation for conic gradient. |
| 5.10 | FAB on Home | `HomeScreen.jsx` | Jump to first unmarked lecture. |
| 5.11 | Bottom nav keyboard handling | `AppShell.jsx` | Hide fixed nav when virtual keyboard opens. |
| 5.12 | Standardize radius/typography tokens | all screens | Enforce `rounded-md`/`rounded-lg`/`rounded-xl` scale; heading weight scale. |

**Phase 5 exit criteria:**
- App is usable and attractive on 320 px mobile, 768 px tablet, and 1440 px desktop.
- All save actions show toast feedback.
- Dark mode passes basic contrast checks.

---

### Phase 6 — Advanced Academic Management Features
*Goal: integrate OCR, reports, notifications, and multi-semester archives.*

| # | Task | Files | Notes |
|---|------|-------|-------|
| 6.1 | OCR timetable parser integration | `tools/ollamaTimetableParser.js`, `TimetableSetupScreen.jsx` | Upload image/PDF; call parser; preview parsed rows before saving. |
| 6.2 | PDF attendance report export | `StatsScreen.jsx`, new lib | Printable formatted report using `jspdf` or server-side generation. |
| 6.3 | Web push reminders | `src/sw.js` / service worker, `SettingsScreen.jsx` | Daily 5 PM reminder for unmarked attendance. |
| 6.4 | Multi-semester archive | `store.js`, schema, new screen | Switch/add/archive semesters; keep isolated stats per semester. |
| 6.5 | Attendance heatmap | `StatsScreen.jsx` or new `CalendarScreen` | GitHub-style contribution grid by attendance status. |
| 6.6 | PWA install prompt | `App.jsx` | Intercept `beforeinstallprompt`, render install banner. |
| 6.7 | Diagnostics / health screen | `SettingsScreen.jsx` | Local record count, last sync timestamp, connection status. |
| 6.8 | i18n foundation | `src/locales/en.json`, utility | Extract all UI strings to a dictionary file. |
| 6.9 | Keyboard shortcuts | `HomeScreen.jsx` | `A` attended, `N` not attended, `C` cancelled, `←/→` days. |
| 6.10 | Subject sorting & pinning | `StatsScreen.jsx` | Sort by percentage, alphabetical, credit, or custom pinned order. |

**Phase 6 exit criteria:**
- Image/PDF timetable upload parses and previews rows.
- PDF report downloads from Stats screen.
- Multi-semester switch preserves isolated data.

---

## 5. Data Migration & Supabase Schema

### Local migration

Add a `runMigrations()` function in `store.js` that runs once on app boot:

1. If `att_records` v1 records exist without snapshots, copy live timetable metadata into each record.
2. Migrate `att_student` to include new fields (`subject_goals`, `semester_id`, `updated_at`).
3. Add a `__schema_version__` localStorage marker.

### Supabase migrations

Create `supabase/migrations/001_initial_schema.sql` and subsequent numbered files for:

- `students`, `timetable`, `timetable_overrides`, `attendance_records`, `attendance_summaries`, `holidays` tables.
- Composite indexes:
  - `idx_attendance_student_date ON attendance_records (student_id, record_date)`
  - `idx_timetable_student_day ON timetable (student_id, day_of_week, effective_from)`
  - `idx_overrides_student_date ON timetable_overrides (student_id, date)`
- RLS policies: every table filtered by `student_id = auth.uid()`.
- RPC functions:
  - `is_roll_number_taken(roll_number) -> boolean`
  - `delete_student_account()` — atomic delete across all user tables.

---

## 6. File Change Map

| File | Change type | Phases |
|------|-------------|--------|
| `src/lib/store.js` | Heavy refactor | 1, 2, 3, 4, 6 |
| `src/lib/helpers.js` | Bug fixes + new calendar helpers | 1, 2 |
| `src/lib/bunkCalculator.js` | Edge-case fixes | 1, 4 |
| `src/lib/predictor.js` | New file | 4 |
| `src/lib/syncQueue.js` | New file | 1, 3 |
| `src/lib/supabaseClient.js` | Minor | 1 |
| `src/App.jsx` | Context providers, auth init | 1, 5, 6 |
| `src/main.jsx` | Theme pre-init | 1 |
| `src/index.css` | Responsive + dark contrast | 1, 5 |
| `src/components/AppShell.jsx` | Responsive shell + animations | 1, 5 |
| `src/components/LectureCard.jsx` | Snapshots, direction lock, notes | 1, 2, 5 |
| `src/components/BottomSheet.jsx` | Styling | 5 |
| `src/components/BatchSelector.jsx` | Label fix | 1 |
| `src/components/CalendarGrid.jsx` | New file | 2 |
| `src/components/ManualSummaryModal.jsx` | New file | 3 |
| `src/components/ToastProvider.jsx` | New file | 5 |
| `src/contexts/*` | New files | 1, 2, 3, 5 |
| `src/screens/HomeScreen.jsx` | Calendar, editor v2, overrides | 1, 2, 5, 6 |
| `src/screens/StatsScreen.jsx` | Summaries, credits, heatmap, export | 3, 4, 5, 6 |
| `src/screens/BunkCalcScreen.jsx` | Prediction, per-subject goals | 4, 5 |
| `src/screens/SettingsScreen.jsx` | Diagnostics, atomic clear | 1, 5, 6 |
| `src/screens/TimetablePreviewScreen.jsx` | Effective dates, duplicate | 2, 5 |
| `src/screens/TimetableSetupScreen.jsx` | OCR upload | 6 |
| `supabase/migrations/*.sql` | New files | 1, 2, 3, 4, 6 |
| `src/locales/en.json` | New file | 6 |
| `tools/ollamaTimetableParser.js` | Integrate / clean | 6 |

---

## 7. Testing & Verification Strategy

1. **Automated checks after every phase:**
   - `npm install` (verify peer deps after upgrades)
   - `npm run lint`
   - `npm run build`

2. **Manual smoke tests per phase:**
   - Sign-in / offline fallback
   - Mark attendance, edit timetable, verify stats stable
   - Jump dates, calendar navigation, holiday handling
   - Add manual summary, check hybrid stats
   - Bunk calculator predictions
   - Responsive resize

3. **Edge-case regression tests from the audit matrix:**
   - Change timetable mid-semester → past stats unchanged.
   - Rename subject → history stays together.
   - Add extra Saturday class → weekly template unchanged.
   - Enter summary overlapping daily logs → conflict warning.
   - Mark future date → disabled.

4. **Data integrity verification script:**
   - Add a temporary diagnostics function that asserts every record has a snapshot and every summary sums correctly.

---

## 8. Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Large refactor breaks existing local data | High | One-time migration helper; backup old keys before rewriting; test with seed data. |
| Supabase schema changes require manual DB update | High | Versioned SQL migrations committed; deployment instructions included. |
| Phase scope grows beyond manageable | Medium | Strict phase boundaries; each phase ends buildable; no cross-phase file edits in one PR. |
| React Context causes performance issues | Medium | Use memoized selectors; keep stores flat; only subscribe screens to relevant slices. |
| OCR parser unreliable | Low | Parser output is preview-only; user corrects before save. |
| Timezone/date edge cases persist | High | Add unit-style helper tests and explicit local-time formatting. |

---

## 9. Open Questions / Decisions Needed

Before implementation begins, please confirm:

1. **Branch strategy:** Should each phase land as a separate commit/PR on `main`, or do you want a long-lived feature branch?
2. **Supabase access:** Do you have admin access to run the SQL migrations, or should the code degrade gracefully when new columns are missing?
3. **OCR runtime:** Do you want OCR to run in-browser (e.g. Tesseract.js) or via a backend/edge function? The current `ollamaTimetableParser.js` is Node-only and not integrated.
4. **Scope trimming:** If timeline becomes tight, which phase would you cut first? (Recommendation: keep Phases 1–4 as core product; treat 5–6 as polish/advanced.)
5. **Testing budget:** Should I add a lightweight test framework (Vitest) for the calculation/prediction helpers, or rely on lint + build + manual smoke?

---

## 10. Suggested First Implementation Block

Even though the goal is the full transformation, the **only safe place to start is Phase 1**. Implementing calendar UI or manual summaries before the data model is fixed will multiply bugs and create expensive rework.

**First block to approve:** Phase 1 tasks 1.1 through 1.13 (data safety + foundation fixes). Estimated 1–2 focused sessions.
