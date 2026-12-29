import { and, eq } from 'drizzle-orm'
import * as z from 'zod'
import { db } from 'hub:db'
import { transactions } from 'hub:db:schema'
import { businessTransactions } from '~~/shared/utils/businessTransactions'
import { categories } from '~~/shared/utils/categories'
import { getBusinessId } from '~~/server/utils/vouchers'

const transactionUpdateSchema = z.object({
  description: z.string().trim().min(1).max(500),
  businessTransactionType: z.enum(businessTransactions),
  category: z.enum(categories),
  valueNoVATInCents: z.number().int(),
  VATInCents: z.number().int().nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  date: z.iso.date().transform(value => new Date(`${value}T00:00:00.000Z`)),
})

export default defineEventHandler(async (event) => {
  const businessId = getBusinessId(event)
  const transactionId = Number(getRouterParam(event, 'transaction_id'))

  if (!Number.isInteger(transactionId) || transactionId <= 0) {
    throw createError({
      status: 400,
      statusMessage: 'Invalid transaction id',
    })
  }

  const parsedBody = transactionUpdateSchema.safeParse(await readBody(event))
  if (!parsedBody.success) {
    throw createError({
      status: 400,
      statusMessage: parsedBody.error.issues[0]?.message ?? 'Invalid transaction data',
    })
  }

  const [updatedTransaction] = await db
    .update(transactions)
    .set({
      ...parsedBody.data,
      updatedAt: new Date(),
    })
    .where(and(
      eq(transactions.id, transactionId),
      eq(transactions.businessId, businessId),
    ))
    .returning({ id: transactions.id })

  if (!updatedTransaction) {
    throw createError({
      status: 404,
      statusMessage: 'Transaction not found',
    })
  }

  return { success: true }
})
