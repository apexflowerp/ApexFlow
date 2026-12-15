'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  Database,
  CreditCard,
  Megaphone,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Send,
  Loader2,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

interface ReadinessData {
  database: { status: string; latencyMs: number }
  payments: {
    stripeMode: 'live' | 'test' | 'sandbox'
    stripeWebhookConfigured: boolean
    safepayConfigured: boolean
    safepayEnv: string
  }
  marketing: {
    metaPixelConfigured: boolean
    metaPixelIdMasked: string | null
    metaCapiConfigured: boolean
    whatsappNumber: string
    appUrl: string
  }
  metrics: {
    erpCount: number
    clientCount: number
    pendingOrders: number
    activeSubs: number
    activeLicenses: number
  }
}

export default function SystemHealthPage() {
  const [data, setData] = useState<ReadinessData | null>(null)
  const [loading, setLoading] = useState(true)
  const [testingCapi, setTestingCapi] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/system/readiness')
      const json = await res.json()
      if (json.success) setData(json.data)
    } catch {
      toast.error('Unable to load system diagnostics')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const sendTestCapi = async () => {
    setTestingCapi(true)
    try {
      const res = await fetch('/api/admin/system/readiness', { method: 'POST' })
      const json = await res.json()
      if (res.ok && json.success) {
        toast.success('Test Lead event delivered to Meta Conversions API!')
      } else {
        toast.error(json.message || 'Meta CAPI test failed')
      }
    } catch {
      toast.error('Network error')
    } finally {
      setTestingCapi(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Production Readiness &amp; Live Health</h2>
          <p className="text-sm text-muted-foreground">
            Real-time diagnostics for Neon Postgres, Stripe Subscriptions, Safepay Pakistan, and Meta Conversions API.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="gap-2">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Re-Check Status
        </Button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Database Health */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Database className="h-4 w-4 text-emerald-500" />
                  Database &amp; Core Data
                </CardTitle>
                <CardDescription>Neon PostgreSQL Connection</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30" variant="outline">
                    Connected ({data.database.latencyMs}ms)
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Registered ERPs</span>
                  <span className="font-semibold">{data.metrics.erpCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Clients / Active Subs</span>
                  <span className="font-semibold">{data.metrics.clientCount} / {data.metrics.activeSubs}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pending Order Approvals</span>
                  <Link href="/admin/orders" className="font-bold text-amber-500 hover:underline">
                    {data.metrics.pendingOrders} pending →
                  </Link>
                </div>
              </CardContent>
            </Card>

            {/* Payments Health */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-sky-500" />
                  Payment Gateways
                </CardTitle>
                <CardDescription>Global Subscriptions + Pakistan PKR</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Stripe Mode</span>
                  <Badge variant="outline" className="capitalize">
                    {data.payments.stripeMode}
                  </Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Stripe Webhook Secret</span>
                  {data.payments.stripeWebhookConfigured ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Safepay PK ({data.payments.safepayEnv})</span>
                  {data.payments.safepayConfigured ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  )}
                </div>
                <Button variant="outline" size="sm" asChild className="w-full mt-2 gap-1.5">
                  <Link href="/admin/finance/gateways">
                    Configure Gateways <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            {/* Meta Ads & WhatsApp Health */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-purple-500" />
                  Meta Ads &amp; WhatsApp
                </CardTitle>
                <CardDescription>Pixel, Server CAPI &amp; Concierge</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Meta Pixel</span>
                  {data.marketing.metaPixelConfigured ? (
                    <span className="font-mono text-xs text-emerald-500">{data.marketing.metaPixelIdMasked}</span>
                  ) : (
                    <Badge variant="outline" className="text-amber-500 border-amber-500/30">Not Set</Badge>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Server Meta CAPI</span>
                  {data.marketing.metaCapiConfigured ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">WhatsApp Number</span>
                  <span className="font-mono text-xs">+{data.marketing.whatsappNumber}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={sendTestCapi}
                  disabled={testingCapi}
                  className="w-full mt-2 gap-1.5"
                >
                  {testingCapi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Test Meta CAPI Event
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Active Licenses &amp; Quick Admin Actions
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button asChild size="sm">
                <Link href="/admin/orders">Review Pending Orders ({data.metrics.pendingOrders})</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/licenses">Manage Active Licenses ({data.metrics.activeLicenses})</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/communications/whatsapp">Open WhatsApp Hub</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/content">Edit Facebook &amp; Footer Links</Link>
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
