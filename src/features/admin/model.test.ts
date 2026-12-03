import { describe, expect, it } from 'vitest'
import {
  accessStatus,
  accountStatus,
  findUsers,
  formatTime,
  type AdminUser,
} from './model'

const user: AdminUser = {
  user_id: 'user-a',
  full_name: 'Nguyễn Quốc An',
  email: 'an@example.test',
  role: 'user',
  is_active: true,
  created_at: '2026-12-01T18:00:00Z',
  deleted: false,
  deletion_mode: null,
  invoice_count: 0,
}

describe('account access and administration display', () => {
  it('grants the admin route only to an active admin', () => {
    expect(accessStatus({ role: 'admin', is_active: true })).toBe('admin')
    expect(accessStatus(user)).toBe('user')
    expect(accessStatus({ role: 'admin', is_active: false })).toBe('locked')
    expect(accessStatus({ role: 'user', is_active: false })).toBe('locked')
    expect(accessStatus(null)).toBe('expired')
  })

  it('finds names without accents and formats local creation times', () => {
    expect(findUsers([user], ' nguyen quoc an ')).toEqual([user])
    expect(findUsers([user], 'AN@EXAMPLE.TEST')).toEqual([user])
    expect(findUsers([user], 'QUẢN TRỊ VIÊN')).toEqual([])
    expect(formatTime(user.created_at)).toMatch(/01:00.*2\/12\/26/)
  })

  it('distinguishes a blocked account from a pending or completed deletion', () => {
    expect(accountStatus({ ...user, is_active: false })).toBe('Đã khóa')
    expect(
      accountStatus({ ...user, is_active: false, deletion_mode: 'purge' }),
    ).toBe('Đang xóa')
    expect(accountStatus({ ...user, is_active: false, deleted: true })).toBe(
      'Đã xóa tài khoản',
    )
  })
})
