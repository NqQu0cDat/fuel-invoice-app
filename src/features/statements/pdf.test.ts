// @vitest-environment node
import { resolve } from 'node:path'
import pdfMake from 'pdfmake'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import {
  buildStatementExport,
  exportFormat,
  statementFilename,
  type StatementMode,
} from './export'
import { buildVoucher } from './model'
import { statementPdf } from './pdfLayout'
import { fields, invoices, period } from './statementFixtures'

const font = (style: string) =>
  resolve('src/assets/fonts', 'Tinos-' + style + '.ttf')
pdfMake.addFonts({
  Tinos: {
    normal: font('Regular'),
    bold: font('Bold'),
    italics: font('Italic'),
    bolditalics: font('BoldItalic'),
  },
})
pdfMake.setLocalAccessPolicy((path) =>
  path.startsWith(resolve('src/assets/fonts') + '/'),
)
pdfMake.setUrlAccessPolicy(() => false)

async function renderText(kind: StatementMode) {
  const document = buildStatementExport(
    kind,
    period,
    {
      org_name: 'Công ty Nhiên liệu Mẫu',
      branch_name: 'Chi nhánh Miền Nam',
      statement_date: '2026-05-26',
    },
    'Nguyễn Quốc An',
    '51K-748.31',
    buildVoucher(invoices, period),
    fields,
  )
  const bytes = await pdfMake.createPdf(statementPdf(document)).getBuffer()
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  const loading = getDocument({
    data: Uint8Array.from(bytes),
    useSystemFonts: false,
  })
  try {
    const reader = await loading.promise
    expect(reader.numPages).toBe(1)
    const page = await reader.getPage(1)
    const { width, height } = page.getViewport({ scale: 1 })
    expect(width).toBeCloseTo(595.28, 1)
    expect(height).toBeCloseTo(841.89, 1)
    const content = await page.getTextContent()
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .normalize()
    expect(text).toContain('Nguyễn Quốc An')
    expect(text).toContain('Độc lập – Tự do- Hạnh phúc')
    expect(text).not.toContain('�')
    return text
  } finally {
    await loading.destroy()
  }
}

describe('PDF exports with Vietnamese Tinos fonts', () => {
  it('renders statement rows, totals in numbers and words, and signatures', async () => {
    const text = await renderText('voucher')
    expect(text).toContain('Hoá đơn GTGT 60L')
    expect(text).toMatch(/\b12 13 14 15\b/)
    expect(text).toContain('685L')
    expect(text).toContain('19.208.350đ')
    expect(text).toContain(
      'Mười chín triệu hai trăm lẻ tám nghìn ba trăm năm mươi đồng.',
    )
    expect(text).toContain('LÁI XE')
    expect(text).toContain('NGƯỜI ĐIỀU HÀNH')
    expect(text).toContain('LÃNH ĐẠO PHỤ TRÁCH')
  })

  it('renders the declaration, original numbered placeholders and signatures', async () => {
    const text = await renderText('declaration')
    for (const value of [
      '2800 km',
      '685 lít',
      '699 lít',
      '672 lít',
      'vượt định mức: …… lít 11.',
      'giảm so với định mức: …… lít 12.',
      'Lý do (tăng-giảm): ……. 13.',
      'Số lượng xăng được chấp nhận quyết toán: lít 14.',
      'Ý KIẾN CỦA NGƯỜI ĐIỀU HÀNH',
      '…'.repeat(37),
      'NGƯỜI LẬP BẢNG KÊ KHAI',
      'KẾ TOÁN TÀI CHÍNH',
      'LÃNH ĐẠO PHỤ TRÁCH',
    ])
      expect(text).toContain(value)
  })

  it('uses the same file naming rules and restores the saved format', () => {
    expect(
      statementFilename('voucher', '51K-748.31', period.period_to, 'pdf'),
    ).toBe('Bang-ke-chung-tu_51K-748.31_2026-05.pdf')
    expect(
      statementFilename('declaration', 'DEMO/01', period.period_to, 'docx'),
    ).toBe('Bang-ke-khai_DEMO-01_2026-05.docx')
    expect(exportFormat('pdf')).toBe('pdf')
    expect(exportFormat(null)).toBe('docx')
    expect(exportFormat('unexpected')).toBe('docx')
  })
})
