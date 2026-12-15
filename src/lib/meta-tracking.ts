// ApexFlow Cloud — Meta Pixel + Conversions API (CAPI) Dual Tracking Helper
// Supports automatic event_id deduplication between browser Pixel and server CAPI.

export type MetaEventName =
  | 'PageView'
  | 'ViewContent'
  | 'Lead'
  | 'InitiateCheckout'
  | 'AddPaymentInfo'
  | 'Subscribe'
  | 'Purchase'

export interface MetaEventPayload {
  content_name?: string
  content_category?: string
  currency?: string
  value?: number
  email?: string
  phone?: string
  order_id?: string
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void
  }
}

export function generateMetaEventId(prefix = 'apx'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Fires both browser Meta Pixel (if initialized) and server-side Meta CAPI
 * with the same event_id so Meta deduplicates them cleanly.
 */
export function trackMetaEvent(eventName: MetaEventName, payload: MetaEventPayload = {}) {
  if (typeof window === 'undefined') return
  const eventId = generateMetaEventId(eventName.toLowerCase())

  // 1. Browser Meta Pixel
  if (typeof window.fbq === 'function') {
    window.fbq(
      'track',
      eventName,
      {
        content_name: payload.content_name,
        content_category: payload.content_category,
        currency: payload.currency || 'PKR',
        value: payload.value ?? 0,
      },
      { eventID: eventId },
    )
  }

  // 2. Server-side Meta Conversions API (fire-and-forget)
  fetch('/api/meta-capi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      eventName,
      eventId,
      eventSourceUrl: window.location.href,
      ...payload,
    }),
    keepalive: true,
  }).catch(() => {
    // Non-blocking analytics
  })
}
