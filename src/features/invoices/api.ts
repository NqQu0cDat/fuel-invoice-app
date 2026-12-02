import { db, fetchPages, UserError } from '../../lib/supabase'
import { monthRange, type Draft, type Invoice, type Vehicle } from './model'

export const getVehicles = () =>
  fetchPages<Vehicle>((from, to) =>
    db()
      .from('vehicles')
      .select('id,plate,name', { count: 'exact' })
      .order('plate')
      .order('id')
      .range(from, to),
  )
export function getInvoices(month: string, vehicle: string) {
  const [start, end] = monthRange(month)
  return fetchPages<Invoice>((from, to) => {
    let query = db()
      .from('invoices')
      .select(
        'id,invoice_date,symbol,number,vehicle_id,lookup_code,item_name,quantity_liters,unit_price,total_amount,source,raw_xml_path,seller_name,seller_tax_code,form_number,invoice_items(position,name,unit,quantity,unit_price,amount)',
        { count: 'exact' },
      )
      .gte('invoice_date', start)
      .lt('invoice_date', end)
    if (vehicle === 'unassigned') query = query.is('vehicle_id', null)
    else if (vehicle) query = query.eq('vehicle_id', vehicle)
    return query
      .order('invoice_date', { ascending: false })
      .order('id')
      .order('position', { referencedTable: 'invoice_items' })
      .range(from, to)
  })
}
export type PeriodInvoice = Pick<
  Invoice,
  'id' | 'vehicle_id' | 'invoice_date' | 'quantity_liters' | 'total_amount'
>
export function getPeriodInvoices(vehicle: string, start: string, end: string) {
  return fetchPages<PeriodInvoice>((from, to) =>
    db()
      .from('invoices')
      .select('id,vehicle_id,invoice_date,quantity_liters,total_amount', {
        count: 'exact',
      })
      .eq('vehicle_id', vehicle)
      .gte('invoice_date', start)
      .lte('invoice_date', end)
      .order('invoice_date')
      .order('id')
      .range(from, to),
  )
}
export async function save(
  id: string,
  draft: Draft,
  edit = false,
): Promise<'saved' | 'duplicate'> {
  const { data, error } = await db().rpc('save_invoice', {
    p_id: id,
    p_data: draft,
    p_edit: edit,
  })
  if (error) throw error
  if (data !== 'saved' && data !== 'duplicate')
    throw new UserError('Chưa xác nhận được kết quả lưu. Vui lòng thử lại.')
  return data
}
async function existingXml(draft: Draft, id: string) {
  const { data, error } = await db()
    .from('invoices')
    .select('id')
    .eq('symbol', draft.symbol)
    .eq('number', draft.number)
    .maybeSingle()
  if (error) throw error
  return data ? (data.id === id ? 'saved' : 'duplicate') : null
}
export async function importXml(
  user: string,
  id: string,
  file: File,
  draft: Draft,
) {
  const prior = await existingXml(draft, id)
  if (prior) {
    if (prior === 'duplicate') await discard(id)
    return prior
  }
  const { error: ticket } = await db()
    .from('invoice_file_tasks')
    .upsert({ id }, { onConflict: 'id', ignoreDuplicates: true })
  if (ticket) throw ticket
  const path = user + '/' + id + '.xml'
  const { error: upload } = await db()
    .storage.from('invoice-files')
    .upload(path, file, { contentType: 'application/xml', upsert: false })
  if (
    upload &&
    !['Duplicate', 'ResourceAlreadyExists', 'KeyAlreadyExists'].includes(
      upload.name,
    ) &&
    !(
      'statusCode' in upload &&
      ['409', '400'].includes(String(upload.statusCode)) &&
      /exist|duplicat/i.test(upload.message)
    )
  )
    throw upload
  try {
    const result = await save(id, draft)
    if (result === 'duplicate') await discard(id)
    return result
  } catch (error) {
    const found = await existingXml(draft, id)
    if (!found) throw error
    if (found === 'duplicate') await discard(id)
    return found
  }
}
async function discard(id: string) {
  const { error } = await db().rpc('discard_upload', { p_id: id })
  if (error) throw error
}
export async function cleanStorage(user: string) {
  const { data, error } = await db().rpc('files_to_remove')
  if (error) throw error
  const ids = (data ?? []) as string[]
  if (!ids.length) return
  const { error: removed } = await db()
    .storage.from('invoice-files')
    .remove(ids.map((id) => user + '/' + id + '.xml'))
  if (removed) throw removed
  const { error: done } = await db()
    .from('invoice_file_tasks')
    .delete()
    .in('id', ids)
    .eq('discarded', true)
  if (done) throw done
}
export async function removeInvoice(id: string) {
  const { error } = await db().from('invoices').delete().eq('id', id)
  if (error) throw error
}
export async function changeVehicle(id: string, vehicle: string) {
  const { error } = await db()
    .from('invoices')
    .update({ vehicle_id: vehicle || null })
    .eq('id', id)
    .select('id')
    .single()
  if (error) throw error
}
export async function renameVehicle(id: string, name: string) {
  const { error } = await db()
    .from('vehicles')
    .update({ name: name.trim() || null })
    .eq('id', id)
    .select('id')
    .single()
  if (error) throw error
}
export async function countForVehicle(id: string) {
  const { error, count } = await db()
    .from('invoices')
    .select('id', { head: true, count: 'exact' })
    .eq('vehicle_id', id)
  if (error || count === null) throw error ?? new Error()
  return count
}
export async function mergeVehicles(from: string, into: string) {
  const { error } = await db().rpc('merge_vehicles', {
    p_from: from,
    p_into: into,
  })
  if (error?.message === 'statement_period_conflict')
    throw new UserError('Hai xe có bảng kê khai trùng kỳ nên chưa thể gộp.')
  if (error) throw error
}
