import { useState } from 'react'
import type { Vehicle } from '../features/invoices/model'
import { ManualForm } from '../features/invoices/ManualForm'
import { XmlImport } from '../features/invoices/XmlImport'
export function Add({
  vehicles,
  user,
  onSaved,
}: {
  vehicles: Vehicle[]
  user: string
  onSaved: () => void
}) {
  const [manual, setManual] = useState(false)
  return (
    <>
      <header className="page-head">
        <h1>Thêm hóa đơn</h1>
      </header>
      <section className="panel stack">
        <div className="segmented">
          <button aria-pressed={!manual} onClick={() => setManual(false)}>
            Nhập từ XML
          </button>
          <button aria-pressed={manual} onClick={() => setManual(true)}>
            Nhập tay
          </button>
        </div>
        <div hidden={manual}>
          <XmlImport vehicles={vehicles} user={user} onSaved={onSaved} />
        </div>
        <div hidden={!manual}>
          <ManualForm user={user} vehicles={vehicles} onSaved={onSaved} />
        </div>
      </section>
    </>
  )
}
