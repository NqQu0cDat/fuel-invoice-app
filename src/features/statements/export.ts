import {
  declarationData,
  headerData,
  parseUsage,
  voucherData,
  type Period,
  type StatementHeader,
  type UsageFields,
} from './model'

type HeaderData = ReturnType<typeof headerData>
export type StatementExport =
  | { kind: 'voucher'; data: HeaderData & ReturnType<typeof voucherData> }
  | {
      kind: 'declaration'
      data: HeaderData & ReturnType<typeof declarationData>
    }
export type StatementMode = StatementExport['kind']
export type ExportFormat = 'docx' | 'pdf'
export const formatStorageKey = 'fuel-invoice.statement-format'

export function exportFormat(value: string | null): ExportFormat {
  return value === 'pdf' ? 'pdf' : 'docx'
}

export function buildStatementExport(
  mode: StatementMode,
  period: Period,
  header: StatementHeader,
  driver: string,
  plate: string,
  voucher: Parameters<typeof voucherData>[0],
  fields: UsageFields,
): StatementExport {
  const shared = headerData(period, header, driver, plate)
  return mode === 'voucher'
    ? { kind: mode, data: { ...shared, ...voucherData(voucher) } }
    : {
        kind: mode,
        data: {
          ...shared,
          ...declarationData(parseUsage(fields), voucher.liters),
        },
      }
}

export function statementFilename(
  kind: StatementMode,
  plate: string,
  periodEnd: string,
  format: ExportFormat,
) {
  const prefix = kind === 'voucher' ? 'Bang-ke-chung-tu' : 'Bang-ke-khai'
  const safePlate = plate.replace(/[<>:"/\\|?*\p{Cc}]/gu, '-')
  return `${prefix}_${safePlate}_${periodEnd.slice(0, 7)}.${format}`
}
