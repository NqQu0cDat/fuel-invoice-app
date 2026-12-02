import { z } from 'zod'
import { UserError } from '../../lib/supabase'
import type { PeriodInvoice } from '../invoices/api'
import { summarize } from '../invoices/report'
import {
  amountToWords,
  formatDong,
  formatInvoiceDate,
  formatLiters,
  formatPeriodDate,
  formatPlate,
  roundLiters,
} from './format'

export type Profile = {
  full_name: string
  org_name: string
  branch_name: string
}
export type Period = {
  vehicle_id: string
  period_from: string
  period_to: string
}
export type StatementHeader = {
  statement_date: string
  org_name: string
  branch_name: string
}
export type Usage = {
  km_start: number
  km_end: number
  norm: number
  fuel_prev: number
  fuel_left: number
}
export type UsageFields = Record<keyof Usage, string>
export type Statement = Period & StatementHeader & Usage
export type PreviousUsage = Pick<Usage, 'km_end' | 'fuel_left'>

export function validatePeriod(period: Period) {
  if (!period.vehicle_id) throw new UserError('Vui lòng chọn xe.')
  if (
    !z.iso.date().safeParse(period.period_from).success ||
    !z.iso.date().safeParse(period.period_to).success
  )
    throw new UserError('Vui lòng nhập ngày bắt đầu và ngày kết thúc hợp lệ.')
  if (period.period_from > period.period_to)
    throw new UserError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.')
}

export function buildVoucher(invoices: PeriodInvoice[], period: Period) {
  const matching = invoices
    .filter(
      (invoice) =>
        invoice.vehicle_id === period.vehicle_id &&
        invoice.invoice_date >= period.period_from &&
        invoice.invoice_date <= period.period_to,
    )
    .sort(
      (a, b) =>
        a.invoice_date.localeCompare(b.invoice_date) ||
        a.id.localeCompare(b.id),
    )
  const { total } = summarize(matching, [])
  const rows = Array.from({ length: Math.max(15, total.count) }, (_, index) => {
    const invoice = matching[index]
    return {
      stt: index + 1,
      date: invoice ? formatInvoiceDate(invoice.invoice_date) : '',
      content: invoice
        ? (index === 0 ? 'Hoá đơn GTGT ' : '') +
          formatLiters(invoice.quantity_liters) +
          'L'
        : '',
      amount: invoice ? formatDong(invoice.total_amount) : '',
    }
  })
  return { rows, ...total }
}

export function initialUsage(
  saved: Usage | null,
  previous: PreviousUsage | null,
): UsageFields {
  const inputNumber = (value: number | undefined) =>
    value === undefined ? '' : String(value).replace('.', ',')
  return {
    km_start: inputNumber(saved?.km_start ?? previous?.km_end),
    km_end: inputNumber(saved?.km_end),
    norm: inputNumber(saved?.norm),
    fuel_prev: inputNumber(saved?.fuel_prev ?? previous?.fuel_left ?? 0),
    fuel_left: inputNumber(saved?.fuel_left),
  }
}

function parseKilometers(input: string, label: string) {
  const text = input.trim()
  if (!text) throw new UserError(`Vui lòng nhập số km ${label}.`)
  const value = Number(text)
  if (!/^\d+$/.test(text) || value > 2_147_483_647)
    throw new UserError(
      `Số km ${label} phải là số nguyên từ 0 đến 2.147.483.647.`,
    )
  return value
}

function parseLiters(input: string, label: string) {
  const text = input.trim()
  if (!text) throw new UserError(`Vui lòng nhập ${label}.`)
  const value = Number(text.replace(',', '.'))
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(text) || value >= 1e9)
    throw new UserError(
      `Giá trị ${label} phải từ 0 đến 999.999.999,999 và có tối đa 3 chữ số thập phân.`,
    )
  return value
}

export function parseUsageBasis(fields: UsageFields): Omit<Usage, 'fuel_left'> {
  const km_start = parseKilometers(fields.km_start, 'đầu kỳ')
  const km_end = parseKilometers(fields.km_end, 'cuối kỳ')
  if (km_end < km_start)
    throw new UserError('Số km cuối kỳ phải lớn hơn hoặc bằng số km đầu kỳ.')
  return {
    km_start,
    km_end,
    norm: parseLiters(fields.norm, 'định mức'),
    fuel_prev: parseLiters(fields.fuel_prev, 'xăng tồn kỳ trước'),
  }
}

export function parseFuelLeft(value: string) {
  return parseLiters(value, 'xăng tồn cuối kỳ')
}

export function parseUsage(fields: UsageFields): Usage {
  return {
    ...parseUsageBasis(fields),
    fuel_left: parseFuelLeft(fields.fuel_left),
  }
}

export function calculateUsage(
  usage: Omit<Usage, 'fuel_left'>,
  bought: number,
) {
  const km_total = usage.km_end - usage.km_start
  const fuel_bought = roundLiters(bought)
  const fuel_total = roundLiters(usage.fuel_prev + fuel_bought)
  // The norm has at most three decimal places. Round the result in thousandths.
  const normThousandths = BigInt(Math.round(usage.norm * 1000))
  const expected =
    Number((BigInt(km_total) * normThousandths + 50n) / 100n) / 1000
  return {
    km_total,
    fuel_bought,
    fuel_total,
    expected,
    suggested: roundLiters(fuel_total - expected),
  }
}

export function calculateDeclaration(usage: Usage, bought: number) {
  const totals = calculateUsage(usage, bought)
  const consumed = roundLiters(totals.fuel_total - usage.fuel_left)
  return {
    ...totals,
    fuel_norm_used: consumed,
    fuel_actual: consumed,
    differsFromNorm: consumed !== totals.expected,
  }
}

export function headerData(
  period: Period,
  header: StatementHeader,
  driverName: string,
  plate: string,
) {
  if (!z.iso.date().safeParse(header.statement_date).success)
    throw new UserError('Vui lòng nhập ngày lập hợp lệ.')
  if (!header.org_name.trim()) throw new UserError('Vui lòng nhập tên công ty.')
  if (!driverName.trim())
    throw new UserError('Vui lòng nhập tên lái xe trong Cài đặt.')
  const [year, month, day] = header.statement_date.split('-')
  return {
    org_name: header.org_name.trim(),
    branch_name: header.branch_name.trim(),
    day: Number(day),
    month: Number(month),
    year,
    from_date: formatPeriodDate(period.period_from),
    to_date: formatPeriodDate(period.period_to),
    driver_name: driverName.trim(),
    plate_display: formatPlate(plate),
  }
}

export function voucherData(voucher: ReturnType<typeof buildVoucher>) {
  if (!Number.isSafeInteger(voucher.amount))
    throw new UserError('Tổng tiền của kỳ vượt giới hạn xuất Word.')
  return {
    rows: voucher.rows,
    total_liters: formatLiters(voucher.liters),
    total_amount: formatDong(voucher.amount),
    amount_words: amountToWords(voucher.amount),
  }
}

export function declarationData(usage: Usage, bought: number) {
  const totals = calculateDeclaration(usage, bought)
  return {
    km_start: usage.km_start,
    km_end: usage.km_end,
    km_total: totals.km_total,
    norm: formatLiters(usage.norm),
    fuel_prev: formatLiters(usage.fuel_prev),
    fuel_bought: formatLiters(totals.fuel_bought),
    fuel_total: formatLiters(totals.fuel_total),
    fuel_left: formatLiters(usage.fuel_left),
    fuel_norm_used: formatLiters(totals.fuel_norm_used),
    fuel_actual: formatLiters(totals.fuel_actual),
  }
}
