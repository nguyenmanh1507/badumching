import { describe, expect, it } from 'vitest'
import { lunarLabel, lunarSpan, toLunar } from './lunar'
import { holidayBorder, holidaysOn } from './holidays'

const day = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const names = (iso: string) => holidaysOn(day(iso)).map((h) => h.name)

describe('toLunar', () => {
  it('finds Tết on the right day', () => {
    for (const iso of ['2024-02-10', '2025-01-29', '2026-02-17', '2027-02-06']) {
      expect(toLunar(day(iso))).toMatchObject({ day: 1, month: 1, leap: false })
    }
    expect(toLunar(day('2026-02-17')).year).toBe(2026)
  })

  it('knows the leap sixth month of 2025', () => {
    expect(toLunar(day('2025-07-25'))).toEqual({ day: 1, month: 6, year: 2025, leap: true })
    expect(lunarLabel(day('2025-07-25'))).toBe('1/6n')
    expect(toLunar(day('2025-06-25'))).toMatchObject({ day: 1, month: 6, leap: false })
  })

  it('puts the late months of the solar year in the previous lunar year', () => {
    expect(toLunar(day('2026-02-16'))).toMatchObject({ month: 12, year: 2025 })
  })

  it('labels a weekend across a lunar month', () => {
    const sat = day('2026-02-14')
    expect(lunarSpan(sat, day('2026-02-15'))).toBe('27–28/12')
    expect(lunarSpan(day('2026-02-16'), day('2026-02-17'))).toBe('29/12–1/1')
  })
})

describe('holidaysOn', () => {
  it('finds the lunar festivals', () => {
    expect(names('2026-09-25')).toContain('Tết Trung thu')
    expect(names('2026-04-26')).toContain('Giỗ Tổ Hùng Vương')
    expect(names('2026-02-18')).toContain('Mùng 2 Tết')
  })

  it('skips festivals in a leap month', () => {
    // 15/6 nhuận 2025: nothing; and the real 15/7 (Vu Lan) is 2025-09-06.
    expect(names('2025-08-08')).toEqual([])
    expect(names('2025-09-06')).toContain('Vu Lan')
  })

  it('puts Giao thừa on the last day of tháng Chạp, 29 or 30', () => {
    expect(names('2026-02-16')).toContain('Giao thừa') // tháng Chạp of Ất Tỵ has 29 days
    expect(names('2025-01-28')).toContain('Giao thừa')
    expect(names('2024-02-09')).toContain('Giao thừa')
    expect(names('2026-02-15')).not.toContain('Giao thừa')
  })

  it('finds the solar holidays', () => {
    expect(names('2026-04-30')).toEqual(['Giải phóng miền Nam'])
    expect(names('2026-09-02')).toEqual(['Quốc khánh'])
    expect(names('2026-10-20')).toEqual(['Phụ nữ Việt Nam'])
    expect(names('2026-12-08')).toEqual([])
  })

  it('wears gold over blue', () => {
    expect(holidayBorder(holidaysOn(day('2026-02-17')))).toBe('lunar')
    expect(holidayBorder(holidaysOn(day('2026-09-02')))).toBe('solar')
    expect(holidayBorder([])).toBeNull()
  })
})
