<template>
  <main class="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
    <ULink :to="`/business/${businessId}`" class="inline-flex items-center gap-2 text-sm font-medium">
      <UIcon name="i-lucide-arrow-left" class="size-4" />
      Back to business vouchers
    </ULink>

    <header class="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div class="space-y-3">
        <UBadge color="neutral" variant="subtle">
          Business {{ businessId }}
        </UBadge>
        <div class="space-y-2">
          <h1 class="text-3xl font-semibold tracking-tight text-highlighted sm:text-4xl">
            Transactions
          </h1>
          <p class="max-w-2xl text-base leading-7 text-muted">
            Review and edit transaction records generated from uploaded vouchers.
          </p>
        </div>
      </div>
      <UButton v-if="downloadUrl" :href="downloadUrl" download="transactions.csv" variant="outline" color="neutral"
        icon="i-lucide-download" class="shrink-0">
        Download CSV
      </UButton>
    </header>

    <section aria-live="polite">
      <UCard v-if="pending || job?.status === 'processing'">
        <div class="flex items-start gap-4">
          <UIcon name="i-lucide-loader-circle" class="mt-0.5 size-5 animate-spin text-primary" />
          <div class="space-y-1">
            <p class="font-medium text-highlighted">
              {{ pending ? 'Loading transactions...' : 'Generating transactions from vouchers...' }}
            </p>
            <p v-if="job?.status === 'processing'" class="text-sm leading-6 text-muted">
              This may take a little while. The page will update when processing is complete.
            </p>
          </div>
        </div>
      </UCard>

      <div v-else-if="error || retryError || job?.status === 'failed'" class="space-y-4">
        <UAlert color="error" title="Could not load transactions"
          :description="error?.message ?? retryError ?? (job?.status === 'failed' ? job.error : '')" />
        <UButton v-if="job?.status === 'failed'" @click="retry">
          Retry
        </UButton>
      </div>

      <div v-else-if="job?.status === 'completed' && (transactions?.length || 0) === 0"
        class="rounded-xl border border-dashed border-default bg-elevated px-6 py-10 text-center">
        <UIcon name="i-lucide-receipt-text" class="mx-auto size-8 text-muted" />
        <p class="mt-3 font-medium text-highlighted">No transactions yet</p>
        <p class="mt-1 text-sm leading-6 text-muted">
          Transactions will appear here after vouchers have been processed.
        </p>
      </div>

      <div v-else-if="job?.status === 'completed'" class="overflow-hidden rounded-xl border border-default bg-default">
        <div class="overflow-x-auto">
          <UTable :data="transactions" :columns="columns">
            <template #actions-cell="{ row }">
              <UButton color="neutral" variant="ghost" icon="i-lucide-pencil" aria-label="Edit transaction"
                @click="openTransactionEditor(row.original)">
                Edit
              </UButton>
            </template>
          </UTable>
        </div>
      </div>
    </section>

    <UModal v-model:open="isEditModalOpen" title="Edit transaction" description="Update the transaction details below.">
      <template #body>
        <UForm id="transaction-edit-form" :schema="editSchema" :state="editState" class="space-y-5"
          @submit="saveTransaction">
          <UFormField name="description" label="Description" required>
            <UInput v-model="editState.description" class="w-full" />
          </UFormField>

          <div class="grid gap-5 sm:grid-cols-2">
            <UFormField name="businessTransactionType" label="Business transaction type" required>
              <USelect v-model="editState.businessTransactionType" :items="Array.from(businessTransactions)" class="w-full" />
            </UFormField>
            <UFormField name="category" label="Category" required>
              <USelect v-model="editState.category" :items="Array.from(categories)" class="w-full" />
            </UFormField>
            <UFormField name="date" label="Date" required>
              <UInput v-model="editState.date" type="date" class="w-full" />
            </UFormField>
            <UFormField name="valueNoVAT" label="Value (0% VAT)" required>
              <UInput v-model="editState.valueNoVAT" type="number" step="0.01" class="w-full" />
            </UFormField>
            <UFormField name="VAT" label="VAT">
              <UInput v-model="editState.VAT" type="number" step="0.01" class="w-full" />
            </UFormField>
            <UFormField name="currency" label="Currency code" required>
              <UInput v-model="editState.currency" maxlength="3" class="w-full" />
            </UFormField>
          </div>

          <UAlert v-if="editError" color="error" title="Could not save transaction" :description="editError" />
        </UForm>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-3">
          <UButton color="neutral" variant="outline" :disabled="isSaving" @click="isEditModalOpen = false">
            Cancel
          </UButton>
          <UButton type="submit" form="transaction-edit-form" :loading="isSaving" :disabled="isSaving">
            Save changes
          </UButton>
        </div>
      </template>
    </UModal>
  </main>
</template>

<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { FetchError } from 'ofetch'
import type { Category } from '~~/shared/types/category'
import { useIntervalFn } from '@vueuse/core'
import * as z from 'zod'
import { businessTransactions } from '~~/shared/utils/businessTransactions'
import { categories } from '~~/shared/utils/categories'
import { stringify } from 'csv/browser/esm/sync'

type BusinessTransactionType = typeof businessTransactions[number]

interface Transaction {
  id: number
  description: string
  voucher: string
  businessTransactionType: BusinessTransactionType
  category: Category
  valueNoVATInCents: number
  VATInCents: number | null
  currency: string
  date: string
}

type TransactionJobResponse =
  | { status: 'processing' }
  | { status: 'completed', transactions: Transaction[] }
  | { status: 'failed', error: string }

interface DisplayTransaction {
  id: number
  description: string
  voucher: string
  'business transaction type': BusinessTransactionType
  category: Category
  'value (0% VAT)': number
  VAT: number | string
  currency: string
  date: string
}

const route = useRoute()
const businessId = String(route.params.id)
const endpoint = `/api/business/${businessId}/journal`
const retryError = ref('')
const isEditModalOpen = ref(false)
const isSaving = ref(false)
const editError = ref('')
const editingTransaction = ref<DisplayTransaction | null>(null)

const amountSchema = z.number().positive().multipleOf(0.01, {
  message: "Enter an amount with up to two decimal places",
}).refine(value => Number.isSafeInteger(Math.round(Number(value) * 100)), 'Amount is too large.')
const optionalAmountSchema = z.number().positive().multipleOf(0.01, {
  message: "Enter an amount with up to two decimal places",
}).refine(value => Number.isSafeInteger(Math.round(Number(value) * 100)), 'Amount is too large.').nullable()

const editSchema = z.object({
  description: z.string().trim().min(1, 'Enter a description.').max(500),
  businessTransactionType: z.enum(businessTransactions),
  category: z.enum(categories),
  valueNoVAT: amountSchema,
  VAT: optionalAmountSchema,
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/, 'Enter a three-letter currency code.')
    .transform(value => value.toUpperCase()),
  date: z.iso.date(),
})

type EditSchema = z.infer<typeof editSchema>

const editState = reactive<EditSchema>({
  description: '',
  businessTransactionType: businessTransactions[0],
  category: categories[0],
  valueNoVAT: 0,
  VAT: null,
  currency: '',
  date: '',
})

const columns = [
  { accessorKey: 'description', header: 'Description' },
  { accessorKey: 'business transaction type', header: 'Business transaction type' },
  { accessorKey: 'category', header: 'Category' },
  { accessorKey: 'value (0% VAT)', header: 'Value (0% VAT)' },
  { accessorKey: 'VAT', header: 'VAT' },
  { accessorKey: 'currency', header: 'Currency' },
  { accessorKey: 'date', header: 'Date' },
  { accessorKey: 'voucher', header: 'Voucher' },
  { id: 'actions', header: 'Actions' },
]

const {
  data: job,
  pending,
  error,
  refresh,
} = await useLazyFetch<TransactionJobResponse>(endpoint)

const { pause, resume } = useIntervalFn(() => {
  refresh()
}, 5000)

watch(job, (currentJob) => {
  if (currentJob?.status !== 'processing') {
    pause()
  }
}, { immediate: true })

async function retry() {
  retryError.value = ''
  try {
    job.value = await $fetch<TransactionJobResponse>(endpoint, {
      query: { retry: 'true' },
    })
    resume()
  } catch (error) {
    retryError.value = error instanceof Error ? error.message : 'Could not retry transaction processing'
  }
}

const transactions = computed<DisplayTransaction[] | undefined>(() => job.value?.status === 'completed' ? job.value.transactions.map(transaction => ({
  id: transaction.id,
  description: transaction.description,
  voucher: transaction.voucher,
  'business transaction type': transaction.businessTransactionType,
  category: transaction.category,
  date: transaction.date,
  currency: transaction.currency,
  VAT: transaction.VATInCents ? transaction.VATInCents / 100 : '-',
  'value (0% VAT)': transaction.valueNoVATInCents / 100,
})) : undefined)


const downloadUrl = ref('')
let activeDownloadUrl = ''

function updateDownloadUrl(value: DisplayTransaction[] | null | undefined) {
  console.log(value)
  if (activeDownloadUrl) URL.revokeObjectURL(activeDownloadUrl)
  activeDownloadUrl = value === undefined || value === null
    ? ''
    : URL.createObjectURL(new Blob([stringify(value, { header: true })], { type: 'text/csv;charset=utf-8' }))
  downloadUrl.value = activeDownloadUrl
}

watch(transactions, updateDownloadUrl)
onMounted(() => updateDownloadUrl(transactions.value))
onBeforeUnmount(() => {
  if (activeDownloadUrl) URL.revokeObjectURL(activeDownloadUrl)
})

function openTransactionEditor(transaction: DisplayTransaction) {
  editingTransaction.value = transaction
  Object.assign(editState, {
    description: transaction.description,
    businessTransactionType: transaction['business transaction type'],
    category: transaction.category,
    valueNoVAT: transaction['value (0% VAT)'],
    VAT: transaction.VAT === null ? '' : transaction.VAT,
    currency: transaction.currency,
    date: transaction.date,
  })
  editError.value = ''
  isEditModalOpen.value = true
}

async function saveTransaction(event: FormSubmitEvent<EditSchema>) {
  const transaction = editingTransaction.value
  if (!transaction) return

  isSaving.value = true
  editError.value = ''

  try {
    await $fetch(`${endpoint}/${transaction.id}`, {
      method: 'PATCH',
      body: {
        description: event.data.description,
        businessTransactionType: event.data.businessTransactionType,
        category: event.data.category,
        valueNoVATInCents: toCents(event.data.valueNoVAT),
        VATInCents: event.data.VAT === null ? null : toCents(event.data.VAT),
        currency: event.data.currency,
        date: event.data.date,
      },
    })
    isEditModalOpen.value = false
    await refresh()
  } catch (error) {
    editError.value = getErrorMessage(error)
  } finally {
    isSaving.value = false
  }
}

function toCents(value: number) {
  return Math.round(value * 100)
}

function getErrorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'data' in error) {
    const fetchError = error as FetchError<{ statusMessage?: string }>
    return fetchError.data?.statusMessage ?? 'An unexpected error occurred.'
  }

  return error instanceof Error ? error.message : 'An unexpected error occurred.'
}

</script>
