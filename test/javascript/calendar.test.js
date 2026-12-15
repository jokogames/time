import { test } from "node:test"
import assert from "node:assert/strict"
import { agenda, columns, occurrences } from "#lib/recurrence"
import { calendarFile } from "#lib/ics"
import { bounds, extent, pack, readPartial, ticks } from "#lib/span"
import { toNumber } from "#lib/dates"

const starts = (event, from, to) => occurrences(event, from, to).map(item => item.start)

test("events repeat", () => {
  assert.deepEqual(starts({ start: "2026-12-01", repeat: "weekly" }, "2026-12-10", "2026-12-31"), ["2026-12-15", "2026-12-22", "2026-12-29"])
  assert.deepEqual(starts({ start: "2026-01-31", repeat: "monthly" }, "2026-02-01", "2026-04-30"), ["2026-02-28", "2026-03-31", "2026-04-30"])
  assert.deepEqual(starts({ start: "1990-07-31", repeat: "yearly" }, "2026-01-01", "2026-12-31"), ["2026-07-31"])
  assert.deepEqual(starts({ start: "2026-12-01", repeat: "daily", until: "2026-12-03" }, "2026-11-01", "2026-12-31"), ["2026-12-01", "2026-12-02", "2026-12-03"])
  assert.deepEqual(starts({ start: "2026-12-01", repeat: "" }, "2026-12-02", "2026-12-31"), [])
})

test("an event that began before the view still shows", () => {
  assert.equal(occurrences({ start: "2026-12-19", end: "2027-01-03" }, "2027-01-01", "2027-01-31").length, 1)
  assert.deepEqual(occurrences({ start: "2020-12-30", end: "2021-01-02", repeat: "yearly" }, "2026-01-01", "2026-01-31").map(o => [o.start, o.end]), [["2025-12-30", "2026-01-02"]])
})

test("the agenda is in order", () => {
  const events = [{ title: "b", start: "2026-12-02", time: "10:00" }, { title: "a", start: "2026-12-02" }, { title: "c", start: "2026-12-01", time: "23:00" }]
  assert.deepEqual(agenda(events, "2026-12-01", "2026-12-03").map(item => item.event.title), ["c", "a", "b"])
})

test("events at the same time stand side by side", () => {
  const list = columns([{ from: 0, to: 60 }, { from: 30, to: 90 }, { from: 60, to: 120 }, { from: 200, to: 260 }])
  assert.deepEqual(list.map(item => [item.lane, item.lanes]), [[0, 2], [1, 2], [0, 2], [0, 1]])
})

test("the exported calendar", () => {
  const file = calendarFile([
    { id: "a", title: "Déjeuner, chez Paul; à midi", start: "2026-12-15", end: "2026-12-15", time: "12:00", finish: "13:30", repeat: "weekly", until: "2027-01-01", notes: "un\ndeux" },
    { id: "b", title: "é".repeat(60), start: "2026-12-31", end: "2027-01-01" }
  ], new Date(Date.UTC(2026, 11, 15)))
  for (const line of ["DTSTAMP:20261215T000000Z", "DTSTART:20261215T120000", "DTEND:20261215T133000", "RRULE:FREQ=WEEKLY;UNTIL=20270101T235900",
    "SUMMARY:Déjeuner\\, chez Paul\\; à midi", "DESCRIPTION:un\\ndeux", "DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270102"]) assert.ok(file.includes(`\r\n${line}\r\n`), line)
  for (const line of file.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75)
  assert.ok(file.replaceAll("\r\n ", "").includes("é".repeat(60)))
})

test("vague dates", () => {
  const cases = { 1998: "1998", "09/2004": "2004-09", "14/7/2004": "2004-07-14", "2004-09": "2004-09", "2026-02-30": null, "13/2004": null, hier: null, "": null }
  for (const [text, partial] of Object.entries(cases)) assert.equal(readPartial(text), partial, text)
  assert.deepEqual(bounds("2024-02"), ["2024-02-01", "2024-02-29"])
  assert.deepEqual(extent({ start: "1970", end: "now" }, "1971-01-01"), [0, 366])
  assert.deepEqual(extent({ start: "1970-01-02", end: "" }, "2026-01-01"), [1, 2])
})

test("the timeline packs its rows", () => {
  const boxes = [{ from: 0, to: 100 }, { from: 50, to: 80 }, { from: 110, to: 200 }]
  assert.equal(pack(boxes), 2)
  assert.deepEqual(boxes.map(box => box.row), [0, 1, 0])
})

test("the axis has round marks at every zoom", () => {
  const from = toNumber("1990-06-15"), to = toNumber("2026-12-15")
  const years = ticks(from, to, 1000 / (to - from))
  assert.equal(years.unit, "year")
  assert.ok(years.marks.every(mark => Number(mark.day.slice(0, 4)) % years.count === 0 && mark.day.endsWith("-01-01")))
  assert.deepEqual(ticks(toNumber("2026-12-15"), toNumber("2026-12-31"), 12).marks.map(mark => mark.day), ["2026-12-14", "2026-12-21", "2026-12-28"])
  for (let scale = 0.002; scale < 60; scale *= 1.7) {
    const { marks } = ticks(from, from + 1200 / scale, scale)
    assert.ok(marks.length > 1 && marks.length < 25, `${marks.length} marks at ${scale}`)
  }
})
