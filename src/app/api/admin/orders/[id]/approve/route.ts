import { NextRequest, NextResponse } from 'next/server'
import { withRetry } from '@/lib/db'
import { requirePermission } from '@/lib/api-helpers'
import { provisionOrderToLinkedErp } from '@/lib/erp-provisioning'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// POST /api/admin/orders/[id]/approve — Approve payment & auto-provision client into linked ERP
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

    if (action === 'reject') {
      const order = await withRetry((tx) => tx.order.findUnique({ where: { id } }))
      if (!order) {
        return NextResponse.json({ success: false, message: 'Order not found' }, { status: 404 })
      }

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

    // Approve payment → Auto-register in linked ERP → Sync DB/Credentials/Serial Key → Prepare Client Delivery
    const result = await provisionOrderToLinkedErp(id, {
      adminUserId: auth.user.id,
      adminNotes,
      isTrial: Boolean(body.isTrial),
      trialDays: typeof body.trialDays === 'number' ? body.trialDays : 7,
    })

    if (!result.success) {
      return NextResponse.json(
        { success: false, message: result.message },
        { status: result.status || 500 },
      )
    }

    return NextResponse.json({
      success: true,
      data: result.data,
    })
  } catch (error) {
    console.error('[Admin Approve Order] Error:', error)
    return NextResponse.json(
      { success: false, message: 'Failed to approve order and provision ERP workspace' },
      { status: 500 },
    )
  }
}
