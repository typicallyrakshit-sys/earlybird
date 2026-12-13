---
name: diagnosing-bugs
description: Use when a Vitest test fails, code throws a terminal error, or a runtime bug is reported.
---
# Diagnosing Bugs Skill

When a bug or failing test occurs, follow this strict cycle:
1. **Isolate:** Re-run the specific failing test file using Vitest. Locate the exact line of code that triggered the failure.
2. **Hypothesize:** Explain in 1 sentence why the assertion failed (e.g., "The button click didn't trigger the modal state change").
3. **Trace:** Read the source file associated with that logic. Ensure variables are initialized and event listeners are properly registered.
4. **Fix & Verify:** Implement the fix, then immediately re-run the tests. Do not move on until the terminal reports 0 failures.
