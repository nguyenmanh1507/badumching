/**
 * The Vietnamese lunar calendar (âm lịch), worked out on the device with Hồ Ngọc Đức's algorithm:
 * new moons and solar terms from astronomical series, reckoned in Vietnam's time zone (UTC+7),
 * whatever zone the device itself is in. Good for 1800–2199 at least; no table, no network.
 */

export interface LunarDate {
  day: number
  month: number
  year: number
  /** True in a leap month (tháng nhuận), which repeats the month before it. */
  leap: boolean
}

/** Vietnam's offset from UTC, in hours: the calendar is reckoned there. */
const TZ = 7
const { floor, sin, PI } = Math
const DR = PI / 180

/** Julian day number of a Gregorian calendar date. */
function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = floor((14 - mm) / 12)
  const y = yy + 4800 - a
  const m = mm + 12 * a - 3
  return dd + floor((153 * m + 2) / 5) + 365 * y + floor(y / 4) - floor(y / 100) + floor(y / 400) - 32045
}

/** The day (Julian day number, local to TZ) of the k-th new moon after 1900-01-01. */
function newMoonDay(k: number): number {
  const T = k / 1236.85
  const T2 = T * T
  const T3 = T2 * T
  let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3
  jd1 += 0.00033 * sin((166.56 + 132.87 * T - 0.009173 * T2) * DR)
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3
  let c1 = (0.1734 - 0.000393 * T) * sin(M * DR) + 0.0021 * sin(2 * DR * M)
  c1 = c1 - 0.4068 * sin(Mpr * DR) + 0.0161 * sin(DR * 2 * Mpr)
  c1 = c1 - 0.0004 * sin(DR * 3 * Mpr)
  c1 = c1 + 0.0104 * sin(DR * 2 * F) - 0.0051 * sin(DR * (M + Mpr))
  c1 = c1 - 0.0074 * sin(DR * (M - Mpr)) + 0.0004 * sin(DR * (2 * F + M))
  c1 = c1 - 0.0004 * sin(DR * (2 * F - M)) - 0.0006 * sin(DR * (2 * F + Mpr))
  c1 = c1 + 0.001 * sin(DR * (2 * F - Mpr)) + 0.0005 * sin(DR * (2 * Mpr + M))
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2
  return floor(jd1 + c1 - deltat + 0.5 + TZ / 24)
}

/** Which of the twelve 30° sectors the sun's longitude is in at the start of a day (0 = spring equinox). */
function sunSector(jdn: number): number {
  const T = (jdn - 2451545.5 - TZ / 24) / 36525
  const T2 = T * T
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2
  let dl = (1.9146 - 0.004817 * T - 0.000014 * T2) * sin(DR * M)
  dl += (0.019993 - 0.000101 * T) * sin(DR * 2 * M) + 0.00029 * sin(DR * 3 * M)
  let L = (L0 + dl) * DR
  L -= PI * 2 * floor(L / (PI * 2))
  return floor((L / PI) * 6)
}

/** The first day of the lunar month holding the winter solstice (tháng 11) of a Gregorian year. */
function lunarMonth11(yy: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021
  const k = floor(off / 29.530588853)
  const nm = newMoonDay(k)
  return sunSector(nm) >= 9 ? newMoonDay(k - 1) : nm
}

/** In a 13-month year starting at a11, how many months after tháng 11 the leap month comes. */
function leapMonthOffset(a11: number): number {
  const k = floor((a11 - 2415021.076998695) / 29.530588853 + 0.5)
  let i = 1
  let arc = sunSector(newMoonDay(k + i))
  let last: number
  do {
    last = arc
    i++
    arc = sunSector(newMoonDay(k + i))
  } while (arc !== last && i < 14)
  return i - 1
}

/** The lunar date of a calendar day (the date's own year, month and day; its time is ignored). */
export function toLunar(date: Date): LunarDate {
  const yy = date.getFullYear()
  const dayNumber = jdFromDate(date.getDate(), date.getMonth() + 1, yy)
  const k = floor((dayNumber - 2415021.076998695) / 29.530588853)
  let monthStart = newMoonDay(k + 1)
  if (monthStart > dayNumber) monthStart = newMoonDay(k)
  let a11 = lunarMonth11(yy)
  let b11 = a11
  let year: number
  if (a11 >= monthStart) {
    year = yy
    a11 = lunarMonth11(yy - 1)
  } else {
    year = yy + 1
    b11 = lunarMonth11(yy + 1)
  }
  const day = dayNumber - monthStart + 1
  const diff = floor((monthStart - a11) / 29)
  let leap = false
  let month = diff + 11
  if (b11 - a11 > 365) {
    const leapDiff = leapMonthOffset(a11)
    if (diff >= leapDiff) {
      month = diff + 10
      leap = diff === leapDiff
    }
  }
  if (month > 12) month -= 12
  if (month >= 11 && diff < 4) year -= 1
  return { day, month, year, leap }
}

/** "15/10"; a leap month reads "15/6n". */
export const lunarText = (l: LunarDate): string => `${l.day}/${l.month}${l.leap ? 'n' : ''}`

export const lunarLabel = (date: Date): string => lunarText(toLunar(date))

/** Saturday and Sunday as one label: "19–20/10", or "30/10–1/11" across a month. */
export function lunarSpan(a: Date, b: Date): string {
  const la = toLunar(a)
  const lb = toLunar(b)
  return la.month === lb.month && la.leap === lb.leap ? `${la.day}–${lunarText(lb)}` : `${lunarText(la)}–${lunarText(lb)}`
}

/** The full reading, for a tooltip: "Âm lịch 15/10 (nhuận) năm 2026". */
export const lunarTitle = (date: Date): string => {
  const l = toLunar(date)
  return `Âm lịch ${l.day}/${l.month}${l.leap ? ' (nhuận)' : ''} năm ${l.year}`
}
