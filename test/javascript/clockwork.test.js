import { test } from "node:test"
import assert from "node:assert/strict"
import * as c from "#lib/clockwork"
import { timeInWords } from "#lib/words"
import { formatOffset, inZone, offset } from "#lib/zones"

const time = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime() // December 2026, the 15th is a Tuesday

test("when an alarm rings next", () => {
  const alarm = { time: "07:30", days: [], on: true }
  assert.equal(c.nextRing(alarm, time(15, 6)), time(15, 7, 30))
  assert.equal(c.nextRing(alarm, time(15, 8)), time(16, 7, 30))
  assert.equal(c.nextRing({ ...alarm, days: [2] }, time(15, 8)), time(22, 7, 30))
  assert.equal(c.nextRing({ ...alarm, days: [6, 7] }, time(15, 8)), time(19, 7, 30))
  assert.equal(c.nextRing({ ...alarm, snooze: time(15, 9) }, time(15, 8)), time(15, 9))
  assert.equal(c.nextRing({ ...alarm, on: false }, time(15, 6)), null)
})

test("an alarm rings once, on its days, and not for a time passed before it was set", () => {
  const alarm = { time: "07:30", days: [2], on: true, armed: time(14, 20) }
  assert.equal(c.dueRing(alarm, time(15, 7, 29)), null)
  assert.equal(c.dueRing(alarm, time(15, 7, 31)), time(15, 7, 30))
  assert.equal(c.dueRing({ ...alarm, rung: time(15, 7, 30) }, time(15, 7, 31)), null)
  assert.equal(c.dueRing({ ...alarm, armed: time(15, 7, 31) }, time(15, 7, 32)), null)
  assert.equal(c.dueRing(alarm, time(15, 7, 45)), null) // too late
  assert.equal(c.dueRing(alarm, time(16, 7, 31)), null) // a Wednesday
  assert.equal(c.dueRing({ ...alarm, time: "23:58" }, time(16, 0, 1)), time(15, 23, 58))
  assert.equal(c.dueRing({ ...alarm, rung: time(15, 7, 30), snooze: time(15, 7, 36) }, time(15, 7, 37)), time(15, 7, 36))
})

test("timers pause, resume and extend", () => {
  let timer = c.startTimer({ length: 60e3, left: 60e3 }, 1000)
  assert.equal(c.timerLeft(timer, 11e3), 50e3)
  timer = c.pauseTimer(timer, 11e3)
  assert.equal(c.timerLeft(timer, 99e3), 50e3)
  timer = c.extendTimer(c.startTimer(timer, 100e3), 60e3)
  assert.equal(c.timerLeft(timer, 100e3), 110e3)
  assert.equal(c.timerLeft(timer, 1e9), 0)
  assert.equal(c.resetTimer(timer).left, 60e3)
})

test("durations are written and read", () => {
  assert.equal(c.formatDuration(3725e3), "1:02:05")
  assert.equal(c.formatDuration(1, { up: true }), "00:01")
  assert.equal(c.formatDuration(61234, { hundredths: true }), "01:01.23")
  const cases = { 5: 300, "1:30": 90, "1:00:00": 3600, "1h30": 5400, "2h": 7200, "90s": 90, "10 min": 600, "1h 5m 3s": 3903, "2,5": 150 }
  for (const [text, seconds] of Object.entries(cases)) assert.equal(c.parseDuration(text), seconds * 1000, text)
  for (const text of ["", "abc", "5 pommes", "-3"]) assert.equal(c.parseDuration(text), null, text)
})

test("a long break after four rounds", () => {
  let state = { phase: "work", done: 0 }
  const seen = []
  for (let i = 0; i < 9; i++) { state = c.nextPhase(state); seen.push(state.phase) }
  assert.deepEqual(seen, ["short", "work", "short", "work", "short", "work", "long", "work", "short"])
})

test("the time in words", () => {
  const fr = { "0:00": "il est minuit", "12:30": "il est midi et demi", "1:00": "il est une heure du matin", "15:45": "il est quatre heures moins le quart de l'après-midi",
    "21:21": "il est neuf heures vingt et une du soir", "23:55": "il est minuit moins cinq", "8:32": "il est huit heures trente-deux du matin" }
  const en = { "0:00": "it's midnight", "12:15": "it's quarter past noon", "15:00": "it's three o'clock in the afternoon", "11:40": "it's twenty to noon",
    "9:07": "it's nine oh seven in the morning", "20:30": "it's half past eight in the evening", "12:07": "it's twelve oh seven in the afternoon" }
  for (const [lang, cases] of [["fr", fr], ["en", en]]) {
    for (const [at, words] of Object.entries(cases)) assert.equal(timeInWords(...at.split(":").map(Number), lang), words)
  }
})

test("times elsewhere", () => {
  const noon = Date.UTC(2026, 6, 1, 12)
  assert.equal(inZone(noon, "Asia/Tokyo").hour, 21)
  assert.deepEqual([offset(noon, "Europe/Paris"), offset(noon, "Asia/Calcutta"), offset(noon, "America/New_York")], [120, 330, -240])
  assert.deepEqual([330, -180, 0].map(formatOffset), ["+5:30", "−3", "+0"])
})
