import { NextRequest, NextResponse } from 'next/server'
import { withRetry } from '@/lib/db'
import { provisionOrderToLinkedErp } from '@/lib/erp-provisioning'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/trial/start
 * Starts an automated 7-Day Free Trial for any of the 21 ApexFlow ERPs:
 * - Prevents duplicate active trial for the same email + ERP
 * - Creates a 7-day trial Order + Subscription (trialEndsAt = +7 days)
 * - Auto-provisions client in linked ERP, syncs serial key & credentials back to Admin Panel
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      erpSlug = 'apparelflow',
      customerName,
      customerEmail,
      customerPhone,
      companyName,
    } = body

    if (!customerEmail || !customerName || !companyName) {
      return NextResponse.json(
        { success: false, message: 'Full name, email, and company name are required for a 7-day trial.' },
        { status: 400 },
      )
    }

    const normalizedEmail = String(customerEmail).trim().toLowerCase()

    const erpSystem = await withRetry((tx) =>
      tx.erpSystem.findUnique({ where: { slug: String(erpSlug).toLowerCase() } }),
    ).catch(() => null)

    // Guard against duplicate active trials for the same email + ERP
    const existingTrial = await withRetry((tx) =>
      tx.order.findFirst({
        where: {
          customerEmail: normalizedEmail,
          billingCycle: 'trial_7d',
          ...(erpSystem ? { erpSystemId: erpSystem.id } : {}),
        },
      }),
    ).catch(() => null)

    if (existingTrial) {
      return NextResponse.json(
        {
          success: false,
          message: `A 7-day trial for ${erpSystem?.name || erpSlug} was already created for ${normalizedEmail}. Contact WhatsApp support to extend or upgrade.`,
        },
        { status: 409 },
      )
    }

    const orderNumber = `TRIAL-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`

    const order = await withRetry((tx) =>
      tx.order.create({
        data: {
          orderNumber,
          erpSystemId: erpSystem?.id || null,
          plan: 'trial',
          billingCycle: 'trial_7d',
          unitPrice: 0,
          totalAmount: 0,
          currency: 'PKR',
          status: 'pending',
          paymentStatus: 'trial',
          paymentMethod: 'free_trial_7d',
          customerEmail: normalizedEmail,
          customerName: String(customerName).trim(),
          customerPhone: customerPhone ? String(customerPhone).trim() : null,
          companyName: String(companyName).trim(),
          notes: '7-Day Free Trial Request',
        },
      }),
    )

    const provisioned = await provisionOrderToLinkedErp(order.id, {
      isTrial: true,
      trialDays: 7,
      adminNotes: 'Auto-provisioned 7-Day Free Trial',
    })

    if (!provisioned.success) {
      return NextResponse.json(
        { success: false, message: provisioned.message },
        { status: provisioned.status || 500 },
      )
    }

    return NextResponse.json({
      success: true,
      data: provisioned.data,
    })
  } catch (error) {
    console.error('[7-Day Trial Start] Error:', error)
    return NextResponse.json(
      { success: false, message: 'Failed to provision 7-day trial. Please try again.' },
      { status: 500 },
    )
  }
}
