import { useCallback, useState } from 'react'
import { Empty, LoadState } from '../../components/UI'
import { useLoad } from '../../lib/hooks'
import { getAuditActors, getAuditEntries } from './api'
import {
  auditActions,
  deleteLabels,
  formatTime,
  roleLabel,
  userLabel,
  type AdminUser,
  type AuditAction,
  type AuditEntry,
} from './model'

function detailsLabel(details: AuditEntry['details']) {
  const labels = [
    details.role && roleLabel(details.role),
    details.is_active === undefined
      ? ''
      : details.is_active
        ? 'Mở khóa'
        : 'Khóa',
    details.mode && deleteLabels[details.mode],
    details.status &&
      (
        {
          started: 'Bắt đầu',
          completed: 'Hoàn tất',
          failed: 'Thất bại',
          sent: 'Đã gửi',
          role_pending: 'Cần kiểm tra vai trò',
        } as Record<string, string>
      )[details.status],
  ]
  return labels.filter(Boolean).join(' · ')
}

export function AuditLog({ users }: { users: AdminUser[] }) {
  const [admin, setAdmin] = useState('')
  const [action, setAction] = useState<AuditAction | ''>('')
  const actors = useLoad(getAuditActors)
  const loader = useCallback(
    () => getAuditEntries(admin, action),
    [admin, action],
  )
  const log = useLoad(loader)
  const userLabels = new Map(
    users.map((user) => [user.user_id, userLabel(user)]),
  )
  const actionOptions = Object.entries(auditActions) as [AuditAction, string][]

  return (
    <section className="panel stack">
      <h2>Nhật ký quản trị</h2>
      <div className="form-grid">
        <label>
          Quản trị viên
          <select
            value={admin}
            onChange={(event) => setAdmin(event.target.value)}
          >
            <option value="">Tất cả quản trị viên</option>
            {actors.data?.map(({ admin_id }) => (
              <option key={admin_id} value={admin_id}>
                {userLabels.get(admin_id) ?? admin_id}
              </option>
            ))}
          </select>
        </label>
        <label>
          Thao tác
          <select
            value={action}
            onChange={(event) =>
              setAction(event.target.value as AuditAction | '')
            }
          >
            <option value="">Tất cả thao tác</option>
            {actionOptions.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <LoadState
        loading={actors.loading}
        error={actors.error}
        retry={actors.reload}
      />
      <LoadState loading={log.loading} error={log.error} retry={log.reload} />
      {log.data?.length === 0 && <Empty title="Chưa có thao tác phù hợp" />}
      {log.data && log.data.length > 0 && (
        <ul className="vehicle-list">
          {log.data.map((entry) => (
            <li key={entry.id}>
              <strong>{auditActions[entry.action] ?? entry.action}</strong>
              <p className="meta">
                {formatTime(entry.created_at)} ·{' '}
                {userLabels.get(entry.admin_id) ?? entry.admin_id}
              </p>
              {entry.target_user_id && (
                <p>
                  Đối tượng{' '}
                  {userLabels.get(entry.target_user_id) ?? entry.target_user_id}
                </p>
              )}
              <p className="meta">{detailsLabel(entry.details)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
