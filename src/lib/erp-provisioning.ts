/**
 * ApexFlow Cloud — Automated Post-Approval ERP Provisioning & 7-Day Trial Engine
 *
 * End-to-end automated workflow (triggered after payment approval or 7-day trial start):
 * 1. Locates the linked IntegrationConnector for the purchased ERP.
 * 2. Sends client details + plan/trial metadata to the linked ERP (API mode or Neon DB mode).
 * 3. Captures ERP-generated credentials (loginUrl, adminEmail, tempPassword), tenant database name,
 *    and serial key — or triggers inbound serial sync / safe deterministic generation if ERP is offline.
 * 4. Syncs Client, Subscription (including 7-day trialEndsAt), License, SyncTenant, and SyncEvent
 *    back into ApexFlow Admin Panel.
 * 5. Auto-dispatches onboarding email with credentials + serial key & returns 1-click WhatsApp link.
 */

import crypto from 'crypto'
import { withRetry } from '@/lib/db'
import {
  parseMapping,
  registerClientInErp,
  syncSerialsFromErp,
} from '@/lib/erp-sync'

export interface ProvisionOptions {
  adminUserId?: string
  adminNotes?: string
  isTrial?: boolean
  trialDays?: number
}

export interface ProvisionedErpPayload {
  orderNumber: string
  erpName: string
  erpSlug: string
  clientId: string
  subscriptionId: string
  licenseId: string
  serialKey: string
  licenseKey: string
  isTrial: boolean
  trialEndsAt: string | null
  expiresAt: string
  erpSynced: boolean
  erpSyncMode: 'api' | 'database' | 'standalone'
  erpExternalId: string | null
  erpSyncError: string | null
  credentials: {
    loginUrl: string
    adminEmail: string
    tempPassword: string
    databaseName: string
  }
  emailDispatched: boolean
  whatsappUrl: string | null
}

function generateKey(prefix: string, segments = 2, segLen = 4): string {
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

function generateTempPassword(): string {
  const random = crypto.randomBytes(6).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)
  return `Apx@${random}9`
}

function sanitizeSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'tenant'
}

async function fireMetaPurchaseCapi(params: {
  eventName: 'Purchase' | 'StartTrial'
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
            event_name: params.eventName,
            event_time: Math.floor(Date.now() / 1000),
            event_id: `${params.eventName.toLowerCase()}_${params.orderNumber}`,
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

export async function provisionOrderToLinkedErp(
  orderId: string,
  options: ProvisionOptions = {},
): Promise<{ success: true; data: ProvisionedErpPayload } | { success: false; message: string; status?: number }> {
  const order = await withRetry((tx) =>
    tx.order.findUnique({
      where: { id: orderId },
      include: { erpSystem: true, client: true },
    }),
  )

  if (!order) {
    return { success: false, message: 'Order not found', status: 404 }
  }

  const isTrial = Boolean(options.isTrial || order.billingCycle === 'trial_7d' || order.plan === 'trial')
  const trialDays = options.trialDays ?? 7
  const erpSlug = order.erpSystem?.slug || 'apparelflow'
  const erpName = order.erpSystem?.name || 'ApexFlow ERP'

  // 1. Find or create Client in ApexFlow Admin DB
  let clientId = order.clientId
  if (!clientId) {
    const existingClient = await withRetry((tx) =>
      tx.client.findFirst({ where: { email: order.customerEmail } }),
    )
    if (existingClient) {
      clientId = existingClient.id
    } else {
      const created = await withRetry((tx) =>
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
      clientId = created.id
    }
  }

  // 2. Compute Trial / Subscription Expiry
  const now = new Date()
  const trialEndsAt = isTrial ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000) : null
  const endDate = new Date(now)
  if (isTrial && trialEndsAt) {
    endDate.setTime(trialEndsAt.getTime())
  } else if (order.billingCycle === 'annual') {
    endDate.setFullYear(endDate.getFullYear() + 1)
  } else {
    endDate.setMonth(endDate.getMonth() + 1)
  }

  const planMaxUsers: Record<string, number> = {
    trial: 5,
    starter: 5,
    professional: 25,
    business: 75,
    enterprise: 999,
  }
  const maxUsers = planMaxUsers[(order.plan || 'starter').toLowerCase()] ?? 10

  // 3. Provision into Linked ERP via IntegrationConnector (API mode or DB mode)
  const erpPrefix = erpSlug.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'APEXFLOW'
  let serialKey = generateKey(erpPrefix, 2, 4)
  let licenseKey = generateKey('APX', 4, 5)
  let databaseName = `${sanitizeSlug(erpSlug)}_${sanitizeSlug(order.companyName || order.customerName || 'client')}_${Date.now().toString(36).slice(-4)}`
  let loginUrl = order.erpSystem?.website || (erpSlug === 'apparelflow' ? 'https://www.apparelflow.app/' : `https://${erpSlug}.vercel.app/`)
  let adminEmail = order.customerEmail
  let tempPassword = generateTempPassword()

  let erpSynced = false
  let erpSyncMode: 'api' | 'database' | 'standalone' = 'standalone'
  let erpExternalId: string | null = null
  let erpSyncError: string | null = null

  const connector = await withRetry((tx) =>
    tx.integrationConnector.findFirst({
      where: {
        OR: [
          ...(order.erpSystemId ? [{ erpSystemId: order.erpSystemId }] : []),
          { erpSlug },
        ],
      },
      orderBy: { updatedAt: 'desc' },
    }),
  ).catch(() => null)

  if (connector && connector.connectionUrl) {
    const mapping = parseMapping(connector.schemaMapping)

    if (mapping?.mode === 'api' && mapping.registerClientEndpoint) {
      // ── API Provisioning Mode: ERP returns generated credentials, DB & serial key ──
      erpSyncMode = 'api'
      try {
        const endpoint = mapping.registerClientEndpoint.startsWith('http')
          ? mapping.registerClientEndpoint
          : `${connector.connectionUrl.replace(/\/$/, '')}/${mapping.registerClientEndpoint.replace(/^\//, '')}`

        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (connector.apiKey) headers['Authorization'] = `Bearer ${connector.apiKey}`

        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            orderNumber: order.orderNumber,
            companyName: order.companyName || order.customerName,
            name: order.customerName || order.companyName,
            email: order.customerEmail,
            phone: order.customerPhone,
            plan: order.plan,
            billingCycle: order.billingCycle,
            isTrial,
            trialDays: isTrial ? trialDays : 0,
            trialEndsAt: trialEndsAt?.toISOString() || null,
            expiresAt: endDate.toISOString(),
            maxUsers,
            modules: order.modules ? JSON.parse(order.modules) : [],
            suggestedSerialKey: serialKey,
            suggestedDatabaseName: databaseName,
            suggestedPassword: tempPassword,
          }),
        })

        if (res.ok) {
          const erpJson = await res.json().catch(() => ({}))
          const payload = erpJson?.data || erpJson || {}
          erpSynced = true
          erpExternalId = payload.id ? String(payload.id) : payload.clientId ? String(payload.clientId) : null
          if (payload.serialKey) serialKey = String(payload.serialKey)
          if (payload.licenseKey) licenseKey = String(payload.licenseKey)
          if (payload.databaseName || payload.dbName) databaseName = String(payload.databaseName || payload.dbName)
          if (payload.loginUrl) loginUrl = String(payload.loginUrl)
          if (payload.adminEmail || payload.email) adminEmail = String(payload.adminEmail || payload.email)
          if (payload.tempPassword || payload.password) tempPassword = String(payload.tempPassword || payload.password)
        } else {
          erpSyncError = `Linked ERP API returned HTTP ${res.status}`
        }
      } catch (err) {
        erpSyncError = err instanceof Error ? err.message : 'ERP API provisioning failed'
      }
    } else if (mapping) {
      // ── Direct Database Mode: Register client in ERP Neon DB & pull back serials ──
      erpSyncMode = 'database'
      const reg = await registerClientInErp(connector.id, {
        name: order.customerName || order.companyName || 'ApexFlow Client',
        email: order.customerEmail,
        phone: order.customerPhone || undefined,
        company: order.companyName || order.customerName || undefined,
        status: isTrial ? 'trial' : 'active',
      })
      if (reg.success) {
        erpSynced = true
        erpExternalId = reg.externalId || null
        // Pull back any ERP-generated serial keys if serialTable is mapped
        if (mapping.serialTable) {
          await syncSerialsFromErp(connector.id).catch(() => {})
        }
      } else {
        erpSyncError = reg.error || 'ERP database registration failed'
      }
    }

    // Record SyncTenant + SyncEvent in Integration Hub
    try {
      const syncTenant = await withRetry((tx) =>
        tx.syncTenant.create({
          data: {
            connectorId: connector.id,
            clientId,
            externalId: erpExternalId || order.orderNumber,
            status: erpSynced ? 'active' : 'pending_sync',
            lastSyncedAt: new Date(),
            metadata: JSON.stringify({
              orderNumber: order.orderNumber,
              databaseName,
              loginUrl,
              adminEmail,
              serialKey,
              isTrial,
              trialEndsAt: trialEndsAt?.toISOString() || null,
            }),
          },
        }),
      )

      await withRetry((tx) =>
        tx.syncEvent.create({
          data: {
            connectorId: connector.id,
            tenantId: syncTenant.id,
            eventType: isTrial ? 'provision_trial_7d' : 'provision_paid_client',
            status: erpSynced ? 'completed' : 'fallback_local',
            direction: 'outbound',
            payload: JSON.stringify({ orderNumber: order.orderNumber, email: order.customerEmail, plan: order.plan }),
            result: JSON.stringify({ erpExternalId, serialKey, databaseName, loginUrl }),
            error: erpSyncError,
          },
        }),
      )
    } catch {
      // Non-fatal logging error
    }
  }

  // 4. Update Order status
  await withRetry((tx) =>
    tx.order.update({
      where: { id: order.id },
      data: {
        clientId,
        status: isTrial ? 'trial' : 'completed',
        paymentStatus: isTrial ? 'trial' : 'paid',
        paidAt: isTrial ? null : (order.paidAt || new Date()),
        notes: options.adminNotes || (isTrial ? `7-Day Free Trial provisioned (${serialKey})` : `Approved & provisioned (${serialKey})`),
      },
    }),
  )

  // 5. Create Subscription (with 7-day trialEndsAt when trial)
  const subscription = await withRetry((tx) =>
    tx.subscription.create({
      data: {
        clientId,
        erpSystemId: order.erpSystemId || null,
        plan: isTrial ? 'trial' : (order.plan || 'starter'),
        status: isTrial ? 'trial' : 'active',
        startDate: now,
        endDate,
        trialEndsAt,
        monthlyFee: isTrial ? 0 : (order.totalAmount || 0),
        currency: order.currency || 'PKR',
        billingCycle: isTrial ? 'trial_7d' : (order.billingCycle || 'monthly'),
        maxUsers,
        includedModules: order.modules || null,
      },
    }),
  )

  // 6. Create Synced License Record in ApexFlow Admin Panel
  const license = await withRetry((tx) =>
    tx.license.create({
      data: {
        clientId,
        erpSystemId: order.erpSystemId || null,
        serialKey,
        licenseKey,
        type: isTrial ? 'trial_7d' : (order.plan || 'starter'),
        status: 'active',
        maxUsers,
        maxDevices: maxUsers,
        activatedAt: now,
        expiresAt: endDate,
      },
    }),
  )

  // 7. Audit Log
  await withRetry((tx) =>
    tx.adminAuditLog.create({
      data: {
        userId: options.adminUserId || null,
        action: isTrial ? 'trial_7d_provisioned' : 'order_approved_and_erp_provisioned',
        module: 'integrations',
        entity: 'Order',
        entityId: order.id,
        details: `${isTrial ? '7-Day Trial' : 'Paid Order'} ${order.orderNumber} → ERP synced=${erpSynced} (${erpSyncMode}), DB=${databaseName}, Serial=${serialKey}`,
      },
    }),
  ).catch(() => {})

  // 8. Auto-Dispatch Email Webhook (if ONBOARDING_EMAIL_WEBHOOK_URL is configured)
  let emailDispatched = false
  const emailWebhook = process.env.ONBOARDING_EMAIL_WEBHOOK_URL
  if (emailWebhook) {
    try {
      const emRes = await fetch(emailWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: order.customerEmail,
          subject: isTrial
            ? `Your 7-Day Free Trial for ${erpName} is Live — Serial Key & Credentials`
            : `Welcome to ${erpName} — Your Activation Key & Login Credentials`,
          orderNumber: order.orderNumber,
          erpName,
          isTrial,
          trialEndsAt: trialEndsAt?.toISOString() || null,
          expiresAt: endDate.toISOString(),
          serialKey,
          licenseKey,
          credentials: { loginUrl, adminEmail, tempPassword, databaseName },
        }),
      })
      emailDispatched = emRes.ok
    } catch {
      emailDispatched = false
    }
  }

  // 9. Fire Server-Side Meta Conversions API Event
  fireMetaPurchaseCapi({
    eventName: isTrial ? 'StartTrial' : 'Purchase',
    orderNumber: order.orderNumber,
    erpName,
    amount: isTrial ? 0 : order.totalAmount,
    currency: order.currency || 'PKR',
    email: order.customerEmail,
    phone: order.customerPhone,
  })

  // 10. Build 1-Click WhatsApp Onboarding Message with Credentials + Serial Key
  const cleanPhone = (order.customerPhone || '').replace(/[^0-9]/g, '')
  const formattedExpiry = endDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  const waText = encodeURIComponent(
    `Welcome to *${erpName}*! ${isTrial ? 'Your *7-Day Free Trial* is now active.' : 'Your payment is approved & your ERP workspace is live.'}\n\n` +
    `• *Login Portal:* ${loginUrl}\n` +
    `• *Admin Email:* ${adminEmail}\n` +
    `• *Temp Password:* ${tempPassword}\n` +
    `• *Tenant Database:* ${databaseName}\n` +
    `• *Activation Serial Key:* *${serialKey}*\n` +
    `• *Valid Until:* ${formattedExpiry}\n\n` +
    `Please change your password after your first login. Reply here anytime for onboarding support!`,
  )
  const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${waText}` : null

  return {
    success: true,
    data: {
      orderNumber: order.orderNumber,
      erpName,
      erpSlug,
      clientId,
      subscriptionId: subscription.id,
      licenseId: license.id,
      serialKey,
      licenseKey,
      isTrial,
      trialEndsAt: trialEndsAt?.toISOString() || null,
      expiresAt: endDate.toISOString(),
      erpSynced,
      erpSyncMode,
      erpExternalId,
      erpSyncError,
      credentials: {
        loginUrl,
        adminEmail,
        tempPassword,
        databaseName,
      },
      emailDispatched,
      whatsappUrl,
    },
  }
}
