const money = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const liters = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 })

export const formatDong = (value: number) => money.format(value)
export const formatLiters = (value: number) => liters.format(value)
export const roundLiters = (value: number) => Math.round(value * 1000) / 1000
export const formatInvoiceDate = (iso: string) =>
  iso.split('-').reverse().join(' – ')
export const formatPeriodDate = (iso: string) =>
  iso.split('-').reverse().map(Number).join('/')
export const formatPlate = (plate: string) =>
  plate.replace(/\s*[-–]\s*/g, ' – ')

const digits = [
  'không',
  'một',
  'hai',
  'ba',
  'bốn',
  'năm',
  'sáu',
  'bảy',
  'tám',
  'chín',
]
const scales = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ']

function readGroup(group: number, hasHigherGroup: boolean) {
  const hundreds = Math.floor(group / 100)
  const tens = Math.floor(group / 10) % 10
  const units = group % 10
  const words: string[] = []
  if (hundreds || hasHigherGroup) words.push(digits[hundreds], 'trăm')
  if (tens >= 2) words.push(digits[tens], 'mươi')
  else if (tens === 1) words.push('mười')
  else if (words.length && units) words.push('lẻ')
  if (units === 1 && tens >= 2) words.push('mốt')
  else if (units === 4 && tens >= 2) words.push('tư')
  else if (units === 5 && tens > 0) words.push('lăm')
  else if (units) words.push(digits[units])
  return words
}

export function amountToWords(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 0)
    throw new RangeError('Tổng tiền phải là số đồng nguyên trong giới hạn.')
  if (amount === 0) return 'Không đồng.'

  const words: string[] = []
  let remaining = amount
  for (let scale = 0; remaining > 0; scale++) {
    const group = remaining % 1000
    remaining = Math.floor(remaining / 1000)
    if (group) {
      const phrase = readGroup(group, remaining > 0)
      if (scales[scale]) phrase.push(scales[scale])
      words.unshift(...phrase)
    }
  }
  const text = words.join(' ')
  return text[0].toUpperCase() + text.slice(1) + ' đồng.'
}
