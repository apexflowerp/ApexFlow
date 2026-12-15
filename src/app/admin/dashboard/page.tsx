'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { DollarSign, Sparkles, Plug, CreditCard, ShieldCheck, ArrowUpRight } from 'lucide-react'
import { AdvancedDashboard } from '@/components/admin/panel/advanced-dashboard'

const QUICK_ACTIONS = [
  {
    title: 'Orders & Approvals',
    desc: 'Verify payments & auto-issue keys',
    href: '/admin/orders',
    icon: DollarSign,
    accent: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    title: '7-Day Free Trial',
    desc: 'Auto-provision trial client + DB',
    href: '/admin/orders',
    icon: Sparkles,
    accent: 'text-sky-500 bg-sky-500/10 border-sky-500/20',
  },
  {
    title: 'ERP Integration Hub',
    desc: 'Sync 21 ERPs, DBs & webhooks',
    href: '/admin/integrations',
    icon: Plug,
    accent: 'text-violet-500 bg-violet-500/10 border-violet-500/20',
  },
  {
    title: 'Payment Gateways',
    desc: 'Stripe, Safepay, Raast & Bank',
    href: '/admin/finance/gateways',
    icon: CreditCard,
    accent: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
  },
  {
    title: 'System & Meta CAPI',
    desc: 'Live DB, Pixel & webhook health',
    href: '/admin/system/health',
    icon: ShieldCheck,
    accent: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
  },
]

export default function AdminDashboardPage() {
  const router = useRouter()
  const handleNavigate = (section: string) => {
    if (section === 'dashboard') {
      router.push('/admin/dashboard')
      return
    }
    if (section.startsWith('erp-detail:')) {
      router.push(`/admin/erp/${section.replace('erp-detail:', '')}`)
      return
    }
    const sectionPathMap: Record<string, string> = {
      erp: '/admin/erp',
      integrations: '/admin/integrations',
      clients: '/admin/clients',
      deals: '/admin/deals',
      finance: '/admin/finance',
      orders: '/admin/orders',
      payments: '/admin/payments',
      subscriptions: '/admin/subscriptions',
      licenses: '/admin/licenses',
      support: '/admin/support',
      'sync-logs': '/admin/sync-logs',
      audit: '/admin/audit-logs',
      activity: '/admin/activity',
      devices: '/admin/devices',
      communications: '/admin/communications',
      marketing: '/admin/marketing',
      reports: '/admin/reports',
      system: '/admin/system',
      health: '/admin/system/health',
    }
    const path = sectionPathMap[section]
    if (path) router.push(path)
  }

  return (
    <div className="space-y-6">
      {/* Executive Quick-Action Command Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {QUICK_ACTIONS.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="group flex items-center gap-3 p-3.5 rounded-xl border bg-card/80 backdrop-blur-sm transition-all duration-200 hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${item.accent}`}>
              <item.icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-foreground truncate">{item.title}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
              <p className="text-[11px] text-muted-foreground truncate">{item.desc}</p>
            </div>
          </Link>
        ))}
      </div>

      <AdvancedDashboard onNavigate={handleNavigate} />
    </div>
  )
}
