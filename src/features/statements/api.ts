import { db, fetchPages, UserError } from '../../lib/supabase'
import { getPeriodInvoices } from '../invoices/api'
import {
  buildVoucher,
  type Period,
  type Profile,
  type Statement,
} from './model'

const profileColumns = 'full_name,org_name,branch_name'
const statementColumns =
  'vehicle_id,period_from,period_to,statement_date,org_name,branch_name,km_start,km_end,norm,fuel_prev,fuel_left'

function checkError(error: unknown): never {
  if (
    typeof error === 'object' &&
    error &&
    'code' in error &&
    (error.code === 'PGRST205' || error.code === '42P01')
  )
    throw new UserError(
      'Chưa có dữ liệu Giai đoạn 2. Hãy chạy migration mới trên Supabase.',
    )
  throw error
}

export async function getProfile(user: string): Promise<Profile> {
  const { data, error } = await db()
    .from('profiles')
    .select(profileColumns)
    .eq('user_id', user)
    .maybeSingle()
  if (error) checkError(error)
  return data ?? { full_name: '', org_name: '', branch_name: '' }
}

export async function saveProfile(user: string, profile: Profile) {
  const { error } = await db()
    .from('profiles')
    .upsert({ user_id: user, ...profile }, { onConflict: 'user_id' })
  if (error) checkError(error)
}

export async function getSavedPeriods(user: string) {
  try {
    return await fetchPages<Period>((from, to) =>
      db()
        .from('statements')
        .select('vehicle_id,period_from,period_to', { count: 'exact' })
        .eq('user_id', user)
        .order('period_to', { ascending: false })
        .order('period_from', { ascending: false })
        .order('vehicle_id')
        .range(from, to),
    )
  } catch (error) {
    checkError(error)
  }
}

export async function loadPeriod(user: string, period: Period) {
  const client = db()
  const [current, previous, invoices] = await Promise.all([
    client
      .from('statements')
      .select(statementColumns)
      .eq('user_id', user)
      .eq('vehicle_id', period.vehicle_id)
      .eq('period_from', period.period_from)
      .eq('period_to', period.period_to)
      .maybeSingle(),
    client
      .from('statements')
      .select('km_end,fuel_left')
      .eq('user_id', user)
      .eq('vehicle_id', period.vehicle_id)
      .lt('period_to', period.period_from)
      .order('period_to', { ascending: false })
      .order('period_from', { ascending: false })
      .limit(1)
      .maybeSingle(),
    getPeriodInvoices(
      user,
      period.vehicle_id,
      period.period_from,
      period.period_to,
    ),
  ])
  if (current.error) checkError(current.error)
  if (previous.error) checkError(previous.error)
  return {
    saved: current.data,
    previous: previous.data,
    voucher: buildVoucher(invoices, period),
  }
}

export async function saveStatement(user: string, statement: Statement) {
  const { error } = await db()
    .from('statements')
    .upsert(
      { user_id: user, ...statement },
      { onConflict: 'user_id,vehicle_id,period_from,period_to' },
    )
  if (error) checkError(error)
}

export async function removeStatement(user: string, period: Period) {
  const { error } = await db()
    .from('statements')
    .delete()
    .eq('user_id', user)
    .eq('vehicle_id', period.vehicle_id)
    .eq('period_from', period.period_from)
    .eq('period_to', period.period_to)
    .select('id')
    .single()
  if (error) checkError(error)
}
