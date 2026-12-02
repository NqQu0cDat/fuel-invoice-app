import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  countForVehicle,
  mergeVehicles,
  renameVehicle,
  removeVehicle,
} from '../features/invoices/api'
import { type Vehicle, vehicleLabel } from '../features/invoices/model'
import { Empty, Icon, Notice, VehicleSelect } from '../components/UI'
import { message } from '../lib/supabase'
import { useOnline } from '../lib/hooks'
export function Vehicles({
  vehicles,
  onSaved,
  managed = false,
}: {
  vehicles?: Vehicle[]
  onSaved: () => void
  managed?: boolean
}) {
  const [editing, setEditing] = useState(''),
    [name, setName] = useState(''),
    [from, setFrom] = useState(''),
    [into, setInto] = useState('')
  const [removing, setRemoving] = useState('')
  const [filterVehicle, setFilterVehicle] = useState('')
  const [count, setCount] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const online = useOnline()
  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  if (!vehicles)
    return (
      <header className="page-head">
        {managed ? <h2>Quản lý xe</h2> : <h1>Quản lý xe</h1>}
      </header>
    )
  const visibleVehicles = vehicles.filter(
    (vehicle) => !filterVehicle || vehicle.id === filterVehicle,
  )
  return (
    <>
      <header className="page-head">
        {managed ? <h2>Quản lý xe</h2> : <h1>Quản lý xe</h1>}
      </header>
      {notice && <Notice>{notice}</Notice>}
      {error && <Notice error>{error}</Notice>}
      <section className="panel">
        <h2>
          Danh sách xe <span className="count">{visibleVehicles.length}</span>
        </h2>
        {managed && vehicles.length > 0 && (
          <div className="edit-block">
            <VehicleSelect
              vehicles={vehicles}
              value={filterVehicle}
              onChange={setFilterVehicle}
              label="Lọc theo xe"
              empty="Tất cả xe"
            />
          </div>
        )}
        {vehicles.length === 0 && (
          <Empty title="Chưa có xe">
            {!managed && (
              <>
                <p>Biển số sẽ được thêm khi bạn lưu hóa đơn đầu tiên.</p>
                <Link to="/them" className="secondary">
                  Thêm hóa đơn
                </Link>
              </>
            )}
          </Empty>
        )}
        <ul className="vehicle-list">
          {visibleVehicles.map((v) => (
            <li key={v.id}>
              <div className="vehicle-line">
                <span className="empty-icon">
                  <Icon name="car" />
                </span>
                <div>
                  <strong>{v.plate}</strong>
                  <div className="meta">{v.name || 'Chưa đặt tên'}</div>
                </div>
                <button
                  className="text-button"
                  disabled={busy || !online}
                  onClick={() => {
                    setRemoving('')
                    setEditing(v.id)
                    setName(v.name ?? '')
                    setNotice('')
                  }}
                >
                  Đổi tên
                </button>
                {managed && (
                  <button
                    className="text-button danger-text"
                    disabled={busy || !online}
                    onClick={() => {
                      setEditing('')
                      setRemoving(v.id)
                    }}
                  >
                    Xóa
                  </button>
                )}
              </div>
              {removing === v.id && (
                <div className="confirm">
                  <strong>Xóa xe {v.plate}?</strong>
                  <div className="actions">
                    <button
                      className="danger"
                      disabled={busy || !online}
                      onClick={() =>
                        void run(async () => {
                          await removeVehicle(v.id)
                          if (filterVehicle === v.id) setFilterVehicle('')
                          setRemoving('')
                          setNotice('Đã xóa xe.')
                          onSaved()
                        })
                      }
                    >
                      Xác nhận xóa
                    </button>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => setRemoving('')}
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}
              {editing === v.id && (
                <form
                  className="stack edit-block"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void run(async () => {
                      await renameVehicle(v.id, name)
                      setEditing('')
                      setNotice('Đã lưu tên xe.')
                      onSaved()
                    })
                  }}
                >
                  <label>
                    Tên hiển thị
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="VD: Xe giao hàng"
                    />
                  </label>
                  <div className="actions">
                    <button className="primary" disabled={busy || !online}>
                      Lưu tên
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => setEditing('')}
                    >
                      Hủy
                    </button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
      {vehicles.length > 1 && (
        <section className="panel stack">
          <h2>Gộp biển số trùng</h2>
          <p className="muted">
            Chuyển toàn bộ hóa đơn sang xe giữ lại, sau đó xóa biển số nguồn.
          </p>
          <fieldset disabled={busy} className="form-grid">
            <VehicleSelect
              label="Xe cần gộp"
              vehicles={vehicles}
              empty="Chọn biển số nguồn"
              value={from}
              onChange={(v) => {
                setFrom(v)
                setCount(null)
                if (v === into) setInto('')
              }}
            />
            <VehicleSelect
              label="Xe giữ lại"
              vehicles={vehicles.filter((v) => v.id !== from)}
              empty="Chọn biển số giữ lại"
              value={into}
              onChange={(v) => {
                setInto(v)
                setCount(null)
              }}
            />
          </fieldset>
          {count === null ? (
            <button
              className="secondary self-start"
              disabled={!from || !into || busy || !online}
              onClick={() =>
                void run(async () => setCount(await countForVehicle(from)))
              }
            >
              Xem trước khi gộp
            </button>
          ) : (
            <div className="confirm">
              <p>
                Chuyển <strong>{count} hóa đơn</strong> sang{' '}
                {vehicleLabel(vehicles.find((v) => v.id === into))} và xóa biển
                số {vehicles.find((v) => v.id === from)?.plate}?
              </p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={busy || !online}
                  onClick={() =>
                    void run(async () => {
                      await mergeVehicles(from, into)
                      setFrom('')
                      setInto('')
                      setFilterVehicle('')
                      setCount(null)
                      setNotice('Đã gộp xe và chuyển hóa đơn.')
                      onSaved()
                    })
                  }
                >
                  Xác nhận gộp xe
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setCount(null)}
                >
                  Hủy
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  )
}
