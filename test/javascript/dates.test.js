import { test } from "node:test"
import assert from "node:assert/strict"
import * as d from "#lib/dates"

test("days come and go through their number", () => {
  assert.equal(d.toNumber("1970-01-01"), 0)
  for (const day of ["0044-03-15", "1582-10-15", "2000-02-29", "2026-12-31"]) assert.equal(d.fromNumber(d.toNumber(day)), day)
  assert.ok(!d.isDay("2026-02-29") && !d.isDay("2026-13-01") && !d.isDay("") && d.isDay("2028-02-29"))
})

test("weeks follow ISO 8601", () => {
  assert.deepEqual(d.isoWeek("2026-12-15"), { year: 2026, week: 51 })
  assert.deepEqual(d.isoWeek("2027-01-01"), { year: 2026, week: 53 })
  assert.deepEqual(d.isoWeek("2024-12-30"), { year: 2025, week: 1 })
  assert.deepEqual([2025, 2026].map(d.weeksInYear), [52, 53])
  assert.equal(d.weekday("2026-12-13"), 7)
  assert.equal(d.monday("2026-12-13"), "2026-12-07")
  assert.equal(d.weekday("1960-02-29"), 1)
})

test("months of different lengths", () => {
  assert.equal(d.addMonths("2026-01-31", 1), "2026-02-28")
  assert.equal(d.addMonths("2026-01-31", -2), "2025-11-30")
  assert.equal(d.addMonths("2024-02-29", 12), "2025-02-28")
  assert.deepEqual(d.difference("2024-02-29", "2026-03-01"), { years: 2, months: 0, days: 1, total: 731 })
  assert.deepEqual(d.difference("2026-03-01", "2024-02-29"), d.difference("2024-02-29", "2026-03-01"))
})

test("France's holidays", () => {
  assert.equal(d.easter(2026), "2026-04-05")
  assert.equal(d.easter(2000), "2000-04-23")
  assert.equal(d.holiday("2026-05-14"), "ascension")
  assert.equal(d.holiday("2026-05-25"), "whit_monday")
  assert.equal(d.holiday("2008-05-01"), "labour") // Ascension too, that year
  assert.equal(d.holidays(2026).size, 11)
})

test("working days", () => {
  assert.equal(d.workdays("2026-01-01", "2026-12-31", { skipHolidays: false }), 261)
  assert.equal(d.workdays("2026-12-21", "2027-01-03"), 8)
  assert.equal(d.workdays("2026-12-19", "2026-12-20"), 0)
  assert.equal(d.addWorkdays("2026-12-24", 1), "2026-12-28")
  assert.equal(d.addWorkdays("2026-12-28", -1), "2026-12-24")
  assert.equal(d.addWorkdays("2026-12-24", 1, { skipHolidays: false }), "2026-12-25")
})

test("the moon", () => {
  // New on 2024-01-11, full on 2024-01-25: the mean cycle may miss them by a day.
  assert.ok(Math.min(d.moon(Date.UTC(2024, 0, 11, 12)), 1 - d.moon(Date.UTC(2024, 0, 11, 12))) < 0.035)
  assert.ok(Math.abs(d.moon(Date.UTC(2024, 0, 25, 18)) - 0.5) < 0.035)
  const phases = Array.from({ length: 365 }, (_, i) => d.moonPhase(d.addDays("2026-01-01", i))).filter(phase => phase !== null)
  assert.ok(phases.length === 49 || phases.length === 50)
  phases.forEach((phase, i) => { if (i) assert.equal(phase, (phases[i - 1] + 1) % 4) })
})
