import { toLunar } from './lunar'

/**
 * Vietnamese holidays for the day cards: the public holidays, the traditional days of the lunar
 * calendar, and the widely kept observances. Lunar days never fall in a leap month.
 */
export interface Holiday {
  name: string
  /** official: a public holiday; traditional: a lunar-calendar festival; observance: a day people mark. */
  kind: 'official' | 'traditional' | 'observance'
  /** Which calendar the date is fixed in: solar holidays get the blue border, lunar ones the gold. */
  calendar: 'solar' | 'lunar'
}

type Entry = [month: number, day: number, name: string, kind: Holiday['kind']]

const SOLAR: Entry[] = [
  [1, 1, 'Tết Dương lịch', 'official'],
  [2, 14, 'Valentine', 'observance'],
  [3, 8, 'Quốc tế Phụ nữ', 'observance'],
  [4, 30, 'Giải phóng miền Nam', 'official'],
  [5, 1, 'Quốc tế Lao động', 'official'],
  [6, 1, 'Quốc tế Thiếu nhi', 'observance'],
  [9, 2, 'Quốc khánh', 'official'],
  [10, 20, 'Phụ nữ Việt Nam', 'observance'],
  [11, 20, 'Nhà giáo Việt Nam', 'observance'],
  [12, 24, 'Đêm Giáng sinh', 'observance'],
  [12, 25, 'Giáng sinh', 'observance'],
]

const LUNAR: Entry[] = [
  [1, 1, 'Mùng 1 Tết', 'official'],
  [1, 2, 'Mùng 2 Tết', 'official'],
  [1, 3, 'Mùng 3 Tết', 'official'],
  [1, 15, 'Rằm tháng Giêng', 'traditional'],
  [3, 3, 'Tết Hàn thực', 'traditional'],
  [3, 10, 'Giỗ Tổ Hùng Vương', 'official'],
  [4, 15, 'Phật đản', 'traditional'],
  [5, 5, 'Tết Đoan ngọ', 'traditional'],
  [7, 15, 'Vu Lan', 'traditional'],
  [8, 15, 'Tết Trung thu', 'traditional'],
  [12, 23, 'Ông Công Ông Táo', 'traditional'],
]

export function holidaysOn(date: Date): Holiday[] {
  const found: Holiday[] = []
  const m = date.getMonth() + 1
  const d = date.getDate()
  for (const [hm, hd, name, kind] of SOLAR) if (hm === m && hd === d) found.push({ name, kind, calendar: 'solar' })

  const l = toLunar(date)
  if (!l.leap) {
    for (const [hm, hd, name, kind] of LUNAR) if (hm === l.month && hd === l.day) found.push({ name, kind, calendar: 'lunar' })
  }
  // Giao thừa: the last day of tháng Chạp, which is the 29th in a short year. Tomorrow tells.
  if (l.month === 12 && !l.leap && l.day >= 29) {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
    const ln = toLunar(next)
    if (ln.month === 1 && ln.day === 1) found.push({ name: 'Giao thừa', kind: 'official', calendar: 'lunar' })
  }
  return found
}

/** The border a card wears for these holidays: gold wins when a day has both. */
export function holidayBorder(holidays: Holiday[]): 'lunar' | 'solar' | null {
  if (holidays.some((h) => h.calendar === 'lunar')) return 'lunar'
  return holidays.length ? 'solar' : null
}
