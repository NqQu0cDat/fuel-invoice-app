import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import PizZip from 'pizzip'
import { describe, expect, it } from 'vitest'
import {
  amountToWords,
  formatDong,
  formatInvoiceDate,
  formatLiters,
  formatPeriodDate,
  formatPlate,
} from './format'
import {
  buildVoucher,
  calculateDeclaration,
  declarationData,
  headerData,
  initialUsage,
  parseUsage,
  voucherData,
  type Period,
} from './model'
import { renderWord, wordFilename } from './word'

const period: Period = {
  vehicle_id: 'vehicle-1',
  period_from: '2026-04-26',
  period_to: '2026-05-25',
}
const dates = [
  period.period_from,
  ...Array.from(
    { length: 9 },
    (_, i) => '2026-05-' + String(i + 4).padStart(2, '0'),
  ),
  period.period_to,
]
const liters = [60, 60, 60, 70, 60, 70, 55, 60, 60, 60, 70]
const amounts = [
  1765800, 1690200, 1690200, 1971900, 1649400, 1924300, 1511950, 1649400,
  1708800, 1633200, 2013200,
]
const invoices = dates.map((invoice_date, index) => ({
  id: String(index + 1),
  vehicle_id: period.vehicle_id,
  invoice_date,
  quantity_liters: liters[index],
  total_amount: amounts[index],
}))
const previous = { km_end: 96950, fuel_left: 14 }
const fields = {
  ...initialUsage(null, previous),
  km_end: '99750',
  norm: '24',
  fuel_left: '27',
}
const header = headerData(
  period,
  {
    statement_date: '2026-05-26',
    org_name: 'Công ty A & B',
    branch_name: 'Chi nhánh Mẫu',
  },
  'Nguyễn Văn Mẫu',
  '51K-748.31',
)

describe('Vietnamese statement formatting', () => {
  it.each([
    [1860300, 'Một triệu tám trăm sáu mươi nghìn ba trăm đồng.'],
    [19208350, 'Mười chín triệu hai trăm lẻ tám nghìn ba trăm năm mươi đồng.'],
    [1000000, 'Một triệu đồng.'],
    [1005, 'Một nghìn không trăm lẻ năm đồng.'],
    [21, 'Hai mươi mốt đồng.'],
    [105, 'Một trăm lẻ năm đồng.'],
    [0, 'Không đồng.'],
    [1000000505, 'Một tỷ năm trăm lẻ năm đồng.'],
    [1002000024, 'Một tỷ không trăm lẻ hai triệu không trăm hai mươi tư đồng.'],
    [4, 'Bốn đồng.'],
    [10, 'Mười đồng.'],
    [14, 'Mười bốn đồng.'],
    [15, 'Mười lăm đồng.'],
    [25, 'Hai mươi lăm đồng.'],
    [34, 'Ba mươi tư đồng.'],
  ])('reads %i in đồng', (amount, words) => {
    expect(amountToWords(amount)).toBe(words)
  })

  it('formats dates, amounts, liters and plates for the templates', () => {
    expect(formatInvoiceDate('2026-05-04')).toBe('04 – 05 – 2026')
    expect(formatPeriodDate('2026-04-26')).toBe('26/4/2026')
    expect(formatDong(1765800)).toBe('1.765.800')
    expect(formatLiters(60)).toBe('60')
    expect(formatLiters(55.5)).toBe('55,5')
    expect(formatLiters(2.0125)).toBe('2,013')
    expect(formatPlate('51K-748.31')).toBe('51K – 748.31')
  })
})

describe('statement calculations', () => {
  it('filters by vehicle and inclusive dates, sorts by date and pads to 15 rows', () => {
    const voucher = buildVoucher(
      [
        ...[...invoices].reverse(),
        { ...invoices[0], id: 'another-car', vehicle_id: 'vehicle-2' },
        { ...invoices[0], id: 'before-period', invoice_date: '2026-04-25' },
        { ...invoices[0], id: 'after-period', invoice_date: '2026-05-26' },
      ],
      period,
    )
    expect(voucher).toMatchObject({ count: 11, liters: 685, amount: 19208350 })
    expect(voucher.rows).toHaveLength(15)
    expect(voucher.rows[0]).toEqual({
      stt: 1,
      date: '26 – 04 – 2026',
      content: 'Hoá đơn GTGT 60L',
      amount: '1.765.800',
    })
    expect(voucher.rows[1]).toEqual({
      stt: 2,
      date: '04 – 05 – 2026',
      content: '60L',
      amount: '1.690.200',
    })
    expect(voucher.rows[10].date).toBe('25 – 05 – 2026')
    expect(voucher.rows[14]).toEqual({
      stt: 15,
      date: '',
      content: '',
      amount: '',
    })
  })

  it('uses invoice-level liters and payment totals, retaining decimal quantities and rows past 15', () => {
    const multiLine = {
      ...invoices[0],
      quantity_liters: 55.5,
      total_amount: 800000,
      invoice_items: [
        { unit: 'lít', quantity: 20 },
        { unit: 'lít', quantity: 35.5 },
        { unit: 'cái', quantity: 42 },
      ],
    }
    const voucher = buildVoucher([multiLine], period)
    expect(voucher).toMatchObject({ count: 1, liters: 55.5, amount: 800000 })
    expect(voucher.rows[0].content).toBe('Hoá đơn GTGT 55,5L')
    const many = Array.from({ length: 16 }, (_, index) => ({
      ...multiLine,
      id: String(index),
    }))
    expect(buildVoucher(many, period).rows).toHaveLength(16)
  })

  it('uses opening values from the preceding period and keeps saved edits', () => {
    expect(initialUsage(null, previous)).toEqual({
      km_start: '96950',
      km_end: '',
      norm: '',
      fuel_prev: '14',
      fuel_left: '',
    })
    expect(initialUsage(null, null)).toMatchObject({
      km_start: '',
      fuel_prev: '0',
    })
    const edited = parseUsage({
      ...fields,
      km_start: '96960',
      fuel_prev: '12,5',
    })
    expect(initialUsage(edited, previous)).toEqual({
      ...fields,
      km_start: '96960',
      fuel_prev: '12,5',
    })
  })

  it('computes usage, suggests the closing stock and detects deviations', () => {
    const voucher = buildVoucher(invoices, period)
    const usage = parseUsage(fields)
    expect(calculateDeclaration(usage, voucher.liters)).toEqual({
      km_total: 2800,
      fuel_bought: 685,
      fuel_total: 699,
      fuel_norm_used: 672,
      fuel_actual: 672,
      expected: 672,
      suggested: 27,
      differsFromNorm: false,
    })
    expect(
      calculateDeclaration({ ...usage, fuel_left: 26 }, voucher.liters),
    ).toMatchObject({
      fuel_norm_used: 673,
      fuel_actual: 673,
      differsFromNorm: true,
    })
    expect(
      calculateDeclaration(
        {
          km_start: 0,
          km_end: 1,
          norm: 0.05,
          fuel_prev: 0.1,
          fuel_left: 0.02,
        },
        0.2,
      ),
    ).toMatchObject({
      fuel_total: 0.3,
      expected: 0.001,
      suggested: 0.299,
      fuel_actual: 0.28,
    })
  })

  it('explains missing or invalid odometer readings', () => {
    expect(() => parseUsage({ ...fields, km_start: '' })).toThrow(
      'Vui lòng nhập số km đầu kỳ.',
    )
    expect(() => parseUsage({ ...fields, km_end: '' })).toThrow(
      'Vui lòng nhập số km cuối kỳ.',
    )
    expect(() => parseUsage({ ...fields, km_end: '96949' })).toThrow(
      'Số km cuối kỳ phải lớn hơn hoặc bằng số km đầu kỳ.',
    )
  })
})

const wordNamespace =
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const template = (name: string) =>
  Uint8Array.from(readFileSync(resolve('templates', name))).buffer

function elements(node: Document | Element, name: string) {
  return [...node.getElementsByTagNameNS(wordNamespace, name)]
}

function wordText(node: Document | Element) {
  return elements(node, 't')
    .map((element) => element.textContent)
    .join('')
}

function readWord(bytes: ArrayBuffer) {
  const xml = new PizZip(bytes).file('word/document.xml')?.asText()
  expect(xml).toBeTruthy()
  const document = new DOMParser().parseFromString(xml!, 'application/xml')
  expect(document.querySelector('parsererror')).toBeNull()
  expect(wordText(document)).not.toMatch(/[{}]/)
  return document
}

describe('rendering the supplied Word templates', () => {
  it('clones 15 real table rows and fills the voucher totals', () => {
    const voucher = buildVoucher(invoices, period)
    const document = readWord(
      renderWord(template('mau-bang-ke-chung-tu.docx'), {
        ...header,
        ...voucherData(voucher),
      }),
    )
    const table = elements(document, 'tbl')[0]
    const rows = elements(table, 'tr').map((row) =>
      elements(row, 'tc').map(wordText),
    )
    expect(rows).toHaveLength(17)
    expect(rows.slice(1, 16)).toEqual(
      voucher.rows.map((row) => [
        String(row.stt),
        row.date,
        row.content,
        row.amount,
        '',
      ]),
    )
    expect(rows[16][0]).toMatch(/685L$/)
    expect(rows[16][1]).toBe('19.208.350đ')
    expect(wordText(document)).toContain('Công ty A & B')
    expect(wordText(document)).toContain('Chi nhánh Mẫu')
    expect(wordText(document)).toContain('ngày 26 tháng 5 năm 2026')
    expect(wordText(document)).toContain('Từ: 26/4/2026 đến 25/5/2026')
    expect(wordText(document)).toContain('Nguyễn Văn Mẫu')
    expect(wordText(document)).toContain('51K – 748.31')
    expect(wordText(document)).toContain(
      'Mười chín triệu hai trăm lẻ tám nghìn ba trăm năm mươi đồng.',
    )
    expect(wordFilename('voucher', '51K-748.31', period.period_to)).toBe(
      'Bang-ke-chung-tu_51K-748.31_2026-05.docx',
    )
  })

  it('fills the declaration and preserves the manual sections', () => {
    const voucher = buildVoucher(invoices, period)
    const document = readWord(
      renderWord(template('mau-bang-ke-khai.docx'), {
        ...header,
        ...declarationData(parseUsage(fields), voucher.liters),
      }),
    )
    const text = wordText(document)
    for (const value of [
      'Công ty A & B',
      'Chi nhánh Mẫu',
      'ngày 26 tháng 5 năm 2026',
      '26/4/2026 đến ngày 25/5/2026',
      'Nguyễn Văn Mẫu',
      '51K – 748.31',
      'đầu tháng: 96950 km',
      'cuối tháng: 99750 km',
      'trong tháng: 2800 km',
      '24 lít/100km',
      'chuyển sang: 14 lít',
      'Cộng xăng (dầu) trong tháng: 699 lít',
      'nhận hoặc mua trong tháng: 685 lít',
      'Xăng (dầu) tồn: 27 lít',
      'theo quy định: 672 lít',
      'sử dụng thực tế: 672 lít',
      'vượt  định mức: …… lít',
      'giảm so với định mức: …… lít',
      'Lý do (tăng-giảm): …….',
      'Ý KIẾN CỦA NGƯỜI ĐIỀU HÀNH',
    ])
      expect(text).toContain(value)
    expect(wordFilename('declaration', '51K-748.31', period.period_to)).toBe(
      'Bang-ke-khai_51K-748.31_2026-05.docx',
    )
  })

  it('reports template errors in Vietnamese', () => {
    expect(() =>
      renderWord(new ArrayBuffer(0), {
        ...header,
        ...voucherData(buildVoucher(invoices, period)),
      }),
    ).toThrow('Mẫu Word bị lỗi.')
  })
})
