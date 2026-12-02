import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
} from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import {
  Brand,
  Icon,
  type IconName,
  InstallButton,
  LoadState,
  Notice,
} from './components/UI'
import { client, db, message } from './lib/supabase'
import { useLoad, useOnline } from './lib/hooks'
import { cleanStorage, getVehicles } from './features/invoices/api'
import { Auth } from './pages/Auth'
import { Add } from './pages/Add'
import { Invoices } from './pages/Invoices'
import { Settings } from './pages/Settings'
import { Statements } from './pages/Statements'
import { Vehicles } from './pages/Vehicles'
import './style.css'
const navigation: { path: string; label: string; icon: IconName }[] = [
  { path: '/hoa-don', label: 'Hóa đơn', icon: 'receipt' },
  { path: '/them', label: 'Thêm hóa đơn', icon: 'add' },
  { path: '/tong-hop', label: 'Tổng hợp', icon: 'chart' },
  { path: '/bang-ke', label: 'Bảng kê', icon: 'statement' },
  { path: '/xe', label: 'Quản lý xe', icon: 'car' },
]
function Workspace({ session }: { session: Session }) {
  const user = session.user.id,
    online = useOnline(),
    vehicles = useLoad(getVehicles)
  const [signError, setSignError] = useState(''),
    [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (online) void cleanStorage(user).catch(() => {})
  }, [user, online])
  async function logout() {
    setLeaving(true)
    try {
      const { error } = await db().auth.signOut({ scope: 'local' })
      if (error) throw error
    } catch (err) {
      setSignError(message(err))
    } finally {
      setLeaving(false)
    }
  }
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Điều hướng chính">
          {navigation.map((n) => (
            <NavLink key={n.path} to={n.path}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <InstallButton />
          <small>Tài khoản</small>
          <span>{session.user.email}</span>
          <div className="account-actions">
            <Link className="text-button" to="/cai-dat">
              <Icon name="settings" />
              Cài đặt
            </Link>
            <button className="text-button" disabled={leaving} onClick={logout}>
              <Icon name="out" />
              Đăng xuất
            </button>
          </div>
        </div>
      </aside>
      <main className="content">
        {!online && (
          <Notice>
            Đang ngoại tuyến. Kết nối mạng để tải hoặc lưu hóa đơn.
          </Notice>
        )}
        {signError && <Notice error>{signError}</Notice>}
        <LoadState
          loading={vehicles.loading}
          error={vehicles.error}
          retry={vehicles.reload}
        />
        <Routes>
          <Route
            path="/them"
            element={
              <Add
                vehicles={vehicles.data ?? []}
                user={user}
                onSaved={vehicles.reload}
              />
            }
          />
          <Route
            path="/hoa-don"
            element={
              <Invoices
                vehicles={vehicles.data}
                user={user}
                onSaved={vehicles.reload}
              />
            }
          />
          <Route
            path="/tong-hop"
            element={
              <Invoices
                key="summary"
                summary
                vehicles={vehicles.data}
                user={user}
                onSaved={vehicles.reload}
              />
            }
          />
          <Route
            path="/xe"
            element={
              <Vehicles vehicles={vehicles.data} onSaved={vehicles.reload} />
            }
          />
          <Route
            path="/bang-ke"
            element={<Statements user={user} vehicles={vehicles.data} />}
          />
          <Route path="/cai-dat" element={<Settings user={user} />} />
          <Route path="*" element={<Navigate to="/hoa-don" replace />} />
        </Routes>
      </main>
    </div>
  )
}
function App() {
  const [session, setSession] = useState<Session | null | undefined>(
    client ? undefined : null,
  )
  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((_event, current) =>
      setSession(current),
    )
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined)
    return (
      <main className="boot">
        <Brand />
        <p role="status">Đang mở sổ hóa đơn…</p>
      </main>
    )
  return session ? (
    <Workspace key={session.user.id} session={session} />
  ) : (
    <Auth />
  )
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
