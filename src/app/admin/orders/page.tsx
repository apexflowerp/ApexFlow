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
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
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
  serialKey: string
  licenseKey: string
  expiresAt: string
  whatsappUrl: string | null
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid' | 'cancelled'>('all')
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [provisioned, setProvisioned] = useState<ProvisionedResult | null>(null)

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/orders?limit=100')
      const json = await res.json()
      if (json.success) {
        setOrders(json.data || [])
      }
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
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'pending' && (o.paymentStatus === 'pending' || o.status === 'pending')) ||
        (statusFilter === 'paid' && (o.paymentStatus === 'paid' || o.status === 'completed')) ||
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
    const pending = orders.filter((o) => o.paymentStatus === 'pending' || o.status === 'pending').length
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid' || o.status === 'completed')
    const revenue = paidOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0)
    return { total: orders.length, pending, paidCount: paidOrders.length, revenue }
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
        toast.success(`Order ${order.orderNumber} approved & license provisioned!`)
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

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text)
    toast.success(`${label} copied`)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Orders &amp; Payment Approvals</h2>
          <p className="text-sm text-muted-foreground">
            Verify Raast, Bank Transfer, JazzCash/EasyPaisa &amp; Stripe orders and auto-issue ERP license keys in 1 click.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchOrders} disabled={loading} className="gap-2">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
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
            <CardTitle className="text-xs uppercase text-amber-500">Pending Verification</CardTitle>
            <AlertCircle className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-500">{stats.pending}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-emerald-500">Approved &amp; Active</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-500">{stats.paidCount}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-xs uppercase text-muted-foreground">Verified Volume</CardTitle>
            <DollarSign className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">PKR {stats.revenue.toLocaleString()}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-2">
          {(['all', 'pending', 'paid', 'cancelled'] as const).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={statusFilter === tab ? 'default' : 'outline'}
              onClick={() => setStatusFilter(tab)}
              className="capitalize"
            >
              {tab}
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
                  const isPending = order.paymentStatus === 'pending' || order.status === 'pending'
                  const isPaid = order.paymentStatus === 'paid' || order.status === 'completed'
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
                          {order.plan} · {order.billingCycle}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs capitalize">
                        <div>{(order.paymentMethod || 'manual').replace('_', ' ')}</div>
                        {order.paymentReference && (
                          <div className="font-mono text-[10px] text-muted-foreground truncate max-w-[140px]">
                            {order.paymentReference}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold text-sm">
                        {order.currency} {Number(order.totalAmount || 0).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        {isPaid ? (
                          <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30 gap-1" variant="outline">
                            <CheckCircle2 className="h-3 w-3" /> Paid
                          </Badge>
                        ) : isPending ? (
                          <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30 gap-1" variant="outline">
                            <Clock className="h-3 w-3" /> Pending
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
                              Approve &amp; Issue Key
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

      {/* Provisioned License Key Dialog */}
      <Dialog open={!!provisioned} onOpenChange={() => setProvisioned(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-500">
              <CheckCircle2 className="h-5 w-5" /> Payment Verified &amp; License Issued
            </DialogTitle>
            <DialogDescription>
              Order {provisioned?.orderNumber} has been activated with a live subscription and device serial key.
            </DialogDescription>
          </DialogHeader>
          {provisioned && (
            <div className="space-y-4 pt-2">
              <div className="p-3 rounded-xl bg-muted/60 border flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-muted-foreground">Device Activation Serial Key</div>
                  <div className="font-mono font-bold text-base">{provisioned.serialKey}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => copyText(provisioned.serialKey, 'Serial key')}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <div className="p-3 rounded-xl bg-muted/60 border flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-muted-foreground">Full License Key</div>
                  <div className="font-mono text-xs font-semibold">{provisioned.licenseKey}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => copyText(provisioned.licenseKey, 'License key')}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              {provisioned.whatsappUrl && (
                <Button asChild className="w-full gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                  <a href={provisioned.whatsappUrl} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="h-4 w-4" />
                    Send Activation Key to Client on WhatsApp
                  </a>
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
