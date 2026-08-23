# AI Fix — Issue #2: Cleanup: Remove dead code and unused imports

**Issue body:**

This is an automated issue created by the AI agent to track planned code quality improvements. The AI will fix this in a subsequent run.

---

**AI-proposed fix:**

I do not have direct access to the repository contents, so I cannot provide file-specific line-by-line diffs. However, I can give you a clear, actionable cleanup plan that can be applied directly once the codebase is inspected.

## Root Cause Analysis

Dead code and unused imports accumulate from:
- Rapid prototyping where functions/files are commented out rather than deleted.
- Refactoring sessions that leave orphaned imports behind.
- Copy-pasted boilerplate that included libraries never used in the final logic.
- Lack of automated linting in CI, so unused artifacts are never flagged.

These artifacts increase maintenance cost, slow build/interpret times, and create false positives during code reviews.

## Exact Code Changes Needed

### Step 1: Identify the language and run a linter
- **Python:** run `flake8`, `pylint`, or `ruff` across the repo.
- **JavaScript/TypeScript:** run `eslint`.
- **Java:** run `IntelliJ → Analyze → Inspect Code` or `mvn spotbugs`.
- **C#:** run `dotnet format --verify-no-changes` or Visual Studio Code Analysis.

### Step 2: Remove unused imports
Example pattern (Python) — repeat for every offending file:

**Before: `attendance/views.py`**
```python
from django.shortcuts import render, redirect
from django.http import JsonResponse
from datetime import datetime, timedelta
import json  # unused
```

**After:**
```python
from django.shortcuts import render, redirect
from django.http import JsonResponse
from datetime import datetime
```

### Step 3: Delete dead functions/classes
Look for code with no references. Example pattern:

**Before: `attendance/utils.py`**
```python
def _legacy_format_date(date_obj):
    return date_obj.strftime("%d-%m-%Y")
```

If `_legacy_format_date` has zero callers, remove it. If it is part of a public API, mark it deprecated instead of deleting.

### Step 4: Remove commented-out code blocks
Delete any block like:

```python
# def old_mark_attendance(request):
#     ...
```

If the logic has historical value, rely on Git history rather than inline comments.

### Step 5: Remove unused variables and unreachable branches
Example pattern:

**Before:**
```python
def process_attendance(records):
    unused_counter = 0
    if records:
        return sum(r['present'] for r in records)
    else:
        return 0  # unreachable if the else is never hit
```

**After:**
```python
def process_attendance(records):
    return sum(r['present'] for r in records)
```

### Step 6: Clean up empty/duplicate files
- Delete `attendance/temp.py`, `attendance/old_views.py.bak`, or similar scratch files.
- Merge duplicate utility modules (e.g., `helpers.py` and `utils.py`).

## Follow-Up Actions

1. **Open a single cleanup PR** with a clear title: `refactor: remove dead code and unused imports (#2)`.
2. **Keep the PR purely cosmetic** — do not mix behavior changes with cleanup.
3. **Add linting to CI** so this issue does not recur:
   - GitHub Actions workflow running `ruff check .` (Python) or `eslint .` (JS/TS).
   - Block merges on lint failures.
4. **Run the test suite** after cleanup to ensure no living code was accidentally deleted.
5. **Close issue #2** once the PR is merged and reference the merge commit.

If you can paste the relevant file paths or a sample of the code, I can produce the exact diff for this repository.
