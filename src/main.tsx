import { useCallback, useEffect, useState } from 'react'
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
import { Auth, lockedNotice } from './pages/Auth'
import { Admin } from './pages/Admin'
import { Add } from './pages/Add'
import { Invoices } from './pages/Invoices'
import { Settings } from './pages/Settings'
import { Statements } from './pages/Statements'
import { Vehicles } from './pages/Vehicles'
import { PasswordSetup } from './pages/PasswordSetup'
import { getAccountRole } from './features/admin/api'
import { accessStatus, type Role } from './features/admin/model'
import './style.css'
const navigation: { path: string; label: string; icon: IconName }[] = [
  { path: '/hoa-don', label: 'Hóa đơn', icon: 'receipt' },
  { path: '/them', label: 'Thêm hóa đơn', icon: 'add' },
  { path: '/tong-hop', label: 'Tổng hợp', icon: 'chart' },
  { path: '/bang-ke', label: 'Bảng kê', icon: 'statement' },
  { path: '/xe', label: 'Quản lý xe', icon: 'car' },
]
function Workspace({
  session,
  role,
  onRoleChanged,
}: {
  session: Session
  role: Role
  onRoleChanged: () => void
}) {
  const user = session.user.id,
    online = useOnline()
  const vehicleLoader = useCallback(() => getVehicles(user), [user])
  const vehicles = useLoad(vehicleLoader)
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
            {role === 'admin' && (
              <NavLink className="text-button admin-link" to="/admin">
                <Icon name="lock" />
                Quản trị
              </NavLink>
            )}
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
          <Route
            path="/admin"
            element={
              role === 'admin' ? (
                <Admin onChanged={onRoleChanged} />
              ) : (
                <Navigate to="/hoa-don" replace />
              )
            }
          />
          <Route path="*" element={<Navigate to="/hoa-don" replace />} />
        </Routes>
      </main>
    </div>
  )
}

function AccountGate({
  session,
  passwordSetup,
  onPasswordSaved,
  onBlocked,
}: {
  session: Session
  passwordSetup: boolean
  onPasswordSaved: () => void
  onBlocked: (notice: string) => void
}) {
  const user = session.user.id
  const loader = useCallback(() => getAccountRole(user), [user])
  const { data, error, loading, reload } = useLoad(loader)
  const status = data === undefined ? undefined : accessStatus(data)
  const blocked =
    status === 'locked'
      ? lockedNotice
      : status === 'expired'
        ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'
        : ''

  useEffect(() => {
    window.addEventListener('focus', reload)
    window.addEventListener('online', reload)
    return () => {
      window.removeEventListener('focus', reload)
      window.removeEventListener('online', reload)
    }
  }, [reload])

  useEffect(() => {
    if (!blocked) return
    onBlocked(blocked)
    void db()
      .auth.signOut({ scope: 'local' })
      .catch(() => {})
  }, [blocked, onBlocked])

  if (status !== 'admin' && status !== 'user') {
    return (
      <main className="boot">
        <Brand />
        {blocked ? (
          <Notice error>{blocked}</Notice>
        ) : (
          <LoadState loading={loading} error={error} retry={reload} />
        )}
      </main>
    )
  }
  if (passwordSetup) return <PasswordSetup onDone={onPasswordSaved} />
  return <Workspace session={session} role={status} onRoleChanged={reload} />
}

const incomingLink = new URLSearchParams(window.location.hash.slice(1))
const inviteToken =
  incomingLink.get('type') === 'invite'
    ? incomingLink.get('access_token')
    : null

function App() {
  const [session, setSession] = useState<Session | null | undefined>(
    client ? undefined : null,
  )
  const [authNotice, setAuthNotice] = useState('')
  const [recovery, setRecovery] = useState(false)
  const [inviteCompleted, setInviteCompleted] = useState(false)
  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((event, current) => {
      setSession(current)
      setRecovery(
        (previous) => event === 'PASSWORD_RECOVERY' || (!!current && previous),
      )
      if (current && event === 'SIGNED_IN') setAuthNotice('')
    })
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
    <AccountGate
      key={session.user.id}
      session={session}
      onBlocked={setAuthNotice}
      passwordSetup={
        recovery ||
        (!inviteCompleted &&
          !!inviteToken &&
          session.access_token === inviteToken)
      }
      onPasswordSaved={() => {
        setRecovery(false)
        setInviteCompleted(true)
      }}
    />
  ) : (
    <Auth notice={authNotice} />
  )
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
