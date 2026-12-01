import { cleanPlate, validateDraft, type Draft } from './model'

function children(node: Element | undefined, tag: string) {
  return Array.from(node?.children ?? []).filter((el) => el.localName === tag)
}
function child(node: Element | undefined, tag: string) {
  return children(node, tag)[0]
}
function value(node: Element | undefined, tag: string) {
  return child(node, tag)?.textContent?.trim() ?? ''
}
function required(node: Element | undefined, tag: string, label: string) {
  const result = value(node, tag)
  if (!result) throw new Error('Thiếu ' + label + ' (' + tag + ').')
  return result
}
function numeric(node: Element | undefined, tag: string, label: string) {
  const text = required(node, tag, label)
  if (!/^\d+(\.\d+)?$/.test(text) || !Number.isFinite(Number(text)))
    throw new Error(label + ' (' + tag + ') không hợp lệ.')
  return Number(text)
}
function extra(node: Element | undefined, key: string) {
  const info = children(child(node, 'TTKhac'), 'TTin').find(
    (entry) => value(entry, 'TTruong') === key,
  )
  return value(info, 'DLieu')
}
export function parseInvoice(xml: string): Draft {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.getElementsByTagNameNS('*', 'parsererror').length)
    throw new Error('XML sai cú pháp. Hãy kiểm tra lại tệp.')
  const roots = Array.from(
    document.getElementsByTagNameNS('*', 'DLHDon'),
  ).filter(
    (el) =>
      el.parentElement?.localName === 'HDon' || el === document.documentElement,
  )
  if (roots.length !== 1)
    throw new Error('Mỗi tệp cần chứa dữ liệu của một hóa đơn TT78.')
  const root = roots[0],
    info = child(root, 'TTChung'),
    body = child(root, 'NDHDon'),
    seller = child(body, 'NBan')
  const items = children(child(body, 'DSHHDVu'), 'HHDVu').map((row, index) => {
    const label = 'dòng ' + (index + 1)
    return {
      name: required(row, 'THHDVu', 'tên hàng ' + label),
      unit: required(row, 'DVTinh', 'đơn vị ' + label),
      quantity: numeric(row, 'SLuong', 'Số lượng ' + label),
      unit_price: numeric(row, 'DGia', 'Đơn giá ' + label),
      amount: numeric(row, 'ThTien', 'Thành tiền ' + label),
    }
  })
  if (!items.length) throw new Error('Thiếu dòng hàng (HHDVu).')
  return validateDraft({
    source: 'xml',
    invoice_date: required(info, 'NLap', 'ngày lập'),
    symbol: required(info, 'KHHDon', 'ký hiệu'),
    number: required(info, 'SHDon', 'số hóa đơn'),
    form_number: value(info, 'KHMSHDon'),
    lookup_code:
      extra(root, 'Fkey') ||
      value(
        Array.from(root.getElementsByTagNameNS('*', 'TTin')).find(
          (entry) => value(entry, 'TTruong') === 'Fkey',
        ),
        'DLieu',
      ),
    plate: cleanPlate(extra(seller, 'SoPhuongTien')),
    seller_name: value(seller, 'Ten'),
    seller_tax_code: value(seller, 'MST'),
    total_amount: numeric(
      child(body, 'TToan'),
      'TgTTTBSo',
      'Tổng tiền thanh toán',
    ),
    items,
  })
}
