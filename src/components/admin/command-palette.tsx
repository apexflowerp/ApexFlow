'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTheme } from 'next-themes'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import {
  LayoutDashboard,
  DollarSign,
  Sparkles,
  Plug,
  ShieldCheck,
  Users,
  Repeat,
  Key,
  CreditCard,
  MessageSquare,
  Megaphone,
  Boxes,
  FileText,
  Settings,
  Sun,
  Moon,
  ExternalLink,
} from 'lucide-react'
import { FALLBACK_ERP_DATA } from '@/lib/erp-data'

interface AdminCommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const QUICK_ROUTES = [
  { label: 'Dashboard Overview', path: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Orders, Approvals & 7-Day Trials', path: '/admin/orders', icon: DollarSign },
  { label: 'ERP Integration Hub', path: '/admin/integrations', icon: Plug },
  { label: 'System Health & Meta CAPI', path: '/admin/system/health', icon: ShieldCheck },
  { label: 'Payment Gateways (Stripe / Safepay / Bank)', path: '/admin/finance/gateways', icon: CreditCard },
  { label: 'Subscriptions & Renewals', path: '/admin/subscriptions', icon: Repeat },
  { label: 'License & Serial Keys', path: '/admin/licenses', icon: Key },
  { label: 'Clients CRM', path: '/admin/clients', icon: Users },
  { label: 'WhatsApp Sales Hub', path: '/admin/communications/whatsapp', icon: MessageSquare },
  { label: 'Marketing & Meta Campaigns', path: '/admin/marketing', icon: Megaphone },
  { label: 'All 21 ERP Systems', path: '/admin/erp', icon: Boxes },
  { label: 'Website & Link Content Manager', path: '/admin/content', icon: FileText },
  { label: 'System Settings', path: '/admin/system', icon: Settings },
]

export function AdminCommandPalette({ open, onOpenChange }: AdminCommandPaletteProps) {
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  const go = (path: string) => {
    onOpenChange(false)
    router.push(path)
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search admin pages, ERPs, or actions... (⌘K)" />
      <CommandList>
        <CommandEmpty>No matching admin page or ERP found.</CommandEmpty>

        <CommandGroup heading="Quick Actions">
          <CommandItem onSelect={() => go('/admin/orders')}>
            <Sparkles className="mr-2 h-4 w-4 text-sky-500" />
            <span>Issue 7-Day Free Trial / Approve Pending Order</span>
          </CommandItem>
          <CommandItem onSelect={() => go('/admin/system/health')}>
            <ShieldCheck className="mr-2 h-4 w-4 text-emerald-500" />
            <span>Run Production Health &amp; Meta CAPI Check</span>
          </CommandItem>
          {mounted && (
            <CommandItem
              onSelect={() => {
                setTheme(theme === 'dark' ? 'light' : 'dark')
                onOpenChange(false)
              }}
            >
              {theme === 'dark' ? <Sun className="mr-2 h-4 w-4 text-amber-500" /> : <Moon className="mr-2 h-4 w-4 text-indigo-500" />}
              <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode</span>
            </CommandItem>
          )}
          <CommandItem
            onSelect={() => {
              onOpenChange(false)
              window.open('/', '_blank', 'noopener,noreferrer')
            }}
          >
            <ExternalLink className="mr-2 h-4 w-4 text-muted-foreground" />
            <span>Open Public ApexFlow Website</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Admin Navigation">
          {QUICK_ROUTES.map((item) => (
            <CommandItem key={item.path} onSelect={() => go(item.path)}>
              <item.icon className="mr-2 h-4 w-4 text-muted-foreground" />
              <span>{item.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Jump to ERP System">
          {FALLBACK_ERP_DATA.map((erp) => (
            <CommandItem key={erp.slug} onSelect={() => go(`/admin/erp/${erp.slug}`)}>
              <Boxes className="mr-2 h-4 w-4 text-primary" />
              <span>{erp.name}</span>
              <span className="ml-auto text-xs text-muted-foreground">{erp.industry}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
