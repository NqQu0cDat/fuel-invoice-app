import { FunctionsHttpError } from '@supabase/supabase-js'
import { db, fetchPages, UserError } from '../../lib/supabase'
import type {
  AccountRole,
  AdminUser,
  AuditAction,
  AuditEntry,
  DeleteMode,
  Role,
} from './model'

export async function getAccountRole(
  user: string,
): Promise<AccountRole | null> {
  const { data, error } = await db()
    .from('user_roles')
    .select('role,is_active')
    .eq('user_id', user)
    .maybeSingle()
  if (error?.code === 'PGRST205' || error?.code === '42P01') {
    throw new UserError(
      'Ứng dụng chưa có cấu hình phân quyền. Liên hệ quản trị viên.',
    )
  }
  if (error) throw error
  return data
}

export function getAdminUsers() {
  return fetchPages<AdminUser>((from) =>
    db().rpc('admin_list_users', { p_offset: from }),
  )
}

export function getAuditEntries(admin: string, action: AuditAction | '') {
  return fetchPages<AuditEntry>((from, to) => {
    let query = db()
      .from('admin_audit_log')
      .select('id,admin_id,action,target_user_id,details,created_at', {
        count: 'exact',
      })
    if (admin) query = query.eq('admin_id', admin)
    if (action) query = query.eq('action', action)
    return query
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)
  })
}

export async function getAuditActors(): Promise<{ admin_id: string }[]> {
  return fetchPages((from, to) =>
    db().rpc('admin_audit_actors').range(from, to),
  )
}

type Operations = {
  'admin-invite-user': { email: string; full_name: string; role: Role }
  'admin-set-role': { user_id: string; role: Role }
  'admin-set-active': { user_id: string; is_active: boolean }
  'admin-reset-password': { user_id: string }
  'admin-delete-user': {
    user_id: string
    mode: DeleteMode
    confirmation: 'XÓA'
  }
}

export async function invokeAdmin<K extends keyof Operations>(
  name: K,
  body: Operations[K],
) {
  const { error } = await db().functions.invoke(name, { body })
  if (error instanceof FunctionsHttpError) {
    const response: Response = error.context
    const data: { error?: unknown } | undefined = await response
      .json()
      .catch(() => undefined)
    if (typeof data?.error === 'string') throw new UserError(data.error)
    if (response.status === 401)
      throw new UserError('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.')
    if (response.status === 404)
      throw new UserError(
        'Chưa triển khai chức năng quản trị này trên Supabase.',
      )
  }
  if (error) throw error
}
