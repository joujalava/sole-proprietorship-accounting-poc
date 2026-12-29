import { and, eq } from 'drizzle-orm'
import { blob } from 'hub:blob'
import { db } from 'hub:db'
import { businesses, vouchers } from 'hub:db:schema'
import {
  allowedVoucherMimeTypes,
  createStorageKey,
  getBusinessId,
  maxVoucherSize,
} from '~~/server/utils/vouchers'

export default defineEventHandler(async (event) => {
  const businessId = getBusinessId(event)
  const business = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.businessId, businessId))

  if (business.length === 0) {
    throw createError({
      status: 404,
      statusMessage: 'Business not found',
    })
  }

  const form = await readMultipartFormData(event)
  const file = form?.find(part => part.name === 'file')

  if (!file?.filename || !file.data.length) {
    throw createError({
      status: 400,
      statusMessage: 'A non-empty file is required',
    })
  }

  if (!file.type || !allowedVoucherMimeTypes.has(file.type)) {
    throw createError({
      status: 400,
      statusMessage: 'Unsupported file type',
    })
  }

  if (file.data.length > maxVoucherSize) {
    throw createError({
      status: 413,
      statusMessage: 'File exceeds the 10 MB limit',
    })
  }

  const [existingVoucher] = await db
    .select({
      id: vouchers.id,
      storageKey: vouchers.storageKey,
    })
    .from(vouchers)
    .where(
      and(
        eq(vouchers.businessId, businessId),
        eq(vouchers.originalName, file.filename),
      ),
    )

  const storageKey = createStorageKey(businessId, file.filename)
  try {
    await blob.put(storageKey, file.data, {
      contentType: file.type,
      contentLength: String(file.data.length),
      customMetadata: {
        originalName: file.filename,
      },
    })
  } catch (error) {
    await blob.delete(storageKey)
    throw error
  }

  let voucherRows
  try {
    voucherRows = existingVoucher
      ? await db
          .update(vouchers)
          .set({
            originalName: file.filename,
            mimeType: file.type,
            size: file.data.length,
            storageKey,
            updatedAt: new Date(),
          })
          .where(eq(vouchers.id, existingVoucher.id))
          .returning({
            id: vouchers.id,
            originalName: vouchers.originalName,
            mimeType: vouchers.mimeType,
            size: vouchers.size,
            updatedAt: vouchers.updatedAt,
          })
      : await db
          .insert(vouchers)
          .values({
            businessId,
            originalName: file.filename,
            mimeType: file.type,
            size: file.data.length,
            storageKey,
          })
          .returning({
            id: vouchers.id,
            originalName: vouchers.originalName,
            mimeType: vouchers.mimeType,
            size: vouchers.size,
            updatedAt: vouchers.updatedAt,
          })
  } catch (error) {
    await blob.delete(storageKey)
    throw error
  }

  const [voucher] = voucherRows
  if (!voucher) {
    await blob.delete(storageKey)
    throw createError({
      status: 500,
      statusMessage: 'Could not save voucher',
    })
  }

  if (existingVoucher) {
    await blob.delete(existingVoucher.storageKey)
  }

  return voucher
})
