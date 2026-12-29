import { asc, eq } from 'drizzle-orm'
import { db } from 'hub:db'
import { vouchers } from 'hub:db:schema'
import { getBusinessId } from '~~/server/utils/vouchers'

export default defineEventHandler(async (event) => {
  const businessId = getBusinessId(event)

  return db
    .select({
      id: vouchers.id,
      originalName: vouchers.originalName,
      mimeType: vouchers.mimeType,
      size: vouchers.size,
      updatedAt: vouchers.updatedAt,
    })
    .from(vouchers)
    .where(eq(vouchers.businessId, businessId))
    .orderBy(asc(vouchers.updatedAt))
})
