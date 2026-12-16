import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { z } from 'npm:zod@4.6.7'

type AdminClient = ReturnType<typeof createServiceClient>
const role = z.enum(['user', 'admin'])
const target = z.object({ user_id: z.uuid() })
const schemas = {
  'admin-invite-user': z.object({
    email: z.email().trim().toLowerCase(),
    full_name: z.string().trim().min(1).max(200),
    role,
  }),
  'admin-set-role': target.extend({ role }),
  'admin-set-active': target.extend({ is_active: z.boolean() }),
  'admin-reset-password': target,
  'admin-delete-user': target.extend({
    mode: z.enum(['keep', 'purge']),
    confirmation: z.literal('XÓA'),
  }),
}
type Operation = keyof typeof schemas
type Input<K extends Operation> = z.infer<(typeof schemas)[K]>

class RequestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
const authOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
}
const createServiceClient = (url: string, secret: string) =>
  createClient(url, secret, authOptions)
const actionNames: Record<Operation, string> = {
  'admin-invite-user': 'invite_user',
  'admin-set-role': 'set_role',
  'admin-set-active': 'set_active',
  'admin-reset-password': 'reset_password',
  'admin-delete-user': 'delete_user',
}

function databaseError(error: { code: string; message: string }) {
  if (error.code === '42501')
    return new RequestError(
      403,
      'Chỉ quản trị viên đang hoạt động mới có quyền này.',
    )
  if (error.message === 'last_active_admin')
    return new RequestError(
      409,
      'Phải giữ lại ít nhất một quản trị viên đang hoạt động.',
    )
  if (error.message === 'account_unavailable')
    return new RequestError(404, 'Tài khoản không còn khả dụng.')
  if (error.message === 'deletion_in_progress')
    return new RequestError(
      409,
      'Hãy tiếp tục xóa bằng tùy chọn đã chọn trước đó.',
    )
  return new RequestError(500, 'Chưa cập nhật được dữ liệu. Hãy thử lại.')
}

function emailError(code: string | undefined) {
  if (code === 'email_exists' || code === 'user_already_exists')
    return new RequestError(409, 'Địa chỉ email này đã có tài khoản.')
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit'
  )
    return new RequestError(
      429,
      'Đã đạt giới hạn gửi email. Vui lòng thử lại sau.',
    )
  return new RequestError(
    502,
    'Chưa gửi được email. Hãy kiểm tra cấu hình gửi thư trên Supabase.',
  )
}

async function rpc(
  client: AdminClient,
  name: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await client.rpc(name, args)
  if (error) throw databaseError(error)
  return data
}

async function audit(
  client: AdminClient,
  actor: string,
  action: string,
  user: string | null,
  details: Record<string, unknown>,
) {
  await rpc(client, 'record_admin_action', {
    p_actor: actor,
    p_action: action,
    p_target: user,
    p_details: details,
  })
}

async function purgeInvoiceFiles(client: AdminClient, user: string) {
  let previousBatch = ''
  for (;;) {
    const files: { name: string }[] = await rpc(
      client,
      'admin_purge_file_paths',
      { p_target: user },
    )
    const paths = files.map(({ name }) => name)
    if (!paths.length) return
    const batch = JSON.stringify(paths)
    if (batch === previousBatch)
      throw new RequestError(
        502,
        'Chưa xóa được các tệp XML. Hãy thử lại để tiếp tục.',
      )
    previousBatch = batch
    const { error } = await client.storage.from('invoice-files').remove(paths)
    if (error)
      throw new RequestError(
        502,
        'Chưa xóa được các tệp XML. Hãy thử lại để tiếp tục.',
      )
  }
}

async function perform(
  client: AdminClient,
  actor: string,
  operation: Operation,
  body: z.infer<(typeof schemas)[Operation]>,
) {
  switch (operation) {
    case 'admin-invite-user': {
      const input = body as Input<typeof operation>
      const { data, error } = await client.auth.admin.inviteUserByEmail(
        input.email,
        {
          data: { full_name: input.full_name },
        },
      )
      if (error || !data.user) throw emailError(error?.code)
      try {
        await rpc(client, 'admin_change_role', {
          p_actor: actor,
          p_target: data.user.id,
          p_role: input.role,
          p_invited: true,
        })
      } catch {
        await audit(client, actor, 'invite_user', data.user.id, {
          status: 'role_pending',
          role: input.role,
        })
        throw new RequestError(
          409,
          'Đã gửi lời mời. Hãy tải lại danh sách để kiểm tra vai trò của tài khoản.',
        )
      }
      return
    }
    case 'admin-set-role': {
      const input = body as Input<typeof operation>
      await rpc(client, 'admin_change_role', {
        p_actor: actor,
        p_target: input.user_id,
        p_role: input.role,
      })
      return
    }
    case 'admin-set-active': {
      const input = body as Input<typeof operation>
      await rpc(client, 'admin_change_active', {
        p_actor: actor,
        p_target: input.user_id,
        p_active: input.is_active,
      })
      return
    }
    case 'admin-reset-password': {
      const input = body as Input<typeof operation>
      // Từ chối tài khoản đã khóa hoặc đang xóa dở trước khi gửi email.
      await rpc(client, 'admin_require_resettable', {
        p_actor: actor,
        p_target: input.user_id,
      })
      const { data, error } = await client.auth.admin.getUserById(input.user_id)
      if (error || !data.user?.email || data.user.deleted_at)
        throw new RequestError(404, 'Không tìm thấy tài khoản có email.')
      const result = await client.auth.resetPasswordForEmail(data.user.email)
      if (result.error) throw emailError(result.error.code)
      // Email đã gửi nên lỗi ghi nhật ký không được báo thành thao tác thất bại.
      await audit(client, actor, 'reset_password', input.user_id, {
        status: 'sent',
      }).catch(() => {})
      return
    }
    case 'admin-delete-user': {
      const input = body as Input<typeof operation>
      const ready = await rpc(client, 'admin_prepare_delete', {
        p_actor: actor,
        p_target: input.user_id,
        p_mode: input.mode,
      })
      if (!ready) return
      if (input.mode === 'purge') await purgeInvoiceFiles(client, input.user_id)
      const { error } = await client.auth.admin.deleteUser(
        input.user_id,
        input.mode === 'keep',
      )
      if (error && error.code !== 'user_not_found')
        throw new RequestError(
          502,
          'Chưa xóa được tài khoản. Hãy thử lại để tiếp tục.',
        )
      // Tài khoản đã bị xóa nên lỗi ghi nhật ký không được báo thành thao tác thất bại.
      await audit(client, actor, 'delete_user', input.user_id, {
        status: 'completed',
        mode: input.mode,
      }).catch(() => {})
    }
  }
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, apikey, x-client-info, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}
const json = (body: object, status: number) =>
  Response.json(body, {
    status,
    headers: { ...cors, 'Cache-Control': 'no-store' },
  })

export function adminHandler(operation: Operation) {
  return async (request: Request) => {
    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'POST')
      return json({ error: 'Phương thức không được hỗ trợ.' }, 405)

    const token = /^Bearer ([^\s]+)$/i.exec(
      request.headers.get('Authorization') ?? '',
    )?.[1]
    if (!token) return json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, 401)
    const url = Deno.env.get('SUPABASE_URL')
    const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const publishable = Deno.env.get('SUPABASE_ANON_KEY')
    if (!url || !secret || !publishable)
      return json({ error: 'Dịch vụ quản trị chưa được cấu hình.' }, 500)

    try {
      const caller = createClient(url, publishable, {
        ...authOptions,
        global: { headers: { Authorization: `Bearer ${token}` } },
      })
      const { data, error } = await caller.auth.getUser(token)
      if (error || !data.user)
        throw new RequestError(
          401,
          'Phiên đăng nhập đã hết hạn hoặc tài khoản đã bị khóa.',
        )
      const access = await caller.rpc('is_admin')
      if (access.error || access.data !== true)
        throw new RequestError(
          403,
          'Chỉ quản trị viên đang hoạt động mới có quyền này.',
        )

      const parsed = schemas[operation].safeParse(
        await request.json().catch(() => null),
      )
      if (!parsed.success)
        throw new RequestError(
          400,
          operation === 'admin-delete-user'
            ? 'Hãy chọn cách xử lý dữ liệu và nhập XÓA để xác nhận.'
            : 'Thông tin gửi lên không hợp lệ. Hãy kiểm tra và thử lại.',
        )

      const service = createServiceClient(url, secret)
      try {
        await perform(service, data.user.id, operation, parsed.data)
      } catch (error) {
        const user = 'user_id' in parsed.data ? parsed.data.user_id : null
        await audit(service, data.user.id, actionNames[operation], user, {
          status: 'failed',
        }).catch(() => {})
        throw error
      }
      return json({ ok: true }, 200)
    } catch (error) {
      return error instanceof RequestError
        ? json({ error: error.message }, error.status)
        : json({ error: 'Dịch vụ quản trị đang gián đoạn. Hãy thử lại.' }, 500)
    }
  }
}
