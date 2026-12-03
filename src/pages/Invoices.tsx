import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Empty, Icon, LoadState, Notice, VehicleSelect } from '../components/UI'
import { useLoad, useOnline } from '../lib/hooks'
import { message } from '../lib/supabase'
import {
  changeVehicle,
  cleanStorage,
  getInvoices,
  removeInvoice,
} from '../features/invoices/api'
import {
  formatDate,
  formatMoney,
  formatNumber,
  today,
  vehicleLabel,
  visibleId,
  type Invoice,
  type Vehicle,
} from '../features/invoices/model'
import { reportCsv, summarize } from '../features/invoices/report'
import { ManualForm } from '../features/invoices/ManualForm'
import { Items } from '../features/invoices/XmlImport'

function InvoiceCard({
  user,
  invoice,
  vehicles,
  onUpdate,
}: {
  user: string
  invoice: Invoice
  vehicles: Vehicle[]
  onUpdate: () => void
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view'),
    [vehicle, setVehicle] = useState(invoice.vehicle_id ?? '')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    online = useOnline()
  function close() {
    setMode('view')
    setError('')
  }
  async function commit(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
      close()
      onUpdate()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  const identity = [visibleId(invoice.symbol), visibleId(invoice.number)]
    .filter(Boolean)
    .join(' / ')
  return (
    <article className="invoice-card">
      <div className="invoice-heading">
        <div>
          <span className="pill">
            {invoice.source === 'xml' ? 'XML' : 'Nhập tay'}
          </span>
          <h3>{identity || 'Hóa đơn nhập tay'}</h3>
        </div>
        <strong className="amount">{formatMoney(invoice.total_amount)}</strong>
      </div>
      <div className="meta">
        {formatDate(invoice.invoice_date)} ·{' '}
        {vehicleLabel(vehicles.find((v) => v.id === invoice.vehicle_id))} ·{' '}
        {formatNumber(invoice.quantity_liters)} lít
      </div>
      <details>
        <summary>Chi tiết hóa đơn</summary>
        {invoice.seller_name && (
          <p>
            {invoice.seller_name}{' '}
            {invoice.seller_tax_code && '· MST ' + invoice.seller_tax_code}
          </p>
        )}
        <p className="meta">
          Mẫu số {invoice.form_number || '—'} · Mã tra cứu{' '}
          {invoice.lookup_code || '—'}
        </p>
        <Items items={invoice.invoice_items} />
      </details>
      {mode === 'view' && (
        <div className="actions">
          <button
            className="text-button"
            disabled={!online}
            onClick={() => {
              setMode('edit')
              setVehicle(invoice.vehicle_id ?? '')
            }}
          >
            <Icon name="edit" size={16} />
            {invoice.source === 'xml' ? 'Đổi xe' : 'Sửa hóa đơn'}
          </button>
          <button
            className="text-button danger-text"
            disabled={!online}
            onClick={() => setMode('delete')}
          >
            <Icon name="trash" size={16} />
            Xóa
          </button>
        </div>
      )}
      {mode === 'edit' &&
        (invoice.source === 'manual' ? (
          <ManualForm
            user={user}
            invoice={invoice}
            vehicles={vehicles}
            onCancel={close}
            onSaved={() => {
              close()
              onUpdate()
            }}
          />
        ) : (
          <div className="stack edit-block">
            <VehicleSelect
              vehicles={vehicles}
              label="Xe của hóa đơn"
              value={vehicle}
              onChange={setVehicle}
              empty="Chưa gán xe"
            />
            <div className="actions">
              <button
                className="primary"
                disabled={busy || !online}
                onClick={() =>
                  void commit(() => changeVehicle(invoice.id, vehicle))
                }
              >
                Lưu thay đổi
              </button>
              <button className="secondary" disabled={busy} onClick={close}>
                Hủy
              </button>
            </div>
          </div>
        ))}
      {mode === 'delete' && (
        <div className="confirm">
          <strong>Xóa hóa đơn {identity}?</strong>
          <p>
            Hóa đơn và các dòng hàng sẽ bị xóa
            {invoice.source === 'xml' ? ' cùng tệp XML gốc' : ''}.
          </p>
          <div className="actions">
            <button
              className="danger"
              disabled={busy || !online}
              onClick={() => void commit(() => removeInvoice(invoice.id))}
            >
              Xác nhận xóa
            </button>
            <button className="secondary" disabled={busy} onClick={close}>
              Hủy
            </button>
          </div>
        </div>
      )}
      {error && <Notice error>{error}</Notice>}
    </article>
  )
}
function exportCsv(month: string, report: ReturnType<typeof summarize>) {
  const url = URL.createObjectURL(
    new Blob([reportCsv(report)], { type: 'text/csv;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'tong-hop-xang-' + month + '.csv'
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function Invoices({
  vehicles,
  summary,
  user,
  onSaved,
  managed = false,
}: {
  vehicles?: Vehicle[]
  summary?: boolean
  user: string
  onSaved: () => void
  managed?: boolean
}) {
  const [params, setParams] = useSearchParams()
  const rawMonth = params.get('thang') ?? '',
    month = /^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth)
      ? rawMonth
      : today().slice(0, 7)
  const selected = params.get('xe') ?? ''
  const vehicle =
    selected === 'unassigned' || vehicles?.some((item) => item.id === selected)
      ? selected
      : ''
  const loader = useCallback(
    () => getInvoices(user, month, vehicle),
    [user, month, vehicle],
  )
  const { data, error, loading, reload } = useLoad(loader)
  const report = summarize(data ?? [], vehicles ?? [])
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  function updated() {
    reload()
    onSaved()
    void cleanStorage(user).catch(() => {})
  }
  return (
    <>
      <header className="page-head">
        {managed ? (
          <h2>Danh sách hóa đơn</h2>
        ) : (
          <h1>{summary ? 'Tổng hợp' : 'Danh sách hóa đơn'}</h1>
        )}
        {summary ? (
          <button
            className="secondary"
            onClick={() => exportCsv(month, report)}
            disabled={!vehicles || !data?.length || loading}
          >
            <Icon name="download" />
            Xuất CSV
          </button>
        ) : (
          !managed && (
            <Link className="primary" to="/them">
              <Icon name="add" />
              Thêm hóa đơn
            </Link>
          )
        )}
      </header>
      <section className="filter-panel">
        <label>
          Tháng hóa đơn
          <input
            type="month"
            value={month}
            onChange={(e) => filter('thang', e.target.value)}
          />
        </label>
        <VehicleSelect
          label="Xe"
          value={vehicle}
          onChange={(v) => filter('xe', v)}
          vehicles={vehicles ?? []}
          empty="Tất cả xe"
          unassigned
        />
      </section>
      <LoadState loading={loading} error={error} retry={reload} />
      {vehicles &&
        data &&
        (summary ? (
          <section className="panel">
            <h2>Chi phí theo xe</h2>
            {data.length === 0 && (
              <Empty title="Tháng này chưa có hóa đơn phù hợp" />
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Xe</th>
                    <th scope="col">Số HĐ</th>
                    <th scope="col">Tổng lít</th>
                    <th scope="col">Tổng tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.id}>
                      <th scope="row">{r.label}</th>
                      <td>{r.count}</td>
                      <td>{formatNumber(r.liters)}</td>
                      <td>{formatMoney(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Tổng cộng</th>
                    <td>{report.total.count}</td>
                    <td>{formatNumber(report.total.liters)}</td>
                    <td>{formatMoney(report.total.amount)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        ) : data.length ? (
          <section className="stack">
            <h2 className="results-heading">{data.length} hóa đơn</h2>
            {data.map((i) => (
              <InvoiceCard
                key={i.id}
                user={user}
                invoice={i}
                vehicles={vehicles}
                onUpdate={updated}
              />
            ))}
          </section>
        ) : (
          <section className="panel">
            <Empty title="Chưa có hóa đơn phù hợp">
              {managed ? (
                <p>Chọn tháng hoặc xe khác.</p>
              ) : (
                <>
                  <p>Chọn tháng hoặc xe khác, hoặc thêm hóa đơn đầu tiên.</p>
                  <Link to="/them" className="secondary">
                    <Icon name="add" />
                    Thêm hóa đơn
                  </Link>
                </>
              )}
            </Empty>
          </section>
        ))}
    </>
  )
}
