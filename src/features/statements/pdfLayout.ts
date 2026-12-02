import type {
  Content,
  TableCell,
  TDocumentDefinitions,
} from 'pdfmake/interfaces'
import type { StatementExport } from './export'

const nationalHeader: Content[] = [
  { text: 'CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM', bold: true, fontSize: 12 },
  { text: 'Độc lập – Tự do- Hạnh phúc', bold: true, decoration: 'underline' },
]

function signatures(names: string[], driver: string): Content {
  return {
    unbreakable: true,
    margin: [0, 20, 0, 0],
    columns: names.map((text, index) => ({
      width: '*',
      alignment: 'center',
      stack: [
        { text, fontSize: 12, bold: true },
        { text: index === 0 ? driver : '', margin: [0, 42, 0, 0], bold: true },
      ],
    })),
  }
}

function reportDate(data: StatementExport['data']): Content {
  return {
    text: `TP. Hồ Chí Minh, ngày ${data.day} tháng ${data.month} năm ${data.year}`,
    alignment: 'right',
    italics: true,
    fontSize: 12,
    margin: [0, 10, 0, 5],
  }
}

function voucherLayout(
  data: Extract<StatementExport, { kind: 'voucher' }>['data'],
): Content {
  const headings = [
    'Số TT',
    'Ngày ghi trên giấy chứng từ',
    'Nội dung thanh toán',
    'Số tiền (đ)',
    'Ghi chú',
  ]
  const body: TableCell[][] = [
    headings.map((text) => ({ text, alignment: 'center', bold: true })),
    ...data.rows.map((row): TableCell[] => [
      { text: row.stt, alignment: 'center' },
      { text: row.date, alignment: 'center' },
      { text: row.content, alignment: 'right' },
      { text: row.amount, alignment: 'right' },
      '',
    ]),
    [
      {
        columns: [
          { text: 'Tổng Cộng', alignment: 'center' },
          { text: `${data.total_liters}L`, alignment: 'center' },
        ],
        colSpan: 3,
        bold: true,
      },
      '',
      '',
      { text: `${data.total_amount}đ`, alignment: 'center', bold: true },
      '',
    ],
  ]
  return [
    {
      columns: [
        {
          width: '35%',
          stack: [data.org_name, data.branch_name],
          alignment: 'center',
          bold: true,
        },
        { width: '65%', stack: nationalHeader, alignment: 'center' },
      ],
    },
    reportDate(data),
    { text: 'BẢNG KÊ CHỨNG TỪ', alignment: 'center', bold: true, fontSize: 14 },
    {
      text: `Từ: ${data.from_date} đến ${data.to_date}`,
      alignment: 'center',
      margin: [0, 4, 0, 9],
    },
    {
      columns: [
        { text: `Tên lái xe: ${data.driver_name}` },
        { text: `Biển kiểm soát: ${data.plate_display}` },
      ],
    },
    { text: 'Thanh toán tiền: Nhiên liệu', margin: [0, 3, 0, 7] },
    {
      fontSize: 12,
      table: {
        headerRows: 1,
        keepWithHeaderRows: 1,
        dontBreakRows: true,
        widths: ['6%', '23%', '41%', '15%', '15%'],
        heights: 16,
        body,
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
      },
    },
    {
      text: `Số tiền bằng chữ: ${data.amount_words}`,
      margin: [0, 8, 0, 0],
      italics: true,
    },
    signatures(
      ['LÁI XE', 'NGƯỜI ĐIỀU HÀNH', 'LÃNH ĐẠO PHỤ TRÁCH'],
      data.driver_name,
    ),
  ]
}

function declarationLayout(
  data: Extract<StatementExport, { kind: 'declaration' }>['data'],
): Content {
  return [
    { text: data.org_name, bold: true, fontSize: 12, margin: [0, 12, 0, 0] },
    { text: data.branch_name, fontSize: 12, margin: [18, 0, 0, 12] },
    { stack: nationalHeader, alignment: 'center' },
    reportDate(data),
    { text: 'BẢNG KÊ KHAI', alignment: 'center', bold: true, fontSize: 16 },
    {
      text: `Sử dụng xăng, dầu từ ngày ${data.from_date} đến ngày ${data.to_date}`,
      alignment: 'center',
      margin: [0, 3, 0, 8],
    },
    `Tên lái xe: ${data.driver_name}`,
    `Loại phương tiện sử dụng: Xe biển kiểm soát: ${data.plate_display}`,
    {
      margin: [10, 4, 0, 8],
      ol: [
        `Đồng hồ km đầu tháng: ${data.km_start} km`,
        `Đồng hồ km cuối tháng: ${data.km_end} km`,
        `Số km vận hành trong tháng: ${data.km_total} km Trong đó nội thành :……. km, ngoại thành…..km`,
        `Định mức tiêu hao xăng (dầu) theo quy định: Trong đó nội thành:${data.norm} lít/100km; ngoại thành:… lít/km.`,
        `Xăng (dầu) tháng trước chuyển sang: ${data.fuel_prev} lít`,
        `Xăng(dầu) nhận hoặc mua trong tháng: ${data.fuel_bought} lít`,
        `Cộng xăng (dầu) trong tháng: ${data.fuel_total} lít`,
        `Xăng (dầu) tồn: ${data.fuel_left} lít`,
        `Số lượng xăng (dầu) tiêu hao theo quy định: ${data.fuel_norm_used} lít`,
        `Số lượng xăng (dầu) sử dụng thực tế: ${data.fuel_actual} lít`,
        'Sử dụng xăng (dầu) vượt  định mức: …… lít',
        'Sử dụng xăng (dầu) giảm so với định mức: …… lít',
        'Lý do (tăng-giảm): …….',
      ],
    },
    {
      text: 'Tôi xin cam đoan giấy tờ đề xuất thanh toán lịch trình xe trong tháng là đúng sự thật và hoàn toàn chịu trách nhiệm về nội dung đó.',
      alignment: 'justify',
      margin: [18, 0, 0, 8],
    },
    {
      text: 'Ý KIẾN CỦA NGƯỜI ĐIỀU HÀNH',
      alignment: 'center',
      bold: true,
      fontSize: 16,
    },
    { text: Array(4).fill('…'.repeat(37)).join('\n'), margin: [18, 4, 0, 6] },
    {
      start: 14,
      ol: ['Số lượng xăng được chấp nhận quyết toán:        lít'],
      margin: [10, 0, 0, 0],
    },
    signatures(
      ['NGƯỜI LẬP BẢNG KÊ KHAI', 'KẾ TOÁN TÀI CHÍNH', 'LÃNH ĐẠO PHỤ TRÁCH'],
      data.driver_name,
    ),
  ]
}

export function statementPdf(document: StatementExport): TDocumentDefinitions {
  return {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [28.35, 28.35, 28.35, 28.35],
    defaultStyle: {
      font: 'Tinos',
      fontSize: document.kind === 'voucher' ? 13 : 14,
    },
    info: {
      title: document.kind === 'voucher' ? 'Bảng kê chứng từ' : 'Bảng kê khai',
    },
    content:
      document.kind === 'voucher'
        ? voucherLayout(document.data)
        : declarationLayout(document.data),
  }
}
