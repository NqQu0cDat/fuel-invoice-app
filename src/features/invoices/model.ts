import { z } from 'zod'

export const itemSchema = z.object({
  name: z.string().trim().min(1, 'Thiếu tên hàng.'),
  unit: z.string().trim().min(1, 'Thiếu đơn vị tính.'),
  quantity: z.number().nonnegative(),
  unit_price: z.number().nonnegative(),
  amount: z.number().nonnegative(),
})
export type InvoiceItem = z.infer<typeof itemSchema>
export type Draft = {
  invoice_date: string
  symbol: string
  number: string
  plate: string
  lookup_code: string
  form_number?: string
  seller_name?: string
  seller_tax_code?: string
  items: InvoiceItem[]
  total_amount: number
  source: 'manual' | 'xml'
}
export type Vehicle = { id: string; plate: string; name: string | null }
export type Invoice = {
  id: string
  invoice_date: string
  symbol: string
  number: string
  vehicle_id: string | null
  lookup_code: string | null
  item_name: string
  quantity_liters: number
  unit_price: number | null
  total_amount: number
  source: Draft['source']
  raw_xml_path: string | null
  seller_name: string | null
  seller_tax_code: string | null
  form_number: string | null
  invoice_items: (InvoiceItem & { position: number })[]
}
export const isLiter = (unit: string) =>
  ['l', 'lít', 'lit', 'liter', 'litre'].includes(unit.trim().toLowerCase())
export const visibleId = (value: string) => (value.startsWith('~') ? '' : value)
export const cleanPlate = (value: string) =>
  value.replace(/\s+/g, '').toUpperCase()
export const vehicleLabel = (vehicle?: Vehicle) =>
  vehicle
    ? [vehicle.plate, vehicle.name].filter(Boolean).join(' · ')
    : 'Chưa gán xe'
export const formatMoney = (value: number) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(
    value,
  )
export const formatNumber = (value: number) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 6 }).format(value)
export const formatDate = (iso: string) => iso.split('-').reverse().join('/')
export function today(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function monthRange(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new Error('Vui lòng chọn tháng hợp lệ.')
  const [year, part] = month.split('-').map(Number)
  return [
    month + '-01',
    part === 12
      ? year + 1 + '-01-01'
      : year + '-' + String(part + 1).padStart(2, '0') + '-01',
  ]
}
export function validateDraft(draft: Draft) {
  if (!z.iso.date().safeParse(draft.invoice_date).success)
    throw new Error('Ngày hóa đơn không hợp lệ.')
  if ([draft.symbol, draft.number].some((v) => v.startsWith('~')))
    throw new Error('Ký hiệu và số hóa đơn không được bắt đầu bằng dấu ~.')
  if (
    !draft.items.length ||
    !draft.items.every((row) => itemSchema.safeParse(row).success)
  )
    throw new Error('Dòng hàng thiếu thông tin hoặc có số không hợp lệ.')
  const liters = draft.items
    .filter((row) => isLiter(row.unit))
    .reduce((sum, row) => sum + row.quantity, 0)
  if (
    liters >= 1e9 ||
    draft.total_amount >= 1e14 ||
    !Number.isSafeInteger(draft.total_amount) ||
    draft.total_amount < 0
  )
    throw new Error(
      'Số lít hoặc tổng tiền vượt giới hạn. Tiền thanh toán phải là số đồng nguyên.',
    )
  if (draft.items.length === 1 && Math.round(draft.items[0].unit_price) >= 1e14)
    throw new Error('Đơn giá vượt giới hạn lưu trữ.')
  return draft
}
export type ManualFields = {
  date: string
  plate: string
  liters: string
  cost: string
  mode: 'price' | 'total'
  symbol: string
  number: string
  lookup: string
}
export function manualAmounts(
  fields: Pick<ManualFields, 'liters' | 'cost' | 'mode'>,
) {
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(fields.liters.trim()))
    throw new Error('Số lít cần là số dương, tối đa 3 chữ số thập phân.')
  if (!/^\d+$/.test(fields.cost.trim()))
    throw new Error('Vui lòng nhập số tiền bằng đồng, không có dấu phân cách.')
  const quantity = Number(fields.liters.replace(',', '.'))
  const cost = Number(fields.cost)
  if (
    !Number.isFinite(quantity) ||
    quantity >= 1e9 ||
    !Number.isSafeInteger(cost) ||
    cost >= 1e14
  )
    throw new Error('Số lít hoặc số tiền vượt giới hạn lưu trữ.')
  if (quantity <= 0 || cost <= 0)
    throw new Error('Số lít và số tiền phải lớn hơn 0.')
  const thousandths = BigInt(Math.round(quantity * 1000))
  const dong = BigInt(cost)
  const unit_price =
    fields.mode === 'price'
      ? cost
      : Number((dong * 1000n + thousandths / 2n) / thousandths)
  const amount =
    fields.mode === 'total' ? cost : Number((thousandths * dong + 500n) / 1000n)
  return { quantity, unit_price, amount }
}
export function manualDraft(fields: ManualFields): Draft {
  if (!fields.plate.trim()) throw new Error('Vui lòng nhập biển số xe.')
  const { quantity, unit_price, amount } = manualAmounts(fields)
  return validateDraft({
    invoice_date: fields.date,
    plate: cleanPlate(fields.plate),
    symbol: fields.symbol.trim(),
    number: fields.number.trim(),
    lookup_code: fields.lookup.trim(),
    source: 'manual',
    total_amount: amount,
    items: [{ name: 'Nhiên liệu', unit: 'Lít', quantity, unit_price, amount }],
  })
}
