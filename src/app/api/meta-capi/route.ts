import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'

function sha256(value?: string): string | undefined {
  if (!value || !value.trim()) return undefined
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex')
}

export async function POST(req: NextRequest) {
  try {
    const pixelId = process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID
    const accessToken = process.env.META_CAPI_ACCESS_TOKEN

    if (!pixelId || !accessToken) {
      // Gracefully no-op until Meta CAPI credentials are configured in Vercel
      return NextResponse.json({ ok: true, skipped: true, reason: 'META_CAPI not configured' })
    }

    const body = await req.json()
    const {
      eventName = 'PageView',
      eventId,
      eventSourceUrl,
      content_name,
      content_category,
      currency = 'PKR',
      value = 0,
      email,
      phone,
      order_id,
    } = body

    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      undefined
    const userAgent = req.headers.get('user-agent') || undefined

    const userData: Record<string, unknown> = {
      client_ip_address: clientIp,
      client_user_agent: userAgent,
    }
    const hashedEmail = sha256(email)
    const hashedPhone = sha256(phone?.replace(/[^0-9]/g, ''))
    if (hashedEmail) userData.em = [hashedEmail]
    if (hashedPhone) userData.ph = [hashedPhone]

    const eventPayload = {
      data: [
        {
          event_name: eventName,
          event_time: Math.floor(Date.now() / 1000),
          event_id: eventId,
          action_source: 'website',
          event_source_url: eventSourceUrl || process.env.NEXT_PUBLIC_APP_URL || 'https://apexflowpk.vercel.app',
          user_data: userData,
          custom_data: {
            content_name,
            content_category,
            currency,
            value: Number(value) || 0,
            order_id,
          },
        },
      ],
      ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}),
    }

    const fbRes = await fetch(
      `https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${encodeURIComponent(accessToken)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(eventPayload),
      },
    )

    const result = await fbRes.json().catch(() => ({}))
    return NextResponse.json({ ok: fbRes.ok, result })
  } catch (error) {
    console.error('[Meta CAPI] Error:', error)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
