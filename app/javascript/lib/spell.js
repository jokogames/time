// Durations in words, for people.

import { lang, t } from "#lib/i18n"

const list = parts => parts.length < 2 ? parts.join("") : parts.slice(0, -1).join(", ") + t("units.and") + parts.at(-1)

// { years, months, days } → "2 years, 1 month and 3 days"
export function spellGap({ years, months, days }) {
  const said = [["years", years], ["months", months], ["days", days]].filter(([, count]) => count)
  return list((said.length ? said : [["days", 0]]).map(([unit, count]) => t(`units.${unit}`, { count })))
}

// Milliseconds → its two biggest units, down to the minute: "1 day and 4 h"
export function spellTime(ms) {
  const minutes = Math.floor(ms / 60e3)
  if (minutes < 1) return t("units.soon")
  const all = [["days", Math.floor(minutes / 1440)], ["hours", Math.floor(minutes / 60) % 24], ["minutes", minutes % 60]]
  const first = all.findIndex(([, count]) => count)
  return list(all.slice(first, first + 2).filter(([, count]) => count).map(([unit, count]) => t(`units.${unit}`, { count })))
}

export const collate = (a, b) => a.localeCompare(b, lang)
