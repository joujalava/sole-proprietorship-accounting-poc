import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BusinessVouchersPage from '../../app/pages/business/[id]/index.vue'

const { fetchMock, refreshMock, useFetchMock, useRouteMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  refreshMock: vi.fn(),
  useFetchMock: vi.fn(),
  useRouteMock: vi.fn(),
}))

mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('useFetch', () => useFetchMock)
mockNuxtImport('useRoute', () => useRouteMock)

describe('business vouchers page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock.mockResolvedValue({})
    refreshMock.mockResolvedValue(undefined)
    useRouteMock.mockReturnValue({ params: { id: '1234567-8' } })
    useFetchMock.mockReturnValue({
      data: ref([
        {
          id: 12,
          originalName: 'receipt.png',
          mimeType: 'image/png',
          size: 2048,
          updatedAt: '2026-01-15T12:00:00.000Z',
        },
      ]),
      pending: ref(false),
      error: ref(null),
      refresh: refreshMock,
    })
  })

  it('renders image upload options and existing vouchers', async () => {
    const page = await mountSuspended(BusinessVouchersPage)

    expect(page.text()).toContain('Business 1234567-8')
    expect(page.text()).toContain('PDF or image files')
    expect(page.get('input[type="file"]').attributes('accept')).toContain('image/png')
    expect(page.text()).toContain('receipt.png')
    expect(page.find('a[href="/api/business/1234567-8/vouchers/12"]').exists()).toBe(true)
    expect(page.find('a[href="/business/1234567-8/journal"]').exists()).toBe(true)
  })

  it('shows an empty state when there are no vouchers', async () => {
    useFetchMock.mockReturnValue({
      data: ref([]),
      pending: ref(false),
      error: ref(null),
      refresh: refreshMock,
    })
    const page = await mountSuspended(BusinessVouchersPage)

    expect(page.text()).toContain('No vouchers yet')
  })

  it('uploads an image voucher and refreshes the list', async () => {
    const page = await mountSuspended(BusinessVouchersPage)
    const image = new File(['image bytes'], 'receipt.webp', { type: 'image/webp' })
    const fileInput = page.get('input[type="file"]')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [image] })
    await fileInput.trigger('change')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, options] = fetchMock.mock.calls[0] as [string, { method: string, body: FormData }]
    expect(url).toBe('/api/business/1234567-8/vouchers')
    expect(options.method).toBe('POST')
    expect(options.body.get('file')).toMatchObject({
      name: 'receipt.webp',
      type: 'image/webp',
    })
    expect(refreshMock).toHaveBeenCalledOnce()
  })

  it('displays upload errors', async () => {
    fetchMock.mockRejectedValue({
      data: { statusMessage: 'Unsupported file type' },
    })
    const page = await mountSuspended(BusinessVouchersPage)
    const pdf = new File(['pdf bytes'], 'receipt.pdf', { type: 'application/pdf' })
    const fileInput = page.get('input[type="file"]')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [pdf] })
    await fileInput.trigger('change')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(page.text()).toContain('Upload failed')
    expect(page.text()).toContain('Unsupported file type')
    expect(refreshMock).not.toHaveBeenCalled()
  })

  it('deletes a voucher and refreshes the list', async () => {
    const page = await mountSuspended(BusinessVouchersPage)
    const deleteButton = page.get('article button')
    await deleteButton.trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/business/1234567-8/vouchers/12',
      { method: 'DELETE' },
    )
    expect(refreshMock).toHaveBeenCalledOnce()
  })
})
