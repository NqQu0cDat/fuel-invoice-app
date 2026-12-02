import type { ReactNode } from 'react'
import { useEffect, useState, useId } from 'react'
import type { Vehicle } from '../features/invoices/model'
import { vehicleLabel } from '../features/invoices/model'

const paths = {
  receipt:
    'M5 3l2 1.5L9 3l3 1.5L15 3l2 1.5L19 3v18l-2-1.5L15 21l-3-1.5L9 21l-2-1.5L5 21z M8.5 8h7 M8.5 12h7 M8.5 16h4',
  add: 'M12 5v14 M5 12h14',
  chart: 'M4 20h16 M6 16v-4 M12 16V5 M18 16V9',
  car: 'M4 11l2-6h12l2 6 M3 11h18v7H3z M5 18v2 M19 18v2 M6 14h2 M16 14h2',
  out: 'M10 4H4v16h6 M9 12h12 M17 8l4 4-4 4',
  settings: 'M4 7h16 M4 12h16 M4 17h16 M8 5v4 M16 10v4 M10 15v4',
  statement: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 16v4h16v-4',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 16v4h16v-4',
  pump: 'M4 21V4h11v17 M2 21h15 M6.5 7h6v5h-6z M15 11h2c3 0 0 7 3 7 1 0 1-1 1-2V8l-4-4',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 018 0v3',
  edit: 'M4 20l4-1 12-12-3-3L5 16z M14 7l3 3',
  trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
}
export type IconName = keyof typeof paths
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Icon name="pump" size={23} />
      </span>
      Hóa đơn xăng
    </div>
  )
}
export function Notice({
  children,
  error = false,
}: {
  children: ReactNode
  error?: boolean
}) {
  return (
    <div
      className={'notice ' + (error ? 'notice-error' : '')}
      role={error ? 'alert' : 'status'}
    >
      {children}
    </div>
  )
}
export function LoadState({
  loading,
  error,
  retry,
}: {
  loading: boolean
  error?: string
  retry: () => void
}) {
  if (error)
    return (
      <Notice error>
        {error}{' '}
        <button className="inline-button" onClick={retry}>
          Thử lại
        </button>
      </Notice>
    )
  return loading ? (
    <p className="muted" role="status">
      Đang tải dữ liệu…
    </p>
  ) : null
}
export function Empty({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name="receipt" size={26} />
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function VehicleSelect({
  vehicles,
  value,
  onChange,
  label,
  empty,
  unassigned = false,
}: {
  vehicles: Vehicle[]
  value: string
  onChange: (value: string) => void
  label: string
  empty: string
  unassigned?: boolean
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {unassigned && <option value="unassigned">Chưa gán xe</option>}
        {vehicles.map((v) => (
          <option key={v.id} value={v.id}>
            {vehicleLabel(v)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function PlateInput({
  vehicles,
  value,
  onChange,
  label = 'Biển số xe',
  required = false,
}: {
  vehicles: Vehicle[]
  value: string
  onChange: (v: string) => void
  label?: string
  required?: boolean
}) {
  const id = useId()
  return (
    <label>
      {label}
      <input
        list={id}
        autoCapitalize="characters"
        value={value}
        placeholder="VD: 30A-000.00"
        onChange={(e) => onChange(e.target.value)}
        required={required}
      />
      <datalist id={id}>
        {vehicles.map((v) => (
          <option value={v.plate} key={v.id}>
            {v.name}
          </option>
        ))}
      </datalist>
    </label>
  )
}
type InstallEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}
let lastPrompt: InstallEvent | null = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  lastPrompt = e as InstallEvent
  window.dispatchEvent(new Event('install-ready'))
})
export function InstallButton() {
  const [prompt, setPrompt] = useState(lastPrompt),
    [help, setHelp] = useState(false)
  const [installed, setInstalled] = useState(
    () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
  )
  useEffect(() => {
    const ready = () => setPrompt(lastPrompt)
    const done = () => {
      lastPrompt = null
      setPrompt(null)
      setInstalled(true)
    }
    window.addEventListener('install-ready', ready)
    window.addEventListener('appinstalled', done)
    return () => {
      window.removeEventListener('install-ready', ready)
      window.removeEventListener('appinstalled', done)
    }
  }, [])
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (installed || (!ios && !prompt)) return null
  return (
    <div>
      <button
        className="secondary"
        onClick={async () => {
          if (prompt) {
            try {
              await prompt.prompt()
              await prompt.userChoice
            } finally {
              lastPrompt = null
              setPrompt(null)
            }
          } else setHelp((v) => !v)
        }}
      >
        <Icon name="download" />
        Thêm vào màn hình chính
      </button>
      {help && (
        <p className="muted">
          Trong Safari, chọn Chia sẻ rồi chọn “Thêm vào MH chính”.
        </p>
      )}
    </div>
  )
}
