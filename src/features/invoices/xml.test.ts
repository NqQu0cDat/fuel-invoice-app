import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseInvoice } from './xml'
import { isLiter } from './model'

const xml = readFileSync('tests/fixtures/invoice-demo.xml', 'utf8')
describe('TT78 XML', () => {
  it('reads the synthetic TT78 fixture', () => {
    const draft = parseInvoice(xml)
    expect(draft).toMatchObject({
      plate: 'DEMO-01',
      invoice_date: '2026-10-15',
      symbol: 'K26DEMO',
      number: '100001',
      form_number: '1',
      total_amount: 500000,
      lookup_code: expect.stringMatching(/^DEMO-LOOKUP/),
      items: [
        {
          name: 'Nhiên liệu mẫu',
          unit: 'Lít',
          quantity: 20,
          unit_price: 25000,
          amount: 500000,
        },
      ],
    })
    expect(draft.seller_name).toBeTruthy()
    expect(draft.seller_tax_code).toBeTruthy()
  })
  it('reads prefixed and default namespaces', () => {
    const prefixed = xml
      .replace('<DLHDon ', '<inv:DLHDon xmlns:inv="urn:invoice" ')
      .replace('</DLHDon>', '</inv:DLHDon>')
      .replaceAll('<TTruong>', '<inv:TTruong>')
      .replaceAll('</TTruong>', '</inv:TTruong>')
    expect(parseInvoice(prefixed)).toEqual(parseInvoice(xml))
    expect(
      parseInvoice(xml.replace('<HDon>', '<HDon xmlns="urn:invoice">')),
    ).toEqual(parseInvoice(xml))
  })
  it('keeps all lines and uses the invoice payment total', () => {
    const next =
      '<HHDVu><THHDVu>Khăn lau</THHDVu><DVTinh>Cái</DVTinh><SLuong>2</SLuong><DGia>10000</DGia><ThTien>20000</ThTien></HHDVu>'
    const draft = parseInvoice(
      xml
        .replace('</DSHHDVu>', next + '</DSHHDVu>')
        .replace('<TgTTTBSo>500000', '<TgTTTBSo>520000'),
    )
    expect(draft.items).toHaveLength(2)
    expect(draft.total_amount).toBe(520000)
    expect(
      draft.items.filter((i) => isLiter(i.unit)).map((i) => i.quantity),
    ).toEqual([20])
  })
  it('keeps leading zeroes and allows missing optional fields', () => {
    const draft = parseInvoice(
      xml
        .replace('SoPhuongTien', 'Unknown')
        .replace('>Fkey<', '>Other<')
        .replace('<SHDon>100001', '<SHDon>00100001'),
    )
    expect(draft.plate).toBe('')
    expect(draft.lookup_code).toBe('')
    expect(draft.number).toBe('00100001')
  })
  it.each([
    ['<broken>', 'sai cú pháp'],
    [xml.replace('<SLuong>20</SLuong>', ''), 'SLuong'],
    [xml.replace('<NLap>2026-10-15', '<NLap>2026-02-30'), 'Ngày hóa đơn'],
    [xml.replace('<DGia>25000', '<DGia>abc'), 'DGia'],
    [xml.replace(/<HHDVu>[\s\S]*?<\/HHDVu>/, ''), 'HHDVu'],
  ])('rejects invalid input %#', (input, reason) => {
    expect(() => parseInvoice(input)).toThrow(reason)
  })
})
