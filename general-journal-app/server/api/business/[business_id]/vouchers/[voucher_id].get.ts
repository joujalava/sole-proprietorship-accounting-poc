import { and, eq } from 'drizzle-orm'
import { blob } from 'hub:blob'
import { db } from 'hub:db'
import { vouchers } from 'hub:db:schema'
import { getBusinessId } from '~~/server/utils/vouchers'

export default defineEventHandler(async (event) => {
  const businessId = getBusinessId(event)
  const voucherId = Number(getRouterParam(event, 'voucher_id'))

  if (!Number.isInteger(voucherId) || voucherId <= 0) {
    throw createError({
      status: 400,
      statusMessage: 'Invalid voucher id',
    })
  }

  const [voucher] = await db
    .select({
      originalName: vouchers.originalName,
      mimeType: vouchers.mimeType,
      storageKey: vouchers.storageKey,
    })
    .from(vouchers)
    .where(
      and(
        eq(vouchers.id, voucherId),
        eq(vouchers.businessId, businessId),
      ),
    )

  if (!voucher) {
    throw createError({
      status: 404,
      statusMessage: 'Voucher not found',
    })
  }

  setHeader(event, 'Content-Type', voucher.mimeType)
  setHeader(
    event,
    'Content-Disposition',
    `inline; filename*=UTF-8''${encodeURIComponent(voucher.originalName)}`,
  )

  return blob.serve(event, voucher.storageKey)
})
