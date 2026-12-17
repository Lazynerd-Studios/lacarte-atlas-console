import type { SupportTicketCategory, SupportCategoryOption } from '~/types/support'

/**
 * Support ticket categories from GET /support/categories (public, static
 * metadata in display order). Fetched once and shared across components;
 * label lookups fall back to title-casing the raw value until loaded.
 */
export function useSupportCategories() {
  const api = useApi()
  const categories = useState<SupportCategoryOption[]>('support-categories', () => [])
  const loading = useState('support-categories-loading', () => false)

  async function load(force = false) {
    if (loading.value || (categories.value.length && !force)) return
    loading.value = true
    const data = await api.get<SupportCategoryOption[]>('/support/categories', 'Failed to load ticket categories')
    if (Array.isArray(data)) categories.value = data
    loading.value = false
  }

  function categoryLabel(value: SupportTicketCategory | string): string {
    const match = categories.value.find(c => c.value === value)
    if (match) return match.label
    return value
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  return { categories, loading, load, categoryLabel }
}
