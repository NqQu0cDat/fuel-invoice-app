import { newId } from '../../lib/uuid'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Notice, PlateInput } from '../../components/UI'
import { useOnline } from '../../lib/hooks'
import { message } from '../../lib/supabase'
import {
  formatMoney,
  manualAmounts,
  manualDraft,
  today,
  visibleId,
  type Invoice,
  type ManualFields,
  type Vehicle,
} from './model'
import { save } from './api'
export function ManualForm({
  user,
  vehicles,
  onSaved,
  invoice,
  onCancel,
}: {
  user: string
  vehicles: Vehicle[]
  onSaved: () => void
  invoice?: Invoice
  onCancel?: () => void
}) {
  const blank = (): ManualFields => ({
    date: invoice?.invoice_date ?? today(),
    plate: vehicles.find((v) => v.id === invoice?.vehicle_id)?.plate ?? '',
    liters: invoice ? String(invoice.quantity_liters) : '',
    cost: invoice ? String(invoice.total_amount) : '',
    mode: 'total',
    symbol: visibleId(invoice?.symbol ?? ''),
    number: visibleId(invoice?.number ?? ''),
    lookup: invoice?.lookup_code ?? '',
  })
  const [fields, setFields] = useState(blank),
    [id, setId] = useState(() => invoice?.id ?? newId())
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [saved, setSaved] = useState('')
  const online = useOnline()
  function field<K extends keyof ManualFields>(key: K, value: ManualFields[K]) {
    setFields((old) => ({ ...old, [key]: value }))
    setError('')
    setSaved('')
  }
  let computed: number | undefined
  try {
    const amounts = manualAmounts(fields)
    computed = fields.mode === 'price' ? amounts.amount : amounts.unit_price
    if (
      invoice &&
      fields.mode === 'total' &&
      amounts.quantity === invoice.quantity_liters &&
      amounts.amount === invoice.total_amount
    ) {
      computed = invoice.unit_price ?? computed
    }
  } catch {
    /* Incomplete amounts have no preview. */
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSaved('')
    let draft
    try {
      draft = manualDraft(fields)
      if (
        invoice &&
        fields.mode === 'total' &&
        draft.items[0].quantity === invoice.quantity_liters &&
        draft.total_amount === invoice.total_amount &&
        invoice.unit_price !== null
      ) {
        draft.items[0].unit_price = invoice.unit_price
      }
    } catch (err) {
      setError((err as Error).message)
      return
    }
    setBusy(true)
    try {
      if ((await save(user, id, draft, Boolean(invoice))) === 'duplicate') {
        setError('Đã có hóa đơn cùng ký hiệu và số.')
        return
      }
      setSaved(fields.date.slice(0, 7))
      onSaved()
      if (!invoice) {
        setFields(blank())
        setId(newId())
      }
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset className="stack" disabled={busy}>
        <div className="form-grid">
          <label>
            Ngày hóa đơn
            <input
              type="date"
              required
              value={fields.date}
              onChange={(e) => field('date', e.target.value)}
            />
          </label>
          <PlateInput
            required
            vehicles={vehicles}
            value={fields.plate}
            onChange={(v) => field('plate', v)}
          />
          <label>
            Số lít
            <input
              inputMode="decimal"
              placeholder="VD: 42,5"
              required
              value={fields.liters}
              onChange={(e) => field('liters', e.target.value)}
            />
          </label>
          <label>
            Tính tiền theo
            <select
              value={fields.mode}
              onChange={(e) => {
                setFields((f) => ({
                  ...f,
                  mode: e.target.value as ManualFields['mode'],
                  cost: '',
                }))
                setSaved('')
              }}
            >
              <option value="total">Tổng tiền thanh toán</option>
              <option value="price">Đơn giá mỗi lít</option>
            </select>
          </label>
          <label>
            {fields.mode === 'price'
              ? 'Đơn giá (đồng/lít)'
              : 'Tổng tiền (đồng)'}
            <input
              required
              inputMode="numeric"
              placeholder="Nhập số đồng"
              value={fields.cost}
              onChange={(e) => field('cost', e.target.value)}
            />
          </label>
          <div className="calculated">
            <span>
              {fields.mode === 'price' ? 'Tổng tiền' : 'Đơn giá mỗi lít'} tự
              tính
            </span>
            <strong>
              {computed !== undefined ? formatMoney(computed) : '—'}
            </strong>
          </div>
          <label>
            Ký hiệu <small>(tùy chọn)</small>
            <input
              value={fields.symbol}
              onChange={(e) => field('symbol', e.target.value)}
              placeholder="VD: K26ABC"
            />
          </label>
          <label>
            Số hóa đơn <small>(tùy chọn)</small>
            <input
              inputMode="numeric"
              value={fields.number}
              onChange={(e) => field('number', e.target.value)}
            />
          </label>
          <label>
            Mã tra cứu <small>(tùy chọn)</small>
            <input
              value={fields.lookup}
              onChange={(e) => field('lookup', e.target.value)}
            />
          </label>
        </div>
        {error && <Notice error>{error}</Notice>}
        {saved && (
          <Notice>
            Đã lưu hóa đơn.{' '}
            <Link to={'/hoa-don?thang=' + saved}>Xem danh sách tháng này</Link>
          </Notice>
        )}
        <div className="actions">
          <button className="primary" disabled={!online}>
            {busy ? 'Đang lưu…' : 'Lưu hóa đơn'}
          </button>
          {onCancel && (
            <button className="secondary" type="button" onClick={onCancel}>
              Hủy
            </button>
          )}
        </div>
      </fieldset>
    </form>
  )
}
