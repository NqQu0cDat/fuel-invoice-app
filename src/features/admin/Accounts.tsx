import { useState, type FormEvent } from 'react'
import { Empty, Notice } from '../../components/UI'
import { useOnline } from '../../lib/hooks'
import { message } from '../../lib/supabase'
import { invokeAdmin } from './api'
import {
  accountStatus,
  deleteLabels,
  findUsers,
  formatTime,
  roleLabel,
  userLabel,
  type AdminUser,
  type DeleteMode,
  type Role,
} from './model'

type Action = 'role' | 'active' | 'reset' | 'delete'
type Selection = { action: Action; user: AdminUser }

function actionLabel(action: Action, user: AdminUser) {
  switch (action) {
    case 'role':
      return user.role === 'admin' ? 'Hạ quyền' : 'Nâng quyền'
    case 'active':
      return user.is_active ? 'Khóa' : 'Mở khóa'
    case 'reset':
      return 'Đặt lại mật khẩu'
    case 'delete':
      return user.deletion_mode && !user.deleted ? 'Tiếp tục xóa' : 'Xóa'
  }
}

function Invite({
  onSaved,
  onCancel,
}: {
  onSaved: () => void
  onCancel: () => void
}) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('user')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const online = useOnline()

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await invokeAdmin('admin-invite-user', {
        full_name: fullName.trim(),
        email: email.trim(),
        role,
      })
      onSaved()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel stack" onSubmit={(event) => void submit(event)}>
      <h2>Mời người dùng</h2>
      <fieldset className="form-grid" disabled={busy}>
        <label>
          Họ và tên
          <input
            required
            maxLength={200}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </label>
        <label>
          Email
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Vai trò
          <select
            value={role}
            onChange={(e) =>
              setRole(e.target.value === 'admin' ? 'admin' : 'user')
            }
          >
            <option value="user">Người dùng</option>
            <option value="admin">Quản trị viên</option>
          </select>
        </label>
      </fieldset>
      {error && <Notice error>{error}</Notice>}
      <div className="actions">
        <button className="primary" disabled={busy || !online}>
          {busy ? 'Đang gửi…' : 'Gửi lời mời'}
        </button>
        <button
          className="secondary"
          type="button"
          disabled={busy}
          onClick={onCancel}
        >
          Hủy
        </button>
      </div>
    </form>
  )
}

function ConfirmAction({
  selection,
  onDone,
  onCancel,
  onChanged,
}: {
  selection: Selection
  onDone: (notice: string) => void
  onCancel: () => void
  onChanged: () => void
}) {
  const { user, action } = selection
  const isDeletion = action === 'delete'
  const pendingMode = user.deleted ? 'purge' : user.deletion_mode
  const [mode, setMode] = useState<DeleteMode>(pendingMode ?? 'keep')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const online = useOnline()
  const title = actionLabel(action, user)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (isDeletion && confirmation.trim() !== 'XÓA') {
      setError('Nhập XÓA để xác nhận.')
      return
    }
    const user_id = user.user_id
    setBusy(true)
    setError('')
    try {
      if (action === 'role')
        await invokeAdmin('admin-set-role', {
          user_id,
          role: user.role === 'admin' ? 'user' : 'admin',
        })
      else if (action === 'active')
        await invokeAdmin('admin-set-active', {
          user_id,
          is_active: !user.is_active,
        })
      else if (action === 'reset')
        await invokeAdmin('admin-reset-password', { user_id })
      else
        await invokeAdmin('admin-delete-user', {
          user_id,
          mode,
          confirmation: 'XÓA',
        })
      onDone(
        action === 'reset'
          ? 'Đã gửi email đặt lại mật khẩu.'
          : 'Đã cập nhật tài khoản.',
      )
    } catch (err) {
      setError(message(err))
      if (isDeletion) onChanged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="confirm stack" onSubmit={(event) => void submit(event)}>
      <strong>
        {title} tài khoản {userLabel(user)}?
      </strong>
      {action === 'active' && user.is_active && (
        <p>Thao tác này kết thúc các phiên đăng nhập hiện tại của tài khoản.</p>
      )}
      {isDeletion && (
        <fieldset className="stack" disabled={busy}>
          <label>
            Dữ liệu của tài khoản
            <select
              value={mode}
              disabled={!!pendingMode}
              onChange={(event) =>
                setMode(event.target.value === 'purge' ? 'purge' : 'keep')
              }
            >
              <option value="keep">{deleteLabels.keep}</option>
              <option value="purge">{deleteLabels.purge}</option>
            </select>
          </label>
          <p>
            {mode === 'keep'
              ? 'Tài khoản mất quyền đăng nhập. Quản trị viên vẫn xem được dữ liệu trong mục Dữ liệu.'
              : 'Hóa đơn, xe, bảng kê, hồ sơ và XML gốc của tài khoản sẽ bị xóa vĩnh viễn.'}
          </p>
          <label>
            Nhập XÓA để xác nhận
            <input
              value={confirmation}
              autoComplete="off"
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
        </fieldset>
      )}
      {error && <Notice error>{error}</Notice>}
      <div className="actions">
        <button
          className={action === 'reset' ? 'primary' : 'danger'}
          disabled={
            busy || !online || (isDeletion && confirmation.trim() !== 'XÓA')
          }
        >
          {busy ? 'Đang xử lý…' : 'Xác nhận'}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={onCancel}
        >
          Hủy
        </button>
      </div>
    </form>
  )
}

export function Accounts({
  users,
  onChanged,
}: {
  users: AdminUser[]
  onChanged: () => void
}) {
  const [search, setSearch] = useState('')
  const [invite, setInvite] = useState(false)
  const [selection, setSelection] = useState<Selection>()
  const [notice, setNotice] = useState('')
  const online = useOnline()
  const results = findUsers(users, search)

  function completed(text: string) {
    setSelection(undefined)
    setInvite(false)
    setNotice(text)
    onChanged()
  }

  return (
    <>
      <section className="panel stack">
        <div className="actions">
          <h2>Người dùng</h2>
          <button
            className="secondary"
            disabled={!online || !!selection}
            onClick={() => {
              setInvite(!invite)
              setNotice('')
            }}
          >
            Mời người dùng
          </button>
        </div>
        <label>
          Tìm người dùng
          <input
            type="search"
            placeholder="Tên, email hoặc trạng thái"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {notice && <Notice>{notice}</Notice>}
      </section>
      {invite && (
        <Invite
          onSaved={() => completed('Đã gửi thư mời.')}
          onCancel={() => setInvite(false)}
        />
      )}
      <section className="panel">
        {!results.length && <Empty title="Chưa có người dùng phù hợp" />}
        <ul className="vehicle-list">
          {results.map((user) => {
            const available: Action[] =
              user.deleted || user.deletion_mode
                ? ['delete']
                : ['role', 'active', 'reset', 'delete']
            return (
              <li key={user.user_id}>
                <strong>
                  {user.full_name ||
                    (user.deleted ? 'Tài khoản đã xóa' : 'Chưa có tên')}
                </strong>
                {user.email && <p className="meta">{user.email}</p>}
                <p className="meta">
                  {roleLabel(user.role)} · {accountStatus(user)} ·{' '}
                  {user.invoice_count} hóa đơn
                </p>
                <p className="meta">Ngày tạo {formatTime(user.created_at)}</p>
                <div className="actions">
                  {available.map((action) => (
                    <button
                      key={action}
                      type="button"
                      className={
                        'text-button ' +
                        (action === 'delete' ||
                        (action === 'active' && user.is_active)
                          ? 'danger-text'
                          : '')
                      }
                      disabled={!online || invite || !!selection}
                      onClick={() => {
                        setSelection({ user, action })
                        setNotice('')
                      }}
                    >
                      {actionLabel(action, user)}
                    </button>
                  ))}
                </div>
                {selection?.user.user_id === user.user_id && (
                  <ConfirmAction
                    selection={selection}
                    onDone={completed}
                    onCancel={() => setSelection(undefined)}
                    onChanged={onChanged}
                  />
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}
