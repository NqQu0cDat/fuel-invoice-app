import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
const config = z
  .object({
    url: z.url({ protocol: /^https?$/ }),
    key: z.string().trim().min(1),
  })
  .safeParse({
    url: import.meta.env.VITE_SUPABASE_URL,
    key: import.meta.env.VITE_SUPABASE_ANON_KEY,
  })
export const client = config.success
  ? createClient(config.data.url, config.data.key)
  : null
export function db() {
  if (!client)
    throw new UserError(
      'Ứng dụng chưa kết nối với Supabase. Kiểm tra cấu hình trong .env.',
    )
  return client
}
export async function fetchPages<T>(
  load: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: T[] | null
    error: { code?: string } | null
    count: number | null
  }>,
) {
  const rows: T[] = []
  for (;;) {
    const { data, error, count } = await load(rows.length, rows.length + 249)
    if (error?.code === 'PGRST103' && rows.length) return rows
    if (error) throw error
    if (!data?.length) return rows
    rows.push(...data)
    if (count !== null && rows.length >= count) return rows
  }
}
export class UserError extends Error {}
export function message(error: unknown) {
  if (error instanceof UserError) return error.message
  const code =
    typeof error === 'object' && error && 'code' in error ? error.code : ''
  if (code === '23505') return 'Đã có hóa đơn hoặc biển số mang thông tin này.'
  if (code === '23503' || code === 'PGRST116')
    return 'Dữ liệu đã thay đổi. Hãy tải lại trang.'
  if (code === '42501') return 'Không có quyền thực hiện. Hãy đăng nhập lại.'
  if (!navigator.onLine)
    return 'Đang ngoại tuyến. Hãy kết nối mạng rồi thử lại.'
  return 'Chưa thực hiện được. Kiểm tra kết nối rồi thử lại.'
}
