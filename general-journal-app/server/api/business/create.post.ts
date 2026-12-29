import { db } from 'hub:db'
import { businesses } from 'hub:db:schema'
import { businessIdPattern } from '../../../shared/utils/regExPatterns'

export default defineEventHandler(async (event) => {
  const body: unknown = await readBody(event)

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createError({
      status: 400,
      statusMessage: 'Business name and a valid business ID are required.',
    })
  }

  const name = 'name' in body && typeof body.name === 'string' ? body.name.trim() : ''
  const businessId = 'businessId' in body && typeof body.businessId === 'string'
    ? body.businessId
    : ''
  if ('purchases' in body && body.purchases !== null && typeof body.purchases !== 'string') {
    throw createError({
      status: 400,
      statusMessage: 'Business purchases must be a string or null.',
    })
  }
  const purchases = 'purchases' in body && typeof body.purchases === 'string'
    ? body.purchases.trim() || null
    : null

  if (!name || !businessIdPattern.test(businessId)) {
    throw createError({
      status: 400,
      statusMessage: 'Business name and a valid business ID are required.',
    })
  }

  const [business] = await db
    .insert(businesses)
    .values({ name, businessId, purchases })
    .onConflictDoNothing({ target: businesses.businessId })
    .returning()

  if (!business) {
    throw createError({
      status: 409,
      statusMessage: 'A business with this business ID already exists.',
    })
  }

  return business
})
