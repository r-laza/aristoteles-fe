import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(
  new URL("../src/pages/CycleEnrollmentsPage.tsx", import.meta.url),
  "utf8",
);
const cycleForm = readFileSync(
  new URL("../src/features/cycles/CycleForm.tsx", import.meta.url),
  "utf8",
);

test("Summer selects a student-specific one to three installment plan", () => {
  assert.match(page, /cycle\.cycleType === "SUMMER"/);
  assert.match(page, /\[1, 2, 3\]\.map/);
  assert.match(page, /preuniversityInstallments/);
});

test("cycle configures the fifteenth or last calendar day", () => {
  assert.match(cycleForm, /value="FIFTEENTH"/);
  assert.match(cycleForm, /value="LAST_DAY"/);
  assert.match(cycleForm, /pensionDueRule/);
  assert.doesNotMatch(page, /id="preuniversity-due-rule"/);
});
