import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, Notice } from '../../components/UI'
import { useOnline } from '../../lib/hooks'
import { message, UserError } from '../../lib/supabase'
import { formatNumber, today, type Vehicle } from '../invoices/model'
import { type loadPeriod, removeStatement, saveStatement } from './api'
import {
  buildStatementExport,
  exportFormat,
  formatStorageKey,
  type ExportFormat,
  type StatementMode,
} from './export'
import { formatDong, formatLiters, formatPeriodDate } from './format'
import {
  calculateDeclaration,
  calculateUsage,
  headerData,
  initialUsage,
  parseFuelLeft,
  parseUsage,
  parseUsageBasis,
  type Period,
  type Profile,
  type StatementHeader,
  type UsageFields,
} from './model'

type PeriodData = Awaited<ReturnType<typeof loadPeriod>>
type Voucher = PeriodData['voucher']
const usageInputs: {
  key: keyof UsageFields
  label: string
  decimal?: boolean
}[] = [
  { key: 'km_start', label: 'Số km đầu kỳ' },
  { key: 'km_end', label: 'Số km cuối kỳ' },
  { key: 'norm', label: 'Định mức (lít/100 km)', decimal: true },
  { key: 'fuel_prev', label: 'Xăng tồn kỳ trước (lít)', decimal: true },
  { key: 'fuel_left', label: 'Xăng tồn cuối kỳ (lít)', decimal: true },
]

function VoucherPreview({ voucher }: { voucher: Voucher }) {
  return (
    <section className="panel">
      <h2>Xem trước bảng kê chứng từ</h2>
      <div className="table-wrap statement-table">
        <table>
          <thead>
            <tr>
              <th scope="col">STT</th>
              <th scope="col">Ngày</th>
              <th scope="col">Nội dung</th>
              <th scope="col">Số tiền (đ)</th>
            </tr>
          </thead>
          <tbody>
            {voucher.rows.slice(0, voucher.count).map((row) => (
              <tr key={row.stt}>
                <th scope="row">{row.stt}</th>
                <td>{row.date}</td>
                <td>{row.content}</td>
                <td>{row.amount}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>
                Tổng cộng
              </th>
              <td>{formatLiters(voucher.liters)} lít</td>
              <td>{formatDong(voucher.amount)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

function DeclarationPreview({
  fields,
  bought,
  onSuggestion,
  busy,
}: {
  fields: UsageFields
  bought: number
  onSuggestion: (value: string) => void
  busy: boolean
}) {
  let totals: ReturnType<typeof calculateUsage> | undefined
  let declaration: ReturnType<typeof calculateDeclaration> | undefined
  let validation = ''
  try {
    const basis = parseUsageBasis(fields)
    totals = calculateUsage(basis, bought)
    declaration = calculateDeclaration(
      { ...basis, fuel_left: parseFuelLeft(fields.fuel_left) },
      bought,
    )
  } catch (err) {
    validation = message(err)
  }
  const figures = [
    ['Xăng mua trong kỳ', formatLiters(bought) + ' lít'],
    ...(totals
      ? [
          ['Quãng đường', formatNumber(totals.km_total) + ' km'],
          ['Cộng xăng trong kỳ', formatLiters(totals.fuel_total) + ' lít'],
        ]
      : []),
    ...(declaration
      ? [
          [
            'Tiêu hao theo quy định trên bảng kê',
            formatLiters(declaration.fuel_norm_used) + ' lít',
          ],
          ['Sử dụng thực tế', formatLiters(declaration.fuel_actual) + ' lít'],
        ]
      : []),
  ]
  return (
    <section className="panel stack">
      <h2>Xem trước bảng kê khai</h2>
      <dl className="statement-figures">
        {figures.map(([label, value]) => (
          <div className="calculated" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {totals && (
        <div className="actions">
          <p>
            Tồn đề xuất để khớp định mức:{' '}
            <strong>{formatLiters(totals.suggested)} lít</strong>
          </p>
          <button
            type="button"
            className="secondary"
            disabled={busy || totals.suggested < 0 || totals.suggested >= 1e9}
            onClick={() =>
              onSuggestion(String(totals.suggested).replace('.', ','))
            }
          >
            Điền tồn đề xuất
          </button>
        </div>
      )}
      {validation && <p className="muted">{validation}</p>}
      {declaration?.differsFromNorm && (
        <Notice>
          Xăng sử dụng thực tế là {formatLiters(declaration.fuel_actual)} lít,
          định mức theo quãng đường là {formatLiters(declaration.expected)} lít.
        </Notice>
      )}
    </section>
  )
}

export function StatementEditor({
  data,
  period,
  vehicle,
  profile,
  user,
  mode,
  setMode,
  onSaved,
  managed,
  onRemoved,
}: {
  data: PeriodData
  period: Period
  vehicle: Vehicle
  profile: Profile
  user: string
  mode: StatementMode
  setMode: (mode: StatementMode) => void
  onSaved: () => void
  managed: boolean
  onRemoved: () => void
}) {
  const { saved, previous, voucher } = data
  const [header, setHeader] = useState<StatementHeader>(() => ({
    statement_date: saved?.statement_date ?? today(),
    org_name: saved?.org_name ?? profile.org_name,
    branch_name: saved?.branch_name ?? profile.branch_name,
  }))
  const [fields, setFields] = useState(() => initialUsage(saved, previous))
  const [format, setFormat] = useState<ExportFormat>(() => {
    try {
      return exportFormat(localStorage.getItem(formatStorageKey))
    } catch {
      return 'docx'
    }
  })
  const [busy, setBusy] = useState<'save' | 'download' | 'delete'>()
  const [stored, setStored] = useState(!!saved)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const online = useOnline()
  const driverName = profile.full_name

  function clearFeedback() {
    setNotice('')
    setError('')
  }

  function changeHeader(key: keyof StatementHeader, value: string) {
    setHeader({ ...header, [key]: value })
    clearFeedback()
  }

  function changeUsage(key: keyof UsageFields, value: string) {
    setFields({ ...fields, [key]: value })
    clearFeedback()
  }

  function changeFormat(value: ExportFormat) {
    setFormat(value)
    try {
      localStorage.setItem(formatStorageKey, value)
    } catch {
      // The selected format remains usable if browser storage is unavailable.
    }
  }

  async function commit(action: 'save' | 'download' | 'delete') {
    setBusy(action)
    clearFeedback()
    try {
      if (action === 'delete') {
        await removeStatement(user, period)
        onRemoved()
        return
      }
      if (!voucher.count && (action === 'download' || !stored))
        throw new UserError('Không có hóa đơn nào cho xe trong kỳ này.')
      if (action === 'save') {
        const shared = headerData(period, header, driverName, vehicle.plate)
        await saveStatement(user, {
          ...period,
          ...parseUsage(fields),
          statement_date: header.statement_date,
          org_name: shared.org_name,
          branch_name: shared.branch_name,
        })
        setNotice('Đã lưu bảng kê khai.')
        setStored(true)
        onSaved()
        return
      }
      const document = buildStatementExport(
        mode,
        period,
        header,
        driverName,
        vehicle.plate,
        voucher,
        fields,
      )
      if (format === 'pdf') {
        const { downloadPdf } = await import('./pdf')
        await downloadPdf(document, vehicle.plate, period.period_to)
      } else {
        const { downloadWord } = await import('./word')
        await downloadWord(document, vehicle.plate, period.period_to)
      }
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <>
      <div className="segmented" role="group" aria-label="Loại bảng kê">
        {(
          [
            ['voucher', 'Bảng kê chứng từ'],
            ['declaration', 'Bảng kê khai'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            disabled={!!busy}
            onClick={() => {
              setMode(value)
              clearFeedback()
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <section className="panel stack">
        <div>
          <h2>Thông tin bảng kê</h2>
          <p className="meta">
            {vehicle.plate} · {formatPeriodDate(period.period_from)} –{' '}
            {formatPeriodDate(period.period_to)}
          </p>
        </div>
        <fieldset className="form-grid" disabled={!!busy}>
          <label>
            Ngày lập
            <input
              type="date"
              value={header.statement_date}
              onChange={(event) =>
                changeHeader('statement_date', event.target.value)
              }
            />
          </label>
          <label>
            Tên công ty
            <input
              value={header.org_name}
              onChange={(event) => changeHeader('org_name', event.target.value)}
            />
          </label>
          <label>
            Tên chi nhánh (tùy chọn)
            <input
              value={header.branch_name}
              onChange={(event) =>
                changeHeader('branch_name', event.target.value)
              }
            />
          </label>
          <label>
            Tên lái xe
            <input value={driverName} readOnly />
          </label>
        </fieldset>
        {!driverName.trim() && (
          <Notice>
            {managed ? (
              'Nhập tên lái xe trong mục Hồ sơ của người dùng.'
            ) : (
              <>
                Nhập tên lái xe trong <Link to="/cai-dat">Cài đặt</Link>.
              </>
            )}
          </Notice>
        )}
      </section>
      {mode === 'declaration' && (
        <section className="panel stack">
          <h2>Công tơ mét và nhiên liệu</h2>
          <fieldset className="form-grid" disabled={!!busy}>
            {usageInputs.map(({ key, label, decimal }) => (
              <label key={key}>
                {label}
                <input
                  inputMode={decimal ? 'decimal' : 'numeric'}
                  value={fields[key]}
                  onChange={(event) => changeUsage(key, event.target.value)}
                />
              </label>
            ))}
          </fieldset>
        </section>
      )}
      {voucher.count === 0 && (
        <Notice error>Không có hóa đơn nào cho xe trong kỳ này.</Notice>
      )}
      {mode === 'voucher' && voucher.count > 0 && (
        <VoucherPreview voucher={voucher} />
      )}
      {mode === 'declaration' && (
        <DeclarationPreview
          fields={fields}
          bought={voucher.liters}
          busy={!!busy}
          onSuggestion={(value) => changeUsage('fuel_left', value)}
        />
      )}
      {error && <Notice error>{error}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      <div className="actions statement-download">
        <label>
          Định dạng tải xuống
          <select
            disabled={!!busy}
            value={format}
            onChange={(event) => changeFormat(exportFormat(event.target.value))}
          >
            <option value="docx">Word (.docx)</option>
            <option value="pdf">PDF</option>
          </select>
        </label>
        {mode === 'declaration' && (
          <button
            className="secondary"
            disabled={!!busy || !online || (!voucher.count && !stored)}
            onClick={() => void commit('save')}
          >
            {busy === 'save' ? 'Đang lưu…' : 'Lưu bảng kê khai'}
          </button>
        )}
        {managed && mode === 'declaration' && stored && !confirmDelete && (
          <button
            className="text-button danger-text"
            disabled={!!busy || !online}
            onClick={() => setConfirmDelete(true)}
          >
            Xóa bảng kê khai
          </button>
        )}
        <button
          className="primary"
          disabled={!!busy || !voucher.count}
          onClick={() => void commit('download')}
        >
          <Icon name="download" />
          {busy === 'download' ? 'Đang tạo tệp…' : 'Tải xuống'}
        </button>
      </div>
      {confirmDelete && mode === 'declaration' && (
        <div className="confirm">
          <strong>Xóa bảng kê khai của xe {vehicle.plate} trong kỳ này?</strong>
          <div className="actions">
            <button
              className="danger"
              disabled={!!busy || !online}
              onClick={() => void commit('delete')}
            >
              Xác nhận xóa
            </button>
            <button
              className="secondary"
              disabled={!!busy}
              onClick={() => setConfirmDelete(false)}
            >
              Hủy
            </button>
          </div>
        </div>
      )}
    </>
  )
}
