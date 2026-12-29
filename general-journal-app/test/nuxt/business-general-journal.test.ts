import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import GeneralJournalPage from '../../app/pages/business/[id]/journal.vue'

const { fetchMock, refreshMock, useLazyFetchMock, useRouteMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  refreshMock: vi.fn(),
  useLazyFetchMock: vi.fn(),
  useRouteMock: vi.fn(),
}))

mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('useLazyFetch', () => useLazyFetchMock)
mockNuxtImport('useRoute', () => useRouteMock)

const transaction = {
  id: 21,
  description: 'Office supplies',
  voucher: 'receipt.pdf',
  businessTransactionType: 'expense',
  category: 'other deductible expense',
  valueNoVATInCents: 12500,
  VATInCents: 3000,
  currency: 'EUR',
  date: '2026-01-15',
}

describe('general journal page', () => {
  let job: ReturnType<typeof ref>
  let pending: ReturnType<typeof ref>
  let error: ReturnType<typeof ref>

  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock.mockResolvedValue({ status: 'processing' })
    refreshMock.mockResolvedValue(undefined)
    useRouteMock.mockReturnValue({ params: { id: '1234567-8' } })
    job = ref({ status: 'completed', transactions: [transaction] })
    pending = ref(false)
    error = ref(null)
    useLazyFetchMock.mockReturnValue({ data: job, pending, error, refresh: refreshMock })
    vi.stubGlobal('URL', class extends URL {
      static override createObjectURL = vi.fn(() => 'blob:transactions.csv')
      static override revokeObjectURL = vi.fn()
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders completed transactions and the CSV download link', async () => {
    const page = await mountSuspended(GeneralJournalPage)

    expect(page.text()).toContain('Business 1234567-8')
    expect(page.text()).toContain('Office supplies')
    expect(page.text()).toContain('receipt.pdf')
    expect(page.find('a[download="transactions.csv"]').attributes('href')).toBe('blob:transactions.csv')
    expect(page.find('a[href="/business/1234567-8"]').exists()).toBe(true)
  })

  it('shows the processing state', async () => {
    job.value = { status: 'processing' }
    const page = await mountSuspended(GeneralJournalPage)

    expect(page.text()).toContain('Generating transactions from vouchers...')
    expect(page.text()).toContain('This may take a little while.')
  })

  it('shows the empty state when processing completed without transactions', async () => {
    job.value = { status: 'completed', transactions: [] }
    const page = await mountSuspended(GeneralJournalPage)

    expect(page.text()).toContain('No transactions yet')
  })

  it('shows a failure and retries transaction processing', async () => {
    job.value = { status: 'failed', error: 'Voucher could not be processed.' }
    const page = await mountSuspended(GeneralJournalPage)

    expect(page.text()).toContain('Could not load transactions')
    expect(page.find('button').text()).toContain('Retry')
    await page.get('button').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/business/1234567-8/journal', {
      query: { retry: 'true' },
    })
  })

  it('opens the editor with the selected transaction values', async () => {
    const page = await mountSuspended(GeneralJournalPage)
    await page.get('button[aria-label="Edit transaction"]').trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('Edit transaction')
    const description = document.querySelector<HTMLInputElement>('#transaction-edit-form input')
    expect(description).not.toBeNull()
    expect(description?.value).toBe('Office supplies')
  })
})
