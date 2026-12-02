export type Role = 'user' | 'admin'
export type AccountRole = { role: Role; is_active: boolean }
export type DeleteMode = 'keep' | 'purge'
export type AdminUser = AccountRole & {
  user_id: string
  email: string | null
  full_name: string
  created_at: string
  deleted: boolean
  deletion_mode: DeleteMode | null
  invoice_count: number
}

export function accessStatus(account: AccountRole | null) {
  if (!account) return 'expired'
  if (!account.is_active) return 'locked'
  return account.role
}

export const roleLabel = (role: Role) =>
  role === 'admin' ? 'Quản trị viên' : 'Người dùng'
export const userLabel = (user: AdminUser) =>
  [user.full_name || (user.deleted ? 'Tài khoản đã xóa' : ''), user.email]
    .filter(Boolean)
    .join(' · ') || user.user_id

export function accountStatus(user: AdminUser) {
  if (user.deleted) return 'Đã xóa tài khoản'
  if (user.deletion_mode) return 'Đang xóa'
  return user.is_active ? 'Đang hoạt động' : 'Đã khóa'
}

const normalizeSearch = (value: string) =>
  value
    .trim()
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')

export const findUsers = (users: AdminUser[], search: string) => {
  const query = normalizeSearch(search)
  return users.filter((user) =>
    normalizeSearch(
      [
        user.full_name,
        user.email,
        roleLabel(user.role),
        accountStatus(user),
      ].join(' '),
    ).includes(query),
  )
}

export const auditActions = {
  invite_user: 'Mời người dùng',
  set_role: 'Đổi vai trò',
  set_active: 'Khóa hoặc mở khóa',
  reset_password: 'Gửi email đặt lại mật khẩu',
  delete_user: 'Xóa tài khoản',
}
export type AuditAction = keyof typeof auditActions
export type AuditEntry = {
  id: string
  admin_id: string
  action: AuditAction
  target_user_id: string | null
  details: {
    status?: string
    role?: Role
    previous_role?: Role
    is_active?: boolean
    mode?: DeleteMode
  }
  created_at: string
}
export const deleteLabels = {
  keep: 'Giữ lại dữ liệu',
  purge: 'Xóa luôn toàn bộ dữ liệu',
}
export const formatTime = (value: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value))
