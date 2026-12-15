import { NextRequest, NextResponse } from 'next/server'
import { withRetry } from '@/lib/db'
import { requirePermission } from '@/lib/api-helpers'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// GET /api/admin/system/readiness — Live production diagnostics for Payments, DB & Meta CAPI
export async function GET(request: NextRequest) {
  try {
    const auth = await requirePermission(request, 'system')
    if (!auth.ok) return auth.response

    const start = Date.now()
    const [erpCount, clientCount, pendingOrders, activeSubs, activeLicenses] = await Promise.all([
      withRetry((tx) => tx.erpSystem.count()),
      withRetry((tx) => tx.client.count()),
      withRetry((tx) => tx.order.count({ where: { paymentStatus: 'pending' } })),
      withRetry((tx) => tx.subscription.count({ where: { status: 'active' } })),
      withRetry((tx) => tx.license.count({ where: { status: 'active' } })),
    ])
    const dbLatencyMs = Date.now() - start

    const stripeKey = process.env.STRIPE_SECRET_KEY || ''
    const stripeMode = stripeKey.startsWith('sk_live_')
      ? 'live'
      : stripeKey.startsWith('sk_test_')
      ? 'test'
      : 'sandbox'

    const safepayConfigured = (process.env.SAFEPAY_API_KEY || '').length > 10
    const metaPixelId = process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID || ''
    const metaCapiConfigured = Boolean(metaPixelId && process.env.META_CAPI_ACCESS_TOKEN)

    return NextResponse.json({
      success: true,
      data: {
        database: { status: 'connected', latencyMs: dbLatencyMs },
        payments: {
          stripeMode,
          stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
          safepayConfigured,
          safepayEnv: process.env.SAFEPAY_ENV || 'sandbox',
        },
        marketing: {
          metaPixelConfigured: Boolean(metaPixelId),
          metaPixelIdMasked: metaPixelId ? `${metaPixelId.slice(0, 4)}••••${metaPixelId.slice(-3)}` : null,
          metaCapiConfigured,
          whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '923074903277',
          appUrl: process.env.NEXT_PUBLIC_APP_URL || 'https://apexflowpk.vercel.app',
        },
        metrics: {
          erpCount,
          clientCount,
          pendingOrders,
          activeSubs,
          activeLicenses,
        },
      },
    })
  } catch (error) {
    console.error('[System Readiness] Error:', error)
    return NextResponse.json({ success: false, message: 'Failed to load diagnostics' }, { status: 500 })
  }
}

// POST /api/admin/system/readiness — Send a live test event to Meta CAPI
export async function POST(request: NextRequest) {
  try {
    const auth = await requirePermission(request, 'system')
    if (!auth.ok) return auth.response

    const pixelId = process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID
    const accessToken = process.env.META_CAPI_ACCESS_TOKEN
    if (!pixelId || !accessToken) {
      return NextResponse.json(
        { success: false, message: 'Set META_PIXEL_ID and META_CAPI_ACCESS_TOKEN in Vercel Environment Variables first.' },
        { status: 400 },
      )
    }

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: [
            {
              event_name: 'Lead',
              event_time: Math.floor(Date.now() / 1000),
              event_id: `admin_test_${Date.now()}`,
              action_source: 'website',
              event_source_url: process.env.NEXT_PUBLIC_APP_URL || 'https://apexflowpk.vercel.app',
              custom_data: { content_name: 'Admin CAPI Health Check' },
            },
          ],
          ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}),
        }),
      },
    )
    const json = await res.json().catch(() => ({}))
    return NextResponse.json({ success: res.ok, result: json })
  } catch (error) {
    console.error('[System Readiness CAPI Test] Error:', error)
    return NextResponse.json({ success: false, message: 'Meta CAPI test failed' }, { status: 500 })
  }
}
