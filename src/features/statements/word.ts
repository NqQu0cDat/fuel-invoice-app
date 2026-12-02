import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import voucherTemplate from '../../../templates/mau-bang-ke-chung-tu.docx?url'
import declarationTemplate from '../../../templates/mau-bang-ke-khai.docx?url'
import { UserError } from '../../lib/supabase'
import {
  statementFilename,
  type StatementExport,
  type StatementMode,
} from './export'

const templates = { voucher: voucherTemplate, declaration: declarationTemplate }

export function renderWord(
  template: ArrayBuffer,
  data: StatementExport['data'],
) {
  try {
    const doc = new Docxtemplater(new PizZip(template), {
      paragraphLoop: true,
      errorLogging: false,
      nullGetter(part) {
        throw new Error(`Missing Word template value for "${part.value}"`)
      },
    })
    doc.render(data)
    return doc
      .getZip()
      .generate({ type: 'arraybuffer', compression: 'DEFLATE' })
  } catch {
    throw new UserError(
      'Mẫu Word bị lỗi. Hãy kiểm tra tệp mẫu và các thẻ trong mẫu.',
    )
  }
}

export function wordFilename(
  kind: StatementMode,
  plate: string,
  periodEnd: string,
) {
  return statementFilename(kind, plate, periodEnd, 'docx')
}

export async function downloadWord(
  { kind, data }: StatementExport,
  plate: string,
  periodEnd: string,
) {
  let template: ArrayBuffer
  try {
    const response = await fetch(templates[kind])
    if (!response.ok) throw new Error('Could not fetch Word template')
    template = await response.arrayBuffer()
  } catch {
    throw new UserError('Không tải được mẫu Word. Hãy thử lại.')
  }
  const bytes = renderWord(template, data)
  const url = URL.createObjectURL(
    new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = wordFilename(kind, plate, periodEnd)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
