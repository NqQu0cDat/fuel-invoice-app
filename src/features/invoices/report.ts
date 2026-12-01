import { type Invoice, type Vehicle, vehicleLabel } from './model'
type Totals = { count: number; liters: number; amount: number }
export type ReportRow = Totals & { id: string; label: string }
export function summarize(
  invoices: Pick<Invoice, 'vehicle_id' | 'quantity_liters' | 'total_amount'>[],
  vehicles: Vehicle[],
) {
  const groups = new Map<string, ReportRow>()
  const labels = new Map(vehicles.map((v) => [v.id, vehicleLabel(v)]))
  const total: Totals = { count: 0, liters: 0, amount: 0 }
  for (const invoice of invoices) {
    const id = invoice.vehicle_id ?? ''
    const row = groups.get(id) ?? {
      id,
      label: labels.get(id) ?? 'Chưa gán xe',
      count: 0,
      liters: 0,
      amount: 0,
    }
    for (const target of [row, total]) {
      target.count++
      target.liters =
        (Math.round(target.liters * 1000) +
          Math.round(invoice.quantity_liters * 1000)) /
        1000
      target.amount += invoice.total_amount
    }
    groups.set(id, row)
  }
  return {
    rows: [...groups.values()].sort((a, b) =>
      a.label.localeCompare(b.label, 'vi'),
    ),
    total,
  }
}
export function reportCsv(report: ReturnType<typeof summarize>) {
  function cell(text: string) {
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const records = [
    ['Xe', 'Số hóa đơn', 'Tổng lít', 'Tổng tiền (đồng)'],
    ...[...report.rows, { label: 'Tổng cộng', ...report.total }].map((row) => [
      row.label,
      String(row.count),
      String(row.liters).replace('.', ','),
      String(row.amount),
    ]),
  ]
  return '\uFEFF' + records.map((row) => row.map(cell).join(';')).join('\r\n')
}
