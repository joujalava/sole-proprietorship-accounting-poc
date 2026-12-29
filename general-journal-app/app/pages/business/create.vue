<template>
  <main class="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
    <ULink to="/" class="inline-flex items-center gap-2 text-sm font-medium">
      <UIcon name="i-lucide-arrow-left" class="size-4" />
      Back to business lookup
    </ULink>

    <header class="space-y-3">
      <h1 class="text-3xl font-semibold tracking-tight text-highlighted sm:text-4xl">
        Create a business
      </h1>
      <p class="max-w-2xl text-base leading-7 text-muted">
        Add your business details to start managing its vouchers and transactions.
      </p>
    </header>

    <UCard>
      <UForm :schema="schema" :state="state" class="space-y-6" :validate-on="['input', 'change']"
        @submit="createBusiness">
        <div class="grid gap-5 sm:grid-cols-2">
          <UFormField name="name" label="Business name" description="Enter the registered name of the business."
            required>
            <UInput v-model="state.name" class="w-full" placeholder="Example Tmi" autocomplete="organization"
              autofocus />
          </UFormField>

          <UFormField name="businessId" label="Business ID" description="Business ID in the format 1234567-8." required>
            <UInput v-model="state.businessId" class="w-full" placeholder="1234567-8" autocomplete="off"
              inputmode="numeric" />
          </UFormField>
        </div>

        <UFormField
          name="purchases"
          label="Business purchases"
          description="Optionally describe the goods or services the business buys for resale."
        >
          <UTextarea
            v-model="state.purchases"
            class="w-full"
            :rows="3"
          />
        </UFormField>

        <UAlert v-if="createError" color="error" title="Could not create business" :description="createError" />

        <div class="flex flex-col-reverse gap-3 border-t border-default pt-5 sm:flex-row sm:justify-end">
          <UButton to="/" color="neutral" variant="outline" class="justify-center">
            Cancel
          </UButton>
          <UButton type="submit" class="justify-center" :loading="isSubmitting" :disabled="isSubmitting">
            Create business
          </UButton>
        </div>
      </UForm>
    </UCard>
  </main>
</template>

<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { FetchError } from 'ofetch'
import * as z from 'zod'
import { businessIdPattern } from '~~/shared/utils/regExPatterns'

const schema = z.object({
  name: z.string().check(z.minLength(1, 'Enter a business name.')).trim(),
  businessId: z.string().regex(businessIdPattern, 'Enter a business ID in the format 1234567-8.'),
  purchases: z.string().trim().transform(value => value || null),
})

type Schema = z.output<typeof schema>
type FormState = z.input<typeof schema>

const state = reactive<FormState>({
  name: '',
  businessId: '',
  purchases: '',
})
const isSubmitting = ref(false)
const createError = ref('')

async function createBusiness(event: FormSubmitEvent<Schema>) {
  isSubmitting.value = true
  createError.value = ''

  try {
    await $fetch('/api/business/create', {
      method: 'POST',
      body: event.data,
    })

    await navigateTo(`/business/${event.data.businessId}`)
  } catch (error) {
    if (error && typeof error === 'object' && 'data' in error) {
      const fetchError = error as FetchError<{ statusMessage?: string }>
      createError.value = fetchError.data?.statusMessage ?? 'An unexpected error occurred.'
    } else {
      createError.value = error instanceof Error ? error.message : 'An unexpected error occurred.'
    }
  } finally {
    isSubmitting.value = false
  }
}
</script>
