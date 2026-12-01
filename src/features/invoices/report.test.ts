import { describe, expect, it } from 'vitest'
import { manualDraft, monthRange, visibleId, type ManualFields } from './model'
import { reportCsv, summarize } from './report'
const vehicles = [{ id: 'v', plate: 'DEMO-01', name: 'Xe "A"' }]
describe('monthly vehicle totals', () => {
  it('counts invoice headers, sums thousandths, and includes unassigned invoices', () => {
    const report = summarize(
      [
        { vehicle_id: 'v', quantity_liters: 0.1, total_amount: 11 },
        { vehicle_id: 'v', quantity_liters: 0.2, total_amount: 22 },
        { vehicle_id: null, quantity_liters: 20, total_amount: 500000 },
      ],
      vehicles,
    )
    expect(report.rows).toEqual([
      { id: '', label: 'Chưa gán xe', count: 1, liters: 20, amount: 500000 },
      {
        id: 'v',
        label: 'DEMO-01 · Xe "A"',
        count: 2,
        liters: 0.3,
        amount: 33,
      },
    ])
    expect(report.total).toEqual({ count: 3, liters: 20.3, amount: 500033 })
    const csv = reportCsv(report)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('Xe ""A"""')
    expect(csv).toContain('"Tổng cộng";"3";"20,3";"500033"')
  })
  it('has a zero total for empty months', () =>
    expect(summarize([], [])).toEqual({
      rows: [],
      total: { count: 0, liters: 0, amount: 0 },
    }))
  it('uses inclusive start and exclusive next month without timezone conversion', () => {
    expect(monthRange('2026-12')).toEqual(['2026-12-01', '2027-01-01'])
    expect(monthRange('2024-02')).toEqual(['2024-02-01', '2024-03-01'])
    expect(() => monthRange('2026-13')).toThrow()
  })
})
const fields: ManualFields = {
  date: '2026-10-15',
  plate: ' demo-01 ',
  liters: '20',
  cost: '25000',
  mode: 'price',
  symbol: '',
  number: '',
  lookup: '',
}
describe('manual entry', () => {
  it('derives total or unit price', () => {
    const draft = manualDraft(fields)
    expect(
      manualDraft({ ...fields, liters: '1,005', cost: '100' }).total_amount,
    ).toBe(101)
    expect(draft.total_amount).toBe(500000)
    expect(draft.plate).toBe('DEMO-01')
    expect(
      manualDraft({ ...fields, liters: '1,5', mode: 'total', cost: '100' })
        .items[0].unit_price,
    ).toBe(67)
  })
  it('preserves partial invoice identifiers', () => {
    expect(manualDraft({ ...fields, number: '00001' })).toMatchObject({
      symbol: '',
      number: '00001',
    })
    expect(visibleId('~internal')).toBe('')
  })
  it.each([
    { liters: '0' },
    { liters: '4,4321' },
    { cost: '-20' },
    { date: '2026-11-31' },
    { symbol: '~reserved' },
    { plate: ' ' },
  ])('validates required fields and precision %#', (invalid) => {
    expect(() => manualDraft({ ...fields, ...invalid })).toThrow()
  })
})
