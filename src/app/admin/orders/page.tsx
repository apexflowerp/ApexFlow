'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import {
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  Key,
  Copy,
  MessageCircle,
  DollarSign,
  ShoppingBag,
  AlertCircle,
  Loader2,
  Sparkles,
  Database,
  Globe,
  Plug,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FALLBACK_ERP_DATA } from '@/lib/erp-data'

interface OrderRow {
  id: string
  orderNumber: string
  plan: string
  billingCycle: string
  totalAmount: number
  currency: string
  status: string
  paymentStatus: string
  paymentMethod: string | null
  paymentReference: string | null
  customerName: string | null
  customerEmail: string
  customerPhone: string | null
  companyName: string | null
  createdAt: string
  erpSystem?: { name: string; slug: string } | null
}

interface ProvisionedResult {
  orderNumber: string
  erpName: string
  erpSlug: string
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

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid' | 'trial' | 'cancelled'>('all')
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [provisioned, setProvisioned] = useState<ProvisionedResult | null>(null)

  // 7-Day Free Trial Modal State
  const [trialOpen, setTrialOpen] = useState(false)
  const [trialSubmitting, setTrialSubmitting] = useState(false)
  const [trialForm, setTrialForm] = useState({
    erpSlug: 'apparelflow',
    companyName: '',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
  })

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/orders?limit=100')
      const json = await res.json()
      if (json.success) setOrders(json.data || [])
    } catch {
      toast.error('Failed to load orders')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      const isTrial = o.status === 'trial' || o.paymentStatus === 'trial' || o.billingCycle === 'trial_7d'
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'pending' && !isTrial && (o.paymentStatus === 'pending' || o.status === 'pending')) ||
        (statusFilter === 'paid' && !isTrial && (o.paymentStatus === 'paid' || o.status === 'completed')) ||
        (statusFilter === 'trial' && isTrial) ||
        (statusFilter === 'cancelled' && (o.status === 'cancelled' || o.paymentStatus === 'failed'))
      const q = search.trim().toLowerCase()
      const matchQ =
        !q ||
        `${o.orderNumber} ${o.customerName || ''} ${o.customerEmail} ${o.companyName || ''} ${o.erpSystem?.name || ''}`
          .toLowerCase()
          .includes(q)
      return matchStatus && matchQ
    })
  }, [orders, statusFilter, search])

  const stats = useMemo(() => {
    const trialCount = orders.filter((o) => o.status === 'trial' || o.billingCycle === 'trial_7d').length
    const pending = orders.filter((o) => o.status !== 'trial' && (o.paymentStatus === 'pending' || o.status === 'pending')).length
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid' || o.status === 'completed')
    const revenue = paidOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0)
    return { total: orders.length, pending, trialCount, paidCount: paidOrders.length, revenue }
  }, [orders])

  const handleAction = async (order: OrderRow, action: 'approve' | 'reject') => {
    setProcessingId(order.id)
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.message || 'Action failed')
      } else if (action === 'approve') {
        toast.success(`Order ${order.orderNumber} approved & auto-provisioned into ${json.data?.erpName || 'ERP'}!`)
        setProvisioned(json.data)
        fetchOrders()
      } else {
        toast.info(`Order ${order.orderNumber} marked as cancelled`)
        fetchOrders()
      }
    } catch {
      toast.error('Network error')
    } finally {
      setProcessingId(null)
    }
  }

  const handleStartTrial = async (e: React.FormEvent) => {
    e.preventDefault()
    setTrialSubmitting(true)
    try {
      const res = await fetch('/api/trial/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trialForm),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        toast.error(json.message || 'Failed to provision 7-day trial')
      } else {
        toast.success('7-Day Free Trial provisioned & synced!')
        setTrialOpen(false)
        setTrialForm({ erpSlug: 'apparelflow', companyName: '', customerName: '', customerEmail: '', customerPhone: '' })
        setProvisioned(json.data)
        fetchOrders()
      }
    } catch {
      toast.error('Network error')
    } finally {
      setTrialSubmitting(false)
    }
  }

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text)
    toast.success(`${label} copied`)
  }

  const copyFullPackage = (p: ProvisionedResult) => {
    const bundle = [
      `${p.erpName} — ${p.isTrial ? '7-Day Free Trial' : 'Enterprise Subscription'}`,
      `Login Portal: ${p.credentials.loginUrl}`,
      `Admin Email: ${p.credentials.adminEmail}`,
      `Temp Password: ${p.credentials.tempPassword}`,
      `Tenant Database: ${p.credentials.databaseName}`,
      `Activation Serial Key: ${p.serialKey}`,
      `Valid Until: ${new Date(p.expiresAt).toLocaleDateString()}`,
    ].join('\n')
    copyText(bundle, 'Full credentials package')
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Orders, Approvals &amp; 7-Day Trials</h2>
          <p className="text-sm text-muted-foreground">
            Approve payments to auto-register clients in the linked ERP, sync generated DB/credentials/serial keys, and deliver to the client.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setTrialOpen(true)} className="gap-1.5">
            <Sparkles className="h-4 w-4" />
            Issue 7-Day Trial
          </Button>
          <Button variant="outline" size="sm" onClick={fetchOrders} disabled={loading} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Total Orders</CardTitle>
            <ShoppingBag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card className="border-amber-500/30">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-amber-500">Pending Payment Approval</CardTitle>
            <AlertCircle className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-500">{stats.pending}</div>
          </CardContent>
        </Card>
        <Card className="border-sky-500/30">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-sky-500">Active 7-Day Trials</CardTitle>
            <Sparkles className="h-4 w-4 text-sky-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-sky-500">{stats.trialCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-emerald-500">Verified Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-500">PKR {stats.revenue.toLocaleString()}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-2">
          {(['all', 'pending', 'trial', 'paid', 'cancelled'] as const).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={statusFilter === tab ? 'default' : 'outline'}
              onClick={() => setStatusFilter(tab)}
              className="capitalize"
            >
              {tab === 'trial' ? '7-Day Trials' : tab}
            </Button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, company, email..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Orders Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Customer &amp; Company</TableHead>
                <TableHead>ERP &amp; Plan</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
                    Loading orders...
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                    No orders match this filter.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((order) => {
                  const isTrial = order.status === 'trial' || order.paymentStatus === 'trial' || order.billingCycle === 'trial_7d'
                  const isPending = !isTrial && (order.paymentStatus === 'pending' || order.status === 'pending')
                  const isPaid = !isTrial && (order.paymentStatus === 'paid' || order.status === 'completed')
                  return (
                    <TableRow key={order.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        <div>{order.orderNumber}</div>
                        <div className="text-[11px] text-muted-foreground font-sans">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">{order.companyName || order.customerName || '—'}</div>
                        <div className="text-xs text-muted-foreground">{order.customerEmail}</div>
                        {order.customerPhone && (
                          <div className="text-xs text-muted-foreground">{order.customerPhone}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">{order.erpSystem?.name || 'ApexFlow ERP'}</div>
                        <div className="text-xs text-muted-foreground capitalize">
                          {isTrial ? '7-Day Free Trial' : `${order.plan} · ${order.billingCycle}`}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs capitalize">
                        <div>{(order.paymentMethod || 'manual').replace(/_/g, ' ')}</div>
                        {order.paymentReference && (
                          <div className="font-mono text-[10px] text-muted-foreground truncate max-w-[140px]">
                            {order.paymentReference}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold text-sm">
                        {isTrial ? 'FREE (7 Days)' : `${order.currency} ${Number(order.totalAmount || 0).toLocaleString()}`}
                      </TableCell>
                      <TableCell>
                        {isTrial ? (
                          <Badge className="bg-sky-500/15 text-sky-500 border-sky-500/30 gap-1" variant="outline">
                            <Sparkles className="h-3 w-3" /> 7-Day Trial
                          </Badge>
                        ) : isPaid ? (
                          <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30 gap-1" variant="outline">
                            <CheckCircle2 className="h-3 w-3" /> Approved &amp; Synced
                          </Badge>
                        ) : isPending ? (
                          <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30 gap-1" variant="outline">
                            <Clock className="h-3 w-3" /> Pending Approval
                          </Badge>
                        ) : (
                          <Badge className="bg-red-500/15 text-red-500 border-red-500/30 gap-1" variant="outline">
                            <XCircle className="h-3 w-3" /> Cancelled
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {isPending ? (
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              disabled={processingId === order.id}
                              onClick={() => handleAction(order, 'approve')}
                              className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              {processingId === order.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Key className="h-3.5 w-3.5" />
                              )}
                              Approve &amp; Auto-Provision
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={processingId === order.id}
                              onClick={() => handleAction(order, 'reject')}
                              className="h-8 text-xs text-red-500 hover:text-red-600"
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Issue 7-Day Trial Dialog */}
      <Dialog open={trialOpen} onOpenChange={setTrialOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-sky-500" /> Issue Automated 7-Day Free Trial
            </DialogTitle>
            <DialogDescription>
              Registers the client in the linked ERP, generates a 7-day serial key &amp; credentials, and syncs to Admin Panel.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleStartTrial} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label>Select ERP System</Label>
              <Select value={trialForm.erpSlug} onValueChange={(v) => setTrialForm((f) => ({ ...f, erpSlug: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FALLBACK_ERP_DATA.map((erp) => (
                    <SelectItem key={erp.slug} value={erp.slug}>{erp.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Company Name *</Label>
                <Input required value={trialForm.companyName} onChange={(e) => setTrialForm((f) => ({ ...f, companyName: e.target.value }))} placeholder="Horizon Apparel" />
              </div>
              <div className="space-y-1.5">
                <Label>Contact Person *</Label>
                <Input required value={trialForm.customerName} onChange={(e) => setTrialForm((f) => ({ ...f, customerName: e.target.value }))} placeholder="Ahmed Raza" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Client Email *</Label>
                <Input required type="email" value={trialForm.customerEmail} onChange={(e) => setTrialForm((f) => ({ ...f, customerEmail: e.target.value }))} placeholder="ahmed@company.com" />
              </div>
              <div className="space-y-1.5">
                <Label>WhatsApp / Phone *</Label>
                <Input required value={trialForm.customerPhone} onChange={(e) => setTrialForm((f) => ({ ...f, customerPhone: e.target.value }))} placeholder="+92 307 4903277" />
              </div>
            </div>
            <Button type="submit" disabled={trialSubmitting} className="w-full gap-2">
              {trialSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Provision 7-Day Trial &amp; Sync ERP
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Provisioned Credentials & ERP Sync Result Dialog */}
      <Dialog open={!!provisioned} onOpenChange={() => setProvisioned(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-500">
              <CheckCircle2 className="h-5 w-5" />
              {provisioned?.isTrial ? '7-Day Trial Provisioned & Synced' : 'Payment Approved & ERP Provisioned'}
            </DialogTitle>
            <DialogDescription>
              {provisioned?.erpName} · Order {provisioned?.orderNumber} · Valid until{' '}
              {provisioned ? new Date(provisioned.expiresAt).toLocaleDateString() : ''}
            </DialogDescription>
          </DialogHeader>
          {provisioned && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-muted/50 border text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <Plug className="h-3.5 w-3.5 text-primary" />
                  Linked ERP Sync ({provisioned.erpSyncMode.toUpperCase()})
                </span>
                {provisioned.erpSynced ? (
                  <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30" variant="outline">
                    Synced {provisioned.erpExternalId ? `#${provisioned.erpExternalId}` : ''}
                  </Badge>
                ) : (
                  <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30" variant="outline">
                    Local Provisioned
                  </Badge>
                )}
              </div>

              <div className="p-3 rounded-xl bg-muted/60 border space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1.5"><Globe className="h-3.5 w-3.5" /> Portal URL</span>
                  <span className="font-mono font-semibold truncate">{provisioned.credentials.loginUrl}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1.5"><Database className="h-3.5 w-3.5" /> Tenant DB</span>
                  <span className="font-mono font-semibold">{provisioned.credentials.databaseName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Admin Email</span>
                  <span className="font-mono font-semibold">{provisioned.credentials.adminEmail}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Temp Password</span>
                  <span className="font-mono font-bold text-primary">{provisioned.credentials.tempPassword}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-muted/60 border flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-muted-foreground">Activation Serial Key</div>
                  <div className="font-mono font-bold text-base">{provisioned.serialKey}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => copyText(provisioned.serialKey, 'Serial key')}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <Button variant="outline" className="flex-1 gap-1.5" onClick={() => copyFullPackage(provisioned)}>
                  <Copy className="h-4 w-4" /> Copy All Credentials
                </Button>
                {provisioned.whatsappUrl && (
                  <Button asChild className="flex-1 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white">
                    <a href={provisioned.whatsappUrl} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="h-4 w-4" /> Send via WhatsApp
                    </a>
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
