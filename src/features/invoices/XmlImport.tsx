import { newId } from '../../lib/uuid'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, Notice, PlateInput } from '../../components/UI'
import { message } from '../../lib/supabase'
import { useOnline } from '../../lib/hooks'
import { cleanStorage, importXml } from './api'
import {
  formatDate,
  formatMoney,
  formatNumber,
  isLiter,
  type Draft,
  type Vehicle,
} from './model'
import { parseInvoice } from './xml'

type Entry = {
  id: string
  file: File
  draft?: Draft
  error?: string
  state: 'ready' | 'invalid' | 'saved' | 'duplicate' | 'failed'
}
export function Items({ items }: { items: Draft['items'] }) {
  return (
    <ul className="items">
      {items.map((item, i) => (
        <li key={i}>
          <strong>{item.name}</strong>
          <span>
            {formatNumber(item.quantity)} {item.unit} ×{' '}
            {formatNumber(item.unit_price)} ₫
          </span>
          <b>{formatNumber(item.amount)} ₫</b>
        </li>
      ))}
    </ul>
  )
}
export function XmlImport({
  vehicles,
  user,
  onSaved,
}: {
  vehicles: Vehicle[]
  user: string
  onSaved: () => void
}) {
  const [entries, setEntries] = useState<Entry[]>([]),
    [busy, setBusy] = useState(false),
    [reading, setReading] = useState(false),
    [finished, setFinished] = useState(false)
  const picker = useRef<HTMLInputElement>(null),
    online = useOnline()
  async function read(files: FileList | null) {
    if (!files?.length) return
    setReading(true)
    setFinished(false)
    const list: Entry[] = []
    for (const file of Array.from(files)) {
      const id = newId()
      try {
        const xml = await file.text()
        try {
          list.push({ id, file, state: 'ready', draft: parseInvoice(xml) })
        } catch (err) {
          list.push({
            id,
            file,
            state: 'invalid',
            error: (err as Error).message,
          })
        }
      } catch {
        list.push({
          id,
          file,
          state: 'invalid',
          error: 'Không đọc được tệp. Vui lòng chọn lại.',
        })
      }
    }
    setEntries(list)
    setReading(false)
    if (picker.current) picker.current.value = ''
  }
  const eligible = entries.filter(
    (e) => e.state === 'ready' || e.state === 'failed',
  )
  async function confirm() {
    if (busy || !online) return
    setBusy(true)
    setFinished(false)
    for (const entry of eligible) {
      if (!entry.draft) continue
      let state: Entry['state'], error: string | undefined
      try {
        state = await importXml(user, entry.id, entry.file, entry.draft)
      } catch (err) {
        state = 'failed'
        error = message(err)
      }
      setEntries((current) =>
        current.map((e) => (e.id === entry.id ? { ...e, state, error } : e)),
      )
    }
    setBusy(false)
    setFinished(true)
    onSaved()
    void cleanStorage(user).catch(() => {})
  }
  const saved = entries.filter((e) => e.state === 'saved')
  return (
    <div className="stack">
      <input
        ref={picker}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label="Tệp hóa đơn XML"
        accept=".xml,text/xml,application/xml"
        multiple
        onChange={(e) => void read(e.target.files)}
      />
      <button
        className="upload-area"
        disabled={busy || reading}
        onClick={() => picker.current?.click()}
      >
        <span className="upload-icon">
          <Icon name="upload" size={26} />
        </span>
        <strong>
          {reading
            ? 'Đang đọc tệp…'
            : entries.length
              ? 'Chọn lại tệp XML'
              : 'Chọn tệp XML'}
        </strong>
        <span>Có thể chọn nhiều hóa đơn Petrolimex cùng lúc</span>
      </button>
      {entries.length > 0 && (
        <h2>
          Xem trước <span className="count">{entries.length}</span>
        </h2>
      )}
      {entries.map((e) => (
        <article key={e.id} className="preview-card">
          <h3>{e.file.name}</h3>
          {e.draft && (
            <>
              <div className="meta">
                {formatDate(e.draft.invoice_date)} · {e.draft.symbol} /{' '}
                {e.draft.number}
              </div>
              <p>
                {e.draft.seller_name || 'Chưa có tên người bán'}
                {e.draft.seller_tax_code && ' · MST ' + e.draft.seller_tax_code}
              </p>
              <div className="meta">
                Mẫu số {e.draft.form_number || '—'} · Mã tra cứu{' '}
                {e.draft.lookup_code || '—'}
              </div>
              <fieldset
                disabled={
                  busy || e.state === 'saved' || e.state === 'duplicate'
                }
              >
                <PlateInput
                  vehicles={vehicles}
                  value={e.draft.plate}
                  label="Biển số xe (để trống nếu chưa gán)"
                  onChange={(plate) =>
                    setEntries((list) =>
                      list.map((row) =>
                        row.id === e.id && row.draft
                          ? { ...row, draft: { ...row.draft, plate } }
                          : row,
                      ),
                    )
                  }
                />
              </fieldset>
              <Items items={e.draft.items} />
              {e.draft.items.some((i) => !isLiter(i.unit)) && (
                <Notice>
                  Chỉ dòng tính bằng lít được cộng vào tổng lít. Tổng tiền gồm
                  tất cả mặt hàng.
                </Notice>
              )}
              <div className="total-line">
                <span>Tổng thanh toán</span>
                <strong>{formatMoney(e.draft.total_amount)}</strong>
              </div>
            </>
          )}
          {e.error && <Notice error>{e.error}</Notice>}
          {e.state === 'saved' && <Notice>Đã lưu hóa đơn.</Notice>}
          {e.state === 'duplicate' && <Notice>Đã bỏ qua hóa đơn trùng.</Notice>}
        </article>
      ))}
      {finished && (
        <Notice>
          Đã lưu {saved.length} · Bỏ qua{' '}
          {entries.filter((e) => e.state === 'duplicate').length} hóa đơn trùng
          · Lỗi{' '}
          {
            entries.filter((e) => e.state === 'invalid' || e.state === 'failed')
              .length
          }
          .{' '}
          {saved.length > 0 && (
            <Link
              to={'/hoa-don?thang=' + saved[0].draft?.invoice_date.slice(0, 7)}
            >
              Xem danh sách tháng đã nhập
            </Link>
          )}
        </Notice>
      )}
      {eligible.length > 0 && (
        <button
          className="primary self-start"
          disabled={busy || reading || !online}
          onClick={confirm}
        >
          {busy ? 'Đang lưu…' : 'Xác nhận lưu (' + eligible.length + ')'}
        </button>
      )}
    </div>
  )
}
