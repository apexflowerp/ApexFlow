'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { Menu, LogOut, User, ChevronRight, Sun, Moon, ShieldCheck, DollarSign, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface HeaderProps {
  user: {
    id: string
    name: string
    email: string
    role: string
    avatar?: string | null
  }
  onMenuClick: () => void
  onCommandOpen?: () => void
}

// Map of path prefixes to page titles and section subtitles
const PAGE_META: Record<string, { title: string; subtitle: string }> = {
  '/admin/dashboard': { title: 'Dashboard', subtitle: 'Overview & Analytics' },
  '/admin/activity': { title: 'Activity Feed', subtitle: 'Live Platform Events' },
  '/admin/clients': { title: 'Clients', subtitle: 'CRM & Contacts' },
  '/admin/deals': { title: 'Deals', subtitle: 'Pipeline Management' },
  '/admin/support': { title: 'Support Tickets', subtitle: 'Client Helpdesk' },
  '/admin/orders': { title: 'Orders & Approvals', subtitle: 'Verify Payments & Issue Keys' },
  '/admin/finance/gateways': { title: 'Payment Gateways', subtitle: 'Stripe, Safepay & Bank Setup' },
  '/admin/finance': { title: 'Finance', subtitle: 'Billing & Revenue' },
  '/admin/payments': { title: 'Payments', subtitle: 'Transactions & Settlements' },
  '/admin/subscriptions': { title: 'Subscriptions', subtitle: 'Recurring Plans & Renewals' },
  '/admin/licenses': { title: 'Licenses', subtitle: 'Serial Keys & Activations' },
  '/admin/communications/whatsapp': { title: 'WhatsApp Hub', subtitle: 'Direct Sales & Support' },
  '/admin/communications': { title: 'Communications', subtitle: 'Support & Messaging' },
  '/admin/marketing/social': { title: 'Social & Meta', subtitle: 'Facebook, IG & Campaigns' },
  '/admin/marketing': { title: 'Marketing', subtitle: 'Campaigns & Social' },
  '/admin/integrations': { title: 'Integration Hub', subtitle: 'ERP Connectors & Sync' },
  '/admin/sync-logs': { title: 'Sync Logs', subtitle: 'Data Sync History' },
  '/admin/devices': { title: 'Devices', subtitle: 'Registered ERP Terminals' },
  '/admin/erp': { title: 'ERP Systems', subtitle: '21 Industry ERPs' },
  '/admin/reports': { title: 'Reports', subtitle: 'Analytics & Insights' },
  '/admin/content': { title: 'Content Manager', subtitle: 'Website & Link Manager' },
  '/admin/audit-logs': { title: 'Audit Logs', subtitle: 'Security & Admin Trail' },
  '/admin/system/health': { title: 'System Health', subtitle: 'DB, Payments & Meta CAPI' },
  '/admin/system': { title: 'System', subtitle: 'Settings & Configuration' },
}

function getPageMeta(pathname: string): { title: string; subtitle: string } {
  // Exact match first
  if (PAGE_META[pathname]) return PAGE_META[pathname]

  // Prefix match for sub-routes
  const sortedPaths = Object.keys(PAGE_META).sort(
    (a, b) => b.length - a.length
  )
  for (const path of sortedPaths) {
    if (pathname.startsWith(path + '/')) return PAGE_META[path]
  }

  return { title: 'Admin', subtitle: 'Control Panel' }
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function Header({ user, onMenuClick, onCommandOpen }: HeaderProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { theme, setTheme } = useTheme()
  const { title, subtitle } = getPageMeta(pathname)
  const [pendingOrders, setPendingOrders] = useState<number>(0)

  useEffect(() => {
    fetch('/api/orders?paymentStatus=pending&limit=1')
      .then((r) => r.json())
      .then((j) => {
        if (j?.pagination?.total) setPendingOrders(j.pagination.total)
      })
      .catch(() => {})
  }, [pathname])

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Ignore errors, still redirect
    }
    router.push('/admin/login')
  }

  return (
    <header
      className="sticky top-0 z-40 flex h-16 items-center gap-4 backdrop-blur-xl px-4 sm:px-6"
      style={{
        background: 'linear-gradient(to right, color-mix(in srgb, var(--background) 90%, transparent), color-mix(in srgb, var(--card) 90%, transparent), color-mix(in srgb, var(--background) 90%, transparent))',
        borderBottom: '1px solid var(--gg-separator)',
      }}
    >
      {/* Golden Gate gradient separator line at top */}
      <div
        className="absolute top-0 left-0 right-0 h-px"
        style={{
          background: 'linear-gradient(90deg, transparent, var(--gg-vermillion), var(--gg-amber), transparent)',
          opacity: 0.6,
        }}
      />

      {/* Mobile menu toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden text-gray-400 hover:text-white hover:bg-white/5"
        onClick={onMenuClick}
        aria-label="Toggle menu"
      >
        <Menu className="h-5 w-5" />
      </Button>

      {/* Page title with breadcrumb subtitle */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <h1 className="text-lg font-semibold text-foreground tracking-tight truncate">{title}</h1>
          <span
            className="hidden sm:inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium border"
            style={{
              background: 'color-mix(in srgb, var(--gg-vermillion) 10%, transparent)',
              color: 'var(--gg-vermillion)',
              borderColor: 'color-mix(in srgb, var(--gg-vermillion) 20%, transparent)',
            }}
          >
            {subtitle}
          </span>
        </div>
      </div>

      {/* Quick Admin Command Bar, Live Pending Orders & Theme Toggle */}
      <div className="flex items-center gap-1.5">
        {onCommandOpen && (
          <Button
            variant="outline"
            size="sm"
            onClick={onCommandOpen}
            className="h-8 px-2.5 text-xs gap-2 text-muted-foreground hover:text-foreground"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Search admin...</span>
            <kbd className="hidden sm:inline-flex items-center rounded border bg-muted px-1.5 py-0.5 text-[10px] font-mono">
              ⌘K
            </kbd>
          </Button>
        )}
        <Button variant="outline" size="sm" asChild className="hidden md:inline-flex h-8 text-xs gap-1.5">
          <Link href="/admin/orders">
            <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
            Orders
            {pendingOrders > 0 && (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white animate-pulse">
                {pendingOrders}
              </span>
            )}
          </Link>
        </Button>
        <Button variant="outline" size="sm" asChild className="hidden xl:inline-flex h-8 text-xs gap-1.5">
          <Link href="/admin/system/health">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-500" />
            Health
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label="Toggle Light or Dark Mode"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      {/* User dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="flex items-center gap-2 px-2 hover:bg-white/5"
          >
            <Avatar
              className="h-8 w-8 ring-2 ring-transparent transition-all duration-200"
              style={{ '--tw-ring-color': 'color-mix(in srgb, var(--gg-vermillion) 50%, transparent)' } as React.CSSProperties}
              onMouseEnter={(e) => {
                e.currentTarget.style.setProperty('--tw-ring-opacity', '1')
                e.currentTarget.style.boxShadow = '0 0 0 2px color-mix(in srgb, var(--gg-vermillion) 50%, transparent)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = '0 0 0 2px transparent'
              }}
            >
              {user.avatar && <AvatarImage src={user.avatar} alt={user.name} />}
              <AvatarFallback
                className="text-xs font-medium"
                style={{
                  background: 'color-mix(in srgb, var(--gg-vermillion) 15%, transparent)',
                  color: 'var(--gg-vermillion)',
                }}
              >
                {getInitials(user.name)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden sm:inline text-sm text-gray-200 font-medium">
              {user.name}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
              <p
                className="text-xs capitalize"
                style={{ color: 'var(--gg-vermillion)' }}
              >
                {user.role.replace('_', ' ')}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem className="cursor-pointer" onClick={() => router.push('/admin/system')}>
              <User className="mr-2 h-4 w-4" />
              Profile & Settings
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="cursor-pointer text-destructive focus:text-destructive"
            onClick={handleLogout}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
