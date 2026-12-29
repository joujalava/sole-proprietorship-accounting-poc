import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { businessTransactions } from '../../shared/utils/businessTransactions'
import { categories } from '../../shared/utils/categories'

export const businesses = sqliteTable('businesses', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  businessId: text('business_id').notNull().unique(),
  purchases: text('business_purchases')
})

export const vouchers = sqliteTable('vouchers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  businessId: text('business_id')
    .notNull()
    .references(() => businesses.businessId, { onDelete: 'cascade' }),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  size: integer('size').notNull(),
  storageKey: text('storage_key').notNull().unique(),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`)
})

export const transactions = sqliteTable('transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  description: text('description'),
  businessId: text('business_id')
    .notNull()
    .references(() => businesses.businessId, { onDelete: 'cascade' }),
  voucher: integer('voucher')
    .notNull()
    .references(() => vouchers.id, { onDelete: 'cascade' }),
  businessTransactionType: text('business_transaction_type', { enum: businessTransactions }).notNull(),
  category: text('category', { enum: categories }).notNull(),
  valueNoVATInCents: integer('price_no_vat_in_cents').notNull(),
  VATInCents: integer('vat_in_cents'),
  currency: text('currency').notNull(),
  date: integer('date', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`)
})
