<template>
  <main class="mx-auto max-w-xl px-4 py-12 sm:px-6 sm:py-20">
    <UCard>
      <template #header>
        <div class="space-y-3">
          <div class="space-y-2">
            <h1 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
              Select business
            </h1>
          </div>
        </div>
      </template>

      <UForm :schema="schema" :state="state" class="space-y-5" @submit="onSubmit">
        <UFormField
          name="businessId"
          label="Business ID"
          required
        >
          <UInput
            v-model="state.businessId"
            class="w-full"
            placeholder="1234567-8"
            autocomplete="off"
            inputmode="numeric"
          />
        </UFormField>

        <UAlert
          v-if="lookupError"
          color="error"
          title="Could not find business"
          :description="lookupError"
        />

        <UButton
          type="submit"
          class="w-full justify-center"
          :loading="isSubmitting"
          :disabled="isSubmitting"
        >
          Find business
        </UButton>
      </UForm>

      <template #footer>
        <p class="text-sm text-muted">
          <ULink to="/business/create" class="font-medium">
            Create a new business
          </ULink>
        </p>
      </template>
    </UCard>
  </main>
</template>
<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import type { FetchError } from 'ofetch'
import { navigateTo } from 'nuxt/app'
import { businessIdPattern } from '~~/shared/utils/regExPatterns'

const schema = z.object({
  businessId: z.string().check(z.regex(businessIdPattern, 'Enter a business ID in the format 1234567-8.')).trim()
})
type Schema = z.infer<typeof schema>

const state = reactive<Schema>({
  businessId: '',
})
const isSubmitting = ref(false)
const lookupError = ref('')

async function onSubmit(event: FormSubmitEvent<Schema>) {
  isSubmitting.value = true
  lookupError.value = ''

  try {
    await $fetch(`/api/business/${encodeURIComponent(event.data.businessId)}`)
    await navigateTo(`/business/${event.data.businessId}`)
  } catch (error) {
    lookupError.value = getErrorMessage(error)
  } finally {
    isSubmitting.value = false
  }
}

function getErrorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'data' in error) {
    const fetchError = error as FetchError<{ statusMessage?: string }>

    if (fetchError.data?.statusMessage === 'Not found') {
      return 'No business was found with that business ID.'
    }

    return fetchError.data?.statusMessage ?? 'An unexpected error occurred.'
  }

  return error instanceof Error ? error.message : 'An unexpected error occurred.'
}
</script>