'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { MessageCircle } from 'lucide-react'
import { trackMetaEvent } from '@/lib/meta-tracking'

const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID
const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '923074903277'

export function MetaPixelAndWhatsApp() {
  const pathname = usePathname()
  const isAdmin = pathname?.startsWith('/admin') || pathname?.startsWith('/login')

  const handleWhatsAppClick = () => {
    trackMetaEvent('Lead', {
      content_name: 'WhatsApp Sales Concierge',
      content_category: 'WhatsApp',
    })
  }

  return (
    <>
      {META_PIXEL_ID && (
        <Script id="apexflow-meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${META_PIXEL_ID}');
            fbq('track', 'PageView');
          `}
        </Script>
      )}

      {!isAdmin && (
        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
            'Hi ApexFlow! I would like a live demo and monthly subscription details for your ERP solutions.'
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleWhatsAppClick}
          aria-label="Chat with ApexFlow Sales on WhatsApp"
          className="fixed bottom-6 left-6 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-full text-sm font-semibold text-white shadow-lg transition-transform duration-200 hover:scale-105"
          style={{
            background: 'linear-gradient(135deg, #16A34A 0%, #25D366 100%)',
            boxShadow: '0 12px 28px rgba(37, 211, 102, 0.38)',
          }}
        >
          <MessageCircle className="w-5 h-5" />
          <span className="hidden sm:inline">WhatsApp Sales</span>
        </a>
      )}
    </>
  )
}
