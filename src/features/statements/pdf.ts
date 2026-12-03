import pdfMake from 'pdfmake/build/pdfmake'
import regular from '../../assets/fonts/Tinos-Regular.ttf?url'
import bold from '../../assets/fonts/Tinos-Bold.ttf?url'
import italics from '../../assets/fonts/Tinos-Italic.ttf?url'
import bolditalics from '../../assets/fonts/Tinos-BoldItalic.ttf?url'
import { UserError } from '../../lib/supabase'
import { statementFilename, type StatementExport } from './export'
import { statementPdf } from './pdfLayout'

pdfMake.addFonts({
  Tinos: {
    normal: new URL(regular, window.location.href).href,
    bold: new URL(bold, window.location.href).href,
    italics: new URL(italics, window.location.href).href,
    bolditalics: new URL(bolditalics, window.location.href).href,
  },
})

export async function downloadPdf(
  document: StatementExport,
  plate: string,
  periodEnd: string,
) {
  try {
    await pdfMake
      .createPdf(statementPdf(document))
      .download(statementFilename(document.kind, plate, periodEnd, 'pdf'))
  } catch {
    throw new UserError('Chưa tạo được PDF. Hãy tải lại trang và thử lại.')
  }
}
