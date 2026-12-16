import { useState, type FormEvent } from 'react'
import { Brand, Notice } from '../components/UI'
import { useOnline } from '../lib/hooks'
import { db, message, UserError } from '../lib/supabase'

export function PasswordSetup({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const online = useOnline()

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (password !== confirmation)
        throw new UserError('Hai mật khẩu chưa khớp.')
      // Cờ password_set được lưu phía server để form không biến mất khi tải lại trang hoặc token được refresh.
      const { error } = await db().auth.updateUser({
        password,
        data: { password_set: true },
      })
      if (error?.code === 'weak_password')
        throw new UserError('Mật khẩu chưa đủ mạnh.')
      if (error?.code === 'same_password')
        throw new UserError('Hãy chọn mật khẩu khác mật khẩu cũ.')
      if (error) throw error
      onDone()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="boot">
      <Brand />
      <form className="panel stack" onSubmit={(event) => void save(event)}>
        <h1>Đặt mật khẩu</h1>
        <fieldset className="stack" disabled={busy}>
          <label>
            Mật khẩu mới
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label>
            Nhập lại mật khẩu
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
        </fieldset>
        {error && <Notice error>{error}</Notice>}
        <button className="primary" disabled={busy || !online}>
          {busy ? 'Đang lưu…' : 'Lưu mật khẩu'}
        </button>
      </form>
    </main>
  )
}
