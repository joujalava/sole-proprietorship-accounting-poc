import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BusinessLookupPage from '../../app/pages/index.vue'

const { fetchMock, navigateToMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  navigateToMock: vi.fn(),
}))

mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('navigateTo', () => navigateToMock)

describe('business lookup page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock.mockResolvedValue({})
    navigateToMock.mockResolvedValue(undefined)
  })

  it('renders the business ID lookup and create-business link', async () => {
    const page = await mountSuspended(BusinessLookupPage)

    expect(page.text()).toContain('Select business')
    expect(page.find('input[placeholder="1234567-8"]').exists()).toBe(true)
    expect(page.text()).toContain('Find business')
    expect(page.find('a[href="/business/create"]').exists()).toBe(true)
  })

  it('rejects an invalid business ID without looking up a business', async () => {
    const page = await mountSuspended(BusinessLookupPage)
    await page.get('input[placeholder="1234567-8"]').setValue('invalid-id')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(page.text()).toContain('Enter a business ID in the format 1234567-8.')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('looks up the business and navigates to it', async () => {
    const page = await mountSuspended(BusinessLookupPage)
    await page.get('input[placeholder="1234567-8"]').setValue('1234567-8')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/business/1234567-8')
    expect(navigateToMock).toHaveBeenCalledWith('/business/1234567-8')
  })

  it('shows a message when no business is found', async () => {
    fetchMock.mockRejectedValue({
      data: { statusMessage: 'Not found' },
    })
    const page = await mountSuspended(BusinessLookupPage)
    await page.get('input[placeholder="1234567-8"]').setValue('1234567-8')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(page.text()).toContain('Could not find business')
    expect(page.text()).toContain('No business was found with that business ID.')
    expect(navigateToMock).not.toHaveBeenCalled()
  })
})
