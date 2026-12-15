import { NextRequest, NextResponse } from 'next/server'
import { withRetry } from '@/lib/db'
import { requirePermission } from '@/lib/api-helpers'
import crypto from 'crypto'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function generateKey(prefix: string, segments = 2, segLen = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const parts: string[] = []
  for (let p = 0; p < segments; p++) {
    let seg = ''
    for (let i = 0; i < segLen; i++) {
      seg += chars[Math.floor(Math.random() * chars.length)]
    }
    parts.push(seg)
  }
  return `${prefix}-${parts.join('-')}`
}

async function fireMetaPurchaseCapi(params: {
  orderNumber: string
  erpName: string
  amount: number
  currency: string
  email: string
  phone?: string | null
}) {
  const pixelId = process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_META_PIXEL_ID
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN
  if (!pixelId || !accessToken) return

  const hash = (v?: string | null) =>
    v && v.trim() ? crypto.createHash('sha256').update(v.trim().toLowerCase()).digest('hex') : undefined

  const userData: Record<string, unknown> = {}
  const em = hash(params.email)
  const ph = hash(params.phone?.replace(/[^0-9]/g, ''))
  if (em) userData.em = [em]
  if (ph) userData.ph = [ph]

  await fetch(
    `https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${encodeURIComponent(accessToken)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          {
            event_name: 'Purchase',
            event_time: Math.floor(Date.now() / 1000),
            event_id: `purchase_${params.orderNumber}`,
            action_source: 'website',
            event_source_url: process.env.NEXT_PUBLIC_APP_URL || 'https://apexflowpk.vercel.app',
            user_data: userData,
            custom_data: {
              content_name: params.erpName,
              currency: params.currency || 'PKR',
              value: Number(params.amount) || 0,
              order_id: params.orderNumber,
            },
          },
        ],
      }),
    },
  ).catch(() => {})
}

// POST /api/admin/orders/[id]/approve — Approve or reject a pending order & auto-provision license
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requirePermission(request, 'finance')
    if (!auth.ok) return auth.response

    const { id } = await context.params
    const body = await request.json().catch(() => ({}))
    const action = body.action === 'reject' ? 'reject' : 'approve'
    const adminNotes = typeof body.notes === 'string' ? body.notes.trim() : ''

    const order = await withRetry((tx) =>
      tx.order.findUnique({
        where: { id },
        include: { erpSystem: true, client: true },
      }),
    )

    if (!order) {
      return NextResponse.json({ success: false, message: 'Order not found' }, { status: 404 })
    }

    if (action === 'reject') {
      await withRetry((tx) =>
        tx.order.update({
          where: { id: order.id },
          data: {
            status: 'cancelled',
            paymentStatus: 'failed',
            notes: adminNotes || 'Rejected by admin',
          },
        }),
      )

      await withRetry((tx) =>
        tx.adminAuditLog.create({
          data: {
            userId: auth.user.id,
            action: 'order_rejected',
            module: 'finance',
            entity: 'Order',
            entityId: order.id,
            details: `Rejected order ${order.orderNumber}. ${adminNotes}`,
          },
        }),
      ).catch(() => {})

      return NextResponse.json({ success: true, status: 'cancelled' })
    }

    // 1. Find or create Client
    let clientId = order.clientId
    if (!clientId) {
      const existingClient = await withRetry((tx) =>
        tx.client.findFirst({ where: { email: order.customerEmail } }),
      )
      if (existingClient) {
        clientId = existingClient.id
      } else {
        const createdClient = await withRetry((tx) =>
          tx.client.create({
            data: {
              companyName: order.companyName || order.customerName || 'ApexFlow Client',
              contactPerson: order.customerName || order.customerEmail,
              email: order.customerEmail,
              phone: order.customerPhone || null,
              erpSystemId: order.erpSystemId || null,
            },
          }),
        )
        clientId = createdClient.id
      }
    }

    // 2. Mark Order completed & paid
    await withRetry((tx) =>
      tx.order.update({
        where: { id: order.id },
        data: {
          clientId,
          status: 'completed',
          paymentStatus: 'paid',
          paidAt: order.paidAt || new Date(),
          notes: adminNotes || 'Approved and provisioned by admin',
        },
      }),
    )

    // 3. Create Active Subscription
    const endDate = new Date()
    if (order.billingCycle === 'annual') {
      endDate.setFullYear(endDate.getFullYear() + 1)
    } else {
      endDate.setMonth(endDate.getMonth() + 1)
    }

    const planMaxUsers: Record<string, number> = {
      starter: 5,
      professional: 25,
      business: 75,
      enterprise: 999,
    }
    const maxUsers = planMaxUsers[(order.plan || 'starter').toLowerCase()] ?? 10

    const subscription = await withRetry((tx) =>
      tx.subscription.create({
        data: {
          clientId,
          erpSystemId: order.erpSystemId || null,
          plan: order.plan || 'starter',
          status: 'active',
          startDate: new Date(),
          endDate,
          monthlyFee: order.totalAmount || 0,
          currency: order.currency || 'PKR',
          billingCycle: order.billingCycle || 'monthly',
          maxUsers,
          includedModules: order.modules || null,
        },
      }),
    )

    // 4. Generate Enterprise License Serial Key
    const erpPrefix = (order.erpSystem?.slug || 'APEXFLOW').toUpperCase().slice(0, 10)
    const serialKey = generateKey(erpPrefix, 2, 4)
    const licenseKey = generateKey('APX', 4, 5)

    const license = await withRetry((tx) =>
      tx.license.create({
        data: {
          clientId,
          erpSystemId: order.erpSystemId || null,
          serialKey,
          licenseKey,
          type: order.plan || 'starter',
          status: 'active',
          maxUsers,
          maxDevices: maxUsers,
          activatedAt: new Date(),
          expiresAt: endDate,
        },
      }),
    )

    // 5. Audit Log
    await withRetry((tx) =>
      tx.adminAuditLog.create({
        data: {
          userId: auth.user.id,
          action: 'order_approved_and_provisioned',
          module: 'finance',
          entity: 'Order',
          entityId: order.id,
          details: `Approved ${order.orderNumber}, issued license ${serialKey}`,
        },
      }),
    ).catch(() => {})

    // 6. Fire Meta Conversions API Purchase event (non-blocking)
    fireMetaPurchaseCapi({
      orderNumber: order.orderNumber,
      erpName: order.erpSystem?.name || 'ApexFlow ERP',
      amount: order.totalAmount,
      currency: order.currency || 'PKR',
      email: order.customerEmail,
      phone: order.customerPhone,
    })

    // 7. Build 1-Click WhatsApp Activation Message
    const cleanPhone = (order.customerPhone || '').replace(/[^0-9]/g, '')
    const waText = encodeURIComponent(
      `Welcome to ApexFlow! Your payment for *${order.erpSystem?.name || 'ApexFlow ERP'}* (${order.plan} · ${order.billingCycle}) has been verified.\n\n` +
      `• Order Ref: ${order.orderNumber}\n` +
      `• Activation Serial Key: *${serialKey}*\n` +
      `• Valid Until: ${endDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}\n\n` +
      `Reply here if you need assistance activating your devices!`,
    )
    const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${waText}` : null

    return NextResponse.json({
      success: true,
      data: {
        orderNumber: order.orderNumber,
        subscriptionId: subscription.id,
        licenseId: license.id,
        serialKey,
        licenseKey,
        expiresAt: endDate.toISOString(),
        whatsappUrl,
      },
    })
  } catch (error) {
    console.error('[Admin Approve Order] Error:', error)
    return NextResponse.json(
      { success: false, message: 'Failed to approve order and provision license' },
      { status: 500 },
    )
  }
}
