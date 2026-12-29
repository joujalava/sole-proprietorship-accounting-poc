<template>
  <main class="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
    <ULink to="/" class="inline-flex items-center gap-2 text-sm font-medium">
      <UIcon name="i-lucide-arrow-left" class="size-4" />
      Back to business lookup
    </ULink>
    <header class="space-y-3">
      <UBadge color="neutral" variant="subtle">
        Business {{ businessId }}
      </UBadge>
      <h1 class="text-3xl font-semibold tracking-tight text-highlighted sm:text-4xl">
        Vouchers
      </h1>
      <p class="max-w-2xl text-base leading-7 text-muted">
        Upload receipts, bills, and bank statements for this business.
      </p>
    </header>

    <UCard>
      <div class="mb-5 space-y-1">
        <h2 class="text-lg font-semibold text-highlighted">Upload vouchers</h2>
        <p class="text-sm leading-6 text-muted">
          Select PDF or image files up to 10 MB each.
        </p>
      </div>

      <UForm ref="formRef" :schema="schema" :state="formState"
        class="grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end" @submit="uploadVouchers">
        <UFormField name="vouchers">
          <UFileUpload v-model="formState.vouchers" label="Receipts, bills, and bank statements" :file-image="false"
            layout="list" multiple description="PDF and image files only"
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" />
        </UFormField>
        <UButton type="submit" class="w-full justify-center md:w-auto" :loading="isUploading" :disabled="isUploading">
          Upload
        </UButton>
      </UForm>

      <UAlert v-if="uploadError" class="mt-5" color="error" title="Upload failed" :description="uploadError" />
    </UCard>

    <section class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-xl font-semibold tracking-tight text-highlighted">
          Uploaded vouchers
        </h2>
        <UBadge v-if="vouchers" color="neutral" variant="subtle">
          {{ vouchers.length }}
        </UBadge>
      </div>

      <p v-if="vouchersPending" class="py-4 text-sm text-muted">
        Loading vouchers…
      </p>
      <UAlert v-else-if="vouchersError" color="error" title="Could not load vouchers"
        :description="vouchersError.message" />
      <div v-else-if="vouchers && vouchers.length === 0"
        class="rounded-xl border border-dashed border-default bg-elevated px-6 py-10 text-center">
        <p class="font-medium text-highlighted">No vouchers yet</p>
        <p class="mt-1 text-sm text-muted">
          Uploaded vouchers will appear here.
        </p>
      </div>

      <div v-else class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default">
        <article v-for="voucher in vouchers" :key="voucher.id"
          class="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div class="min-w-0">
            <p class="truncate font-medium text-highlighted">
              {{ voucher.originalName }}
            </p>
            <p class="mt-1 text-sm text-muted">
              {{ formatFileSize(voucher.size) }} ·
              {{ formatDate(voucher.updatedAt) }}
            </p>
          </div>
          <div class="flex shrink-0 flex-wrap gap-2">
            <UButton :to="voucherUrl(voucher.id)" target="_blank" variant="outline" color="neutral">
              View
            </UButton>
            <UButton color="error" variant="ghost" :loading="deletingVoucherId === voucher.id"
              @click="deleteVoucher(voucher.id)">
              Delete
            </UButton>
          </div>
        </article>
      </div>
    </section>

    <footer class="border-t border-default pt-6">
      <ULink :to="`/business/${businessId}/journal`" class="font-medium">
        View general journal
      </ULink>
    </footer>
  </main>
</template>
<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { FetchError } from 'ofetch'
import * as z from 'zod'

interface VoucherMetadata {
  id: number
  originalName: string
  mimeType: string
  size: number
  updatedAt: string
}

const route = useRoute()
const businessId = String(route.params.id)
const isUploading = ref(false)
const uploadError = ref('')
const deletingVoucherId = ref<number | null>(null)

const {
  data: vouchers,
  pending: vouchersPending,
  error: vouchersError,
  refresh: refreshVouchers,
} = await useFetch<VoucherMetadata[]>(`/api/business/${businessId}/vouchers`)

const voucherUrl = (voucherId: number) =>
  `/api/business/${businessId}/vouchers/${voucherId}`

const schema = z.object({
  vouchers: z.array(
    z.file('Invalid file')
      .check(z.mime(
        ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
        'Only PDF or image files are allowed',
      ))
      .check(z.maxSize(1024 * 1024 * 10, 'Each file must be under 10 MB')),
    'Please select at least one file',
  ).min(1, 'At least 1 file is required'),
})

type Schema = z.infer<typeof schema>

const getDefaults = () => ({ vouchers: [] as File[] })
const formState = reactive(getDefaults())
const formRef = useTemplateRef('formRef')

function handleReset() {
  Object.assign(formState, getDefaults())
  formRef.value?.clear()
}

async function uploadVouchers(event: FormSubmitEvent<Schema>) {
  event.preventDefault()
  isUploading.value = true
  uploadError.value = ''

  try {
    for (const file of event.data.vouchers) {
      const form = new FormData()
      form.append('file', file)

      await $fetch(`/api/business/${businessId}/vouchers`, {
        method: 'POST',
        body: form,
      })
    }
    await refreshVouchers()
  } catch (error) {
    uploadError.value = getErrorMessage(error)
  } finally {
    handleReset()
    isUploading.value = false
  }
}

async function deleteVoucher(voucherId: number) {
  deletingVoucherId.value = voucherId

  try {
    await $fetch(voucherUrl(voucherId), { method: 'DELETE' })
    await refreshVouchers()
  } catch (error) {
    uploadError.value = getErrorMessage(error)
  } finally {
    deletingVoucherId.value = null
  }
}

function getErrorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'data' in error) {
    const fetchError = error as FetchError<{ statusMessage?: string }>
    return fetchError.data?.statusMessage ?? 'An unexpected error occurred.'
  }

  return error instanceof Error ? error.message : 'An unexpected error occurred.'
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}
</script>