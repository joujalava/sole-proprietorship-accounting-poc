import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CreateBusinessPage from '../../app/pages/business/create.vue'

const { fetchMock, navigateToMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  navigateToMock: vi.fn(),
}))

mockNuxtImport('$fetch', () => fetchMock)
mockNuxtImport('navigateTo', () => navigateToMock)

describe('business creation page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock.mockResolvedValue({})
    navigateToMock.mockResolvedValue(undefined)
  })

  it('renders the business details and purchases fields', async () => {
    const page = await mountSuspended(CreateBusinessPage)

    expect(page.text()).toContain('Create a business')
    expect(page.text()).toContain('Business purchases')
    expect(page.find('input[autocomplete="organization"]').exists()).toBe(true)
    expect(page.find('input[autocomplete="off"]').exists()).toBe(true)
    expect(page.find('textarea').exists()).toBe(true)
  })

  it('validates the business ID before submitting', async () => {
    const page = await mountSuspended(CreateBusinessPage)
    await page.find('input[autocomplete="organization"]').setValue('Example Tmi')
    await page.find('input[autocomplete="off"]').setValue('invalid-id')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(page.text()).toContain('Enter a business ID in the format 1234567-8.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('creates the business and navigates to it', async () => {
    const page = await mountSuspended(CreateBusinessPage)
    await page.find('input[autocomplete="organization"]').setValue('Example Tmi')
    await page.find('input[autocomplete="off"]').setValue('1234567-8')
    await page.find('textarea').setValue('Furniture for resale')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/business/create', {
      method: 'POST',
      body: {
        name: 'Example Tmi',
        businessId: '1234567-8',
        purchases: 'Furniture for resale',
      },
    })
    expect(navigateToMock).toHaveBeenCalledWith('/business/1234567-8')
  })

  it('submits null purchases when the field is empty', async () => {
    const page = await mountSuspended(CreateBusinessPage)
    await page.find('input[autocomplete="organization"]').setValue('Example Tmi')
    await page.find('input[autocomplete="off"]').setValue('1234567-8')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/business/create', {
      method: 'POST',
      body: {
        name: 'Example Tmi',
        businessId: '1234567-8',
        purchases: null,
      },
    })
  })

  it('shows an error when business creation fails', async () => {
    fetchMock.mockRejectedValue({
      data: { statusMessage: 'A business with this business ID already exists.' },
    })
    const page = await mountSuspended(CreateBusinessPage)
    await page.find('input[autocomplete="organization"]').setValue('Example Tmi')
    await page.find('input[autocomplete="off"]').setValue('1234567-8')
    await page.find('textarea').setValue('Furniture for resale')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(page.text()).toContain('Could not create business')
    expect(page.text()).toContain('A business with this business ID already exists.')
    expect(navigateToMock).not.toHaveBeenCalled()
  })
})
