import { randomUUID } from 'node:crypto'

export const imageVoucherMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

export const allowedVoucherMimeTypes = new Set([
  'application/pdf',
  ...imageVoucherMimeTypes,
  'text/csv',
  'application/csv',
])

export const maxVoucherSize = 10 * 1024 * 1024

export function getBusinessId(event: Parameters<typeof getRouterParam>[0]) {
  const businessId = getRouterParam(event, 'business_id')

  if (!(businessId && businessIdPattern.test(businessId))) {
    throw createError({
      status: 400,
      statusMessage: 'Invalid business id',
    })
  }

  return businessId
}

export function createStorageKey(businessId: string, originalName: string) {
  const extension = originalName.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()
  return `${businessId}/${randomUUID()}${extension ? `.${extension}` : ''}`
}
