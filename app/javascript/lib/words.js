// The time in plain words, French or English.

const FR = ["zéro", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze",
  "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"]
const FR_TENS = { 2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante" }
const EN = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
const EN_TENS = { 2: "twenty", 3: "thirty", 4: "forty", 5: "fifty" }

function french(n) { // feminine: both hours and minutes are
  if (n < 20) return FR[n]
  const tens = FR_TENS[Math.floor(n / 10)], unit = n % 10
  return unit === 0 ? tens : unit === 1 ? `${tens} et une` : `${tens}-${FR[unit]}`
}

function english(n) {
  if (n < 20) return EN[n]
  return EN_TENS[Math.floor(n / 10)] + (n % 10 ? `-${EN[n % 10]}` : "")
}

function inFrench(hours, minutes) {
  const back = [35, 40, 45, 50, 55].includes(minutes)
  const hour = (hours + (back ? 1 : 0)) % 24
  const noon = hour === 12, midnight = hour === 0
  let text = midnight ? "minuit" : noon ? "midi" : `${french(hour % 12 || 12)} heure${hour % 12 === 1 ? "" : "s"}`
  if (minutes === 15) text += " et quart"
  else if (minutes === 30) text += midnight || noon ? " et demi" : " et demie"
  else if (minutes === 45) text += " moins le quart"
  else if (back) text += ` moins ${french(60 - minutes)}`
  else if (minutes) text += ` ${french(minutes)}`
  if (!midnight && !noon) text += hour < 12 ? " du matin" : hour < 18 ? " de l'après-midi" : " du soir"
  return `il est ${text}`
}

function inEnglish(hours, minutes) {
  const name = hour => hour % 24 === 0 ? "midnight" : hour % 24 === 12 ? "noon" : english(hour % 12 || 12)
  const round = minutes % 5 === 0
  const hour = minutes > 30 && round ? hours + 1 : hours
  const special = round && hour % 12 === 0
  let text
  if (minutes === 0) text = special ? name(hour) : `${name(hour)} o'clock`
  else if (round) {
    const gap = minutes > 30 ? 60 - minutes : minutes
    text = `${gap === 30 ? "half" : gap === 15 ? "quarter" : english(gap)} ${minutes > 30 ? "to" : "past"} ${name(hour)}`
  } else text = `${english(hours % 12 || 12)} ${minutes < 10 ? "oh " : ""}${english(minutes)}`
  if (!special) text += hour < 12 ? " in the morning" : hour < 18 ? " in the afternoon" : " in the evening"
  return `it's ${text}`
}

export const timeInWords = (hours, minutes, lang) => (lang === "fr" ? inFrench : inEnglish)(hours, minutes)
