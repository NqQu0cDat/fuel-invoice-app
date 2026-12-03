import { initialUsage, type Period } from './model'

export const period: Period = {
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
export const invoices = dates.map((invoice_date, index) => ({
  id: String(index + 1),
  vehicle_id: period.vehicle_id,
  invoice_date,
  quantity_liters: liters[index],
  total_amount: amounts[index],
}))
export const previous = { km_end: 96950, fuel_left: 14 }
export const fields = {
  ...initialUsage(null, previous),
  km_end: '99750',
  norm: '24',
  fuel_left: '27',
}
