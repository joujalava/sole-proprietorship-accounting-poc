import { asc, and, eq, gt, isNull } from 'drizzle-orm'
import { PDFParse } from 'pdf-parse'
import { blob } from 'hub:blob'
import { db } from 'hub:db'
import { businesses, transactions, vouchers } from 'hub:db:schema'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import { generateText, Output } from 'ai'
import type { AssistantModelMessage, ToolModelMessage, UserModelMessage } from 'ai'
import * as z from 'zod'
import { getBusinessTransaction } from '~~/shared/utils/getBusinessTransaction'
import { imageVoucherMimeTypes } from '~~/server/utils/vouchers'

interface VoucherFile {
  id: number
  originalName: string
  storageKey: string
  mimeType: string
}

type ExtractedTransaction = Omit<typeof transactions.$inferInsert, "businessId" | "voucher" | "id" | "updatedAt">

type Business = typeof businesses.$inferInsert

type TransactionJob =
  | { status: 'processing' }
  | { status: 'failed', error: string }

const transactionJobs = new Map<string, TransactionJob>()

const schema = z.object({
  description: z.string().describe('Description (selite) of the voucher for a general journal in Finnish'),
  issuerBusinessId: z.string().regex(businessIdPattern).nullable().describe('Business id of seller, issuer or supplier'),
  voucherType: z.union([
    z.literal("sale"),
    z.literal("grant").describe("Direct business subsidies or grants (excludes fixed-asset grants)"),
    z.literal("divident").describe("Divident payment"),
    z.literal("depreciation"),
    z.literal("rental payment"),
    z.literal("interest payment"),
    z.literal("tax").describe("Tax payment"),
    z.literal("fine").describe('Includes punitive tax increases & late-payment interest'),
    z.literal("personal withdrawal"),
    z.literal("personal investment"),
    z.literal("loan drawdown"),
    z.literal("loan repayment")
  ]).describe("Voucher type for sole propriotorship"),
  nonVATAmount: z.number().describe('Total Non-VAT amount of the transaction in the voucher'),
  VAT: z.number().nullable().describe('Total VAT of the transaction in the voucher'),
  currency: z.currencyCode().describe('Currency of the transaction in the voucher'),
  paymentDate: z.iso.date().describe('Cash-basis payment date'),
})

export default defineEventHandler(async (event) => {
  const businessId = getBusinessId(event)
  const retry = getQuery(event).retry === 'true'
  const currentJob = transactionJobs.get(businessId)

  if (currentJob?.status === 'processing' || (currentJob?.status === 'failed' && !retry)) {
    return currentJob
  }
  transactionJobs.set(businessId, { status: 'processing' })

  const [business] = await db
    .select({ name: businesses.name, businessId: businesses.businessId, purchases: businesses.purchases })
    .from(businesses)
    .where(eq(businesses.businessId, businessId))
    .limit(1)

  if (!business) {
    transactionJobs.delete(businessId)
    throw createError({
      status: 400,
      statusMessage: 'Business does not exist',
    })
  }

  const outdatedTransactions = await db
    .select({
      id: transactions.id,
      originalName: vouchers.originalName,
      storageKey: vouchers.storageKey,
      mimeType: vouchers.mimeType,
    })
    .from(transactions)
    .innerJoin(vouchers, eq(transactions.voucher, vouchers.id))
    .where(and(
      eq(vouchers.businessId, businessId),
      gt(vouchers.updatedAt, transactions.updatedAt),
    ))
  const newVouchers = await db
    .select({
      id: vouchers.id,
      originalName: vouchers.originalName,
      storageKey: vouchers.storageKey,
      mimeType: vouchers.mimeType,
    })
    .from(vouchers)
    .leftJoin(transactions, eq(transactions.voucher, vouchers.id))
    .where(and(
      eq(vouchers.businessId, businessId),
      isNull(transactions.id),
    ))
  if (outdatedTransactions.length <= 0 && newVouchers.length <= 0) {
    const businessTransactions = await db
      .select({
        id: transactions.id,
        description: transactions.description,
        voucher: vouchers.originalName,
        businessTransactionType: transactions.businessTransactionType,
        category: transactions.category,
        valueNoVATInCents: transactions.valueNoVATInCents,
        VATInCents: transactions.VATInCents,
        date: transactions.date,
        currency: transactions.currency,
      })
      .from(transactions)
      .innerJoin(vouchers, eq(transactions.voucher, vouchers.id))
      .where(eq(transactions.businessId, businessId))
      .orderBy(asc(transactions.date))

    transactionJobs.delete(businessId)

    return {
      status: 'completed', transactions: businessTransactions.map(transaction => ({
        id: transaction.id,
        description: transaction.description,
        voucher: transaction.voucher,
        businessTransactionType: transaction.businessTransactionType,
        category: transaction.category,
        date: transaction.date.toISOString().split('T')[0],
        currency: transaction.currency,
        valueNoVATInCents: transaction.valueNoVATInCents,
        VATInCents: transaction.VATInCents,
      }))
    }
  }


  processTransactions(businessId, business)
    .then(() => transactionJobs.delete(businessId))
    .catch((error: unknown) => {
      console.error(`Creating transactions for business ${businessId} failed`, error)
      transactionJobs.set(businessId, {
        status: 'failed',
        error: error instanceof Error ? error.message : 'Creating transactions from vouchers failed',
      })
    })

  return { status: 'processing' as const }
})

async function processTransactions(businessId: string, business: Business) {
  const outdatedTransactions = await db
    .select({
      id: transactions.id,
      originalName: vouchers.originalName,
      storageKey: vouchers.storageKey,
      mimeType: vouchers.mimeType,
    })
    .from(transactions)
    .innerJoin(vouchers, eq(transactions.voucher, vouchers.id))
    .where(and(
      eq(vouchers.businessId, businessId),
      gt(vouchers.updatedAt, transactions.updatedAt),
    ))

  await Promise.all(
    outdatedTransactions.map(async transaction => {
      const extracted = await extractVoucherTransaction(
        transaction,
        business
      )

      await db
        .update(transactions)
        .set({ ...extracted, updatedAt: new Date() })
        .where(eq(transactions.id, transaction.id))
    })
  )

  const newVouchers = await db
    .select({
      id: vouchers.id,
      originalName: vouchers.originalName,
      storageKey: vouchers.storageKey,
      mimeType: vouchers.mimeType,
    })
    .from(vouchers)
    .leftJoin(transactions, eq(transactions.voucher, vouchers.id))
    .where(and(
      eq(vouchers.businessId, businessId),
      isNull(transactions.id),
    ))

  await Promise.all(
    newVouchers.map(async voucher => {
      const extracted = await extractVoucherTransaction(
        voucher,
        business
      )

      await db
        .insert(transactions)
        .values({ ...extracted, businessId, voucher: voucher.id })
    })
  )
}

async function extractVoucherTransaction(
  voucher: VoucherFile,
  business: Business
): Promise<ExtractedTransaction> {
  const file = await blob.get(voucher.storageKey)

  if (!file) {
    throw createTransactionExtractionError(
      `Voucher "${voucher.originalName}" is missing from blob storage.`,
    )
  }

  const messages: (AssistantModelMessage | ToolModelMessage | UserModelMessage)[] = []

  if (voucher.mimeType === 'application/pdf') {
    let voucherText: string
    try {
      const parser = new PDFParse({ data: await file.arrayBuffer() })
      try {
        voucherText = (await parser.getText()).text
      } finally {
        parser.destroy()
      }
    } catch (error) {
      throw createTransactionExtractionError(
        `Could not read PDF contents from voucher "${voucher.originalName}": ${getErrorMessage(error)}`,
      )
    }
    messages.push({ role: 'user', content: `Our business is a Finnish propriotorship (${business.name}, ${business.businessId}). Answer with JSON using schema: ${JSON.stringify(z.toJSONSchema(schema))} Extract structured data from voucher:\n${voucher.originalName}\n${voucherText}` })
  } else if (imageVoucherMimeTypes.has(voucher.mimeType)) {
    messages.push({
      role: 'user', content: [
        {
          type: 'text',
          text: `Answer with JSON using schema: ${JSON.stringify(z.toJSONSchema(schema))} Extract structured data from voucher image:\n${voucher.originalName}`,
        },
        {
          type: 'image',
          image: await file.arrayBuffer(),
          mediaType: voucher.mimeType,
        },
      ]
    })
  } else {
    throw createTransactionExtractionError(
      `Unsupported file type "${voucher.mimeType}" for voucher "${voucher.originalName}".`,
    )
  }

  const llama = createOpenAICompatible({
    name: 'llama',
    baseURL: 'http://llama:8080/v1',
  })
  const llmOptions = {
    model: llama('ggml-org/gemma-4-E2B-it-GGUF:Q8_0'),
    temperature: 0,
    reasoning: 'none' as 'provider-default' | 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max' // Disabled for performance. Low/medium would be sufficient.
  }
  const { output, responseMessages } = await generateText({
    ...llmOptions,
    output: Output.object({ schema }),
    messages
  })
  if (output.voucherType === "grant" || output.voucherType === "divident" || output.voucherType === "depreciation" || output.voucherType === "tax" || output.voucherType === "fine" || output.voucherType === "personal withdrawal" || output.voucherType === "personal investment" || output.voucherType === "loan drawdown" || output.voucherType === "loan repayment") {
    return ({
      date: new Date(output.paymentDate),
      description: output.description,
      valueNoVATInCents: toCents(output.nonVATAmount),
      VATInCents: null,
      businessTransactionType: getBusinessTransaction(output.voucherType),
      category: output.voucherType,
      currency: output.currency,
    })
  }
  messages.push(...responseMessages)
  if (business.businessId === output.issuerBusinessId) {
    const incomeSchema = z.object({
      taxCategory: z.union([
        z.literal("sale"),
        z.literal("interest income"),
        z.literal("other taxable income").describe('Fixed-asset capital gains, damages'),
        z.literal("tax-exempt revenue").describe('e.g., network refunds, deposit interest taxed at source'),
      ]).describe("Category of the income for Finnish business tax return form"),
    })
    messages.push({ role: 'user', content: `Answer with JSON using schema: ${JSON.stringify(z.toJSONSchema(incomeSchema))} Extract structured data from voucher` })
    const { output: incomeOutput } = await generateText({
      ...llmOptions,
      output: Output.object({ schema: incomeSchema }),
      messages: messages
    })
    return ({
      date: new Date(output.paymentDate),
      description: output.description,
      valueNoVATInCents: toCents(output.nonVATAmount),
      VATInCents: output.VAT === null ? null : toCents(output.VAT),
      businessTransactionType: 'income',
      category: incomeOutput.taxCategory,
      currency: output.currency,
    })
  }
  const expenseTaxCategories = [
    ...(business.purchases
      ? [z.literal("purchase").describe(
          `Goods or services intended directly for resale. For our business these are: ${business.purchases}`,
        )]
      : []),
    z.literal("external service").describe('Subcontracting, external work, services'),
    z.literal("entertainment expense"),
    z.literal("rental expense").describe('e.g., renting facilities, equipment'),
    z.literal("interest").describe("Interest payment"),
    z.literal("financial expense").describe('Loan management, credit limits, FX losses, collection'),
    z.literal("other deductible expense").describe('Travel, vehicle costs, leasing, small items, accounting costs'),
    z.literal("other non-deductible expense"),
  ] as const
  const expenseSchema = z.object({
    taxCategory: z.union(expenseTaxCategories).describe("Category of the expense for Finnish business tax return form"),
  })
  messages.push({ role: 'user', content: `Answer with JSON using schema: ${JSON.stringify(z.toJSONSchema(expenseSchema))} Extract structured data from voucher` })
  const { output: expenseOutput } = await generateText({
    ...llmOptions,
    output: Output.object({ schema: expenseSchema }),
    messages: messages
  })
  return ({
    date: new Date(output.paymentDate),
    description: output.description,
    valueNoVATInCents: toCents(output.nonVATAmount),
    VATInCents: output.VAT === null ? null : toCents(output.VAT),
    businessTransactionType: 'expense',
    category: expenseOutput.taxCategory,
    currency: output.currency,
  })
}

function toCents(value: number) {
  return Math.round(Math.abs(value) * 100)
}

function createTransactionExtractionError(statusMessage: string) {
  return createError({
    status: 500,
    statusMessage,
  })
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown error'
}
