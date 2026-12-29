import { eq } from 'drizzle-orm'
import { db } from 'hub:db'
import { businesses } from 'hub:db:schema'

export default defineEventHandler(async (event) => {
  const businessId = getRouterParam(event, 'business_id')
  if (!(businessId && businessIdPattern.test(businessId))) {
    throw createError({
      status: 400,
      statusMessage: 'Invalid business id',
    })
  }
  let business = await db
    .select()
    .from(businesses)
    .where(eq(businesses.businessId, businessId)).limit(1)
  if (business.length <= 0) {
    throw createError({
      status: 400,
      statusMessage: 'Not found',
    })
  }
  return business[0]
})