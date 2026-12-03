import { useState, type FormEvent } from 'react'
import { Brand, Icon, InstallButton, Notice } from '../components/UI'
import { client, db } from '../lib/supabase'
import { useOnline } from '../lib/hooks'
export const lockedNotice = 'Tài khoản đã bị khóa, liên hệ quản trị viên'

export function Auth({ notice }: { notice?: string }) {
  const [register, setRegister] = useState(false),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState('')
  const [error, setError] = useState(''),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false)
  const online = useOnline()
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const auth = db().auth
      const { error } = register
        ? await auth.signUp({
            email: email.trim(),
            password,
            options: { emailRedirectTo: window.location.origin },
          })
        : await auth.signInWithPassword({ email: email.trim(), password })
      if (error) {
        const known: Record<string, string> = {
          invalid_credentials: 'Email hoặc mật khẩu chưa đúng.',
          email_not_confirmed: 'Hãy xác nhận email trước khi đăng nhập.',
          weak_password: 'Mật khẩu chưa đủ mạnh.',
          user_already_exists: 'Email đã đăng ký. Hãy đăng nhập.',
          user_banned: lockedNotice,
          signup_disabled:
            'Đăng ký công khai đã tắt. Hãy liên hệ quản trị viên để được mời.',
          over_email_send_rate_limit:
            'Vui lòng đợi một lúc trước khi yêu cầu email khác.',
        }
        setError(
          known[error.code ?? ''] ??
            'Chưa thực hiện được. Kiểm tra kết nối và thử lại.',
        )
      } else if (register) {
        setPassword('')
        setStatus(
          'Đã gửi yêu cầu đăng ký. Hãy kiểm tra hộp thư để xác nhận tài khoản.',
        )
      }
    } catch {
      setError('Chưa kết nối được với dịch vụ đăng nhập.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="auth-shell">
      <aside className="auth-art">
        <Brand />
        <div className="paper-scene" aria-hidden="true">
          <div className="paper-back" />
          <div className="paper">
            <div className="paper-brand">
              <Icon name="pump" size={42} />
            </div>
            <div className="paper-rule" />
            <i />
            <i />
            <i />
            <div className="paper-rule" />
            <div className="barcode" />
          </div>
        </div>
        <div className="art-caption">
          <h2>Sổ hóa đơn nhiên liệu</h2>
          <p>Nhập hóa đơn và tổng hợp chi phí theo xe.</p>
        </div>
      </aside>
      <section className="auth-section">
        <div className="auth-form">
          <div className="mobile-brand">
            <Brand />
          </div>
          <h1>{register ? 'Tạo tài khoản' : 'Đăng nhập'}</h1>
          <p className="lead">
            {register
              ? 'Dùng email để tạo sổ hóa đơn của bạn.'
              : 'Mở sổ hóa đơn của bạn trên điện thoại và máy tính.'}
          </p>
          <form onSubmit={submit} className="stack">
            <label>
              Email
              <input
                required
                type="email"
                autoComplete="email"
                placeholder="ban@congty.vn"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Mật khẩu
              <input
                required
                type="password"
                minLength={register ? 6 : 1}
                autoComplete={register ? 'new-password' : 'current-password'}
                placeholder={register ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {!client && (
              <Notice>
                Ứng dụng chưa kết nối Supabase. Điền hai biến trong tệp .env rồi
                khởi động lại ứng dụng.
              </Notice>
            )}
            {!online && (
              <Notice>Đang ngoại tuyến. Kết nối mạng để đăng nhập.</Notice>
            )}
            {(error || notice) && <Notice error>{error || notice}</Notice>}
            {status && <Notice>{status}</Notice>}
            <button disabled={busy || !online || !client} className="primary">
              {busy ? 'Đang xử lý…' : register ? 'Tạo tài khoản' : 'Đăng nhập'}
            </button>
          </form>
          <p className="switch-auth">
            {register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
            <button
              className="inline-button"
              disabled={busy}
              onClick={() => {
                setRegister(!register)
                setError('')
                setStatus('')
                setPassword('')
              }}
            >
              {register ? 'Đăng nhập' : 'Đăng ký'}
            </button>
          </p>
          <InstallButton />
        </div>
      </section>
    </main>
  )
}
