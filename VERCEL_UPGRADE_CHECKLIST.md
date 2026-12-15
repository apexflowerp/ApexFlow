# ApexFlow Vercel Production Upgrade Checklist

All code upgrades are complete inside `c:\Users\E-com\Documents\LASTLOOK\ApexFlow\`.

## 1. Summary of Enhancements Applied
1. **Multi-Currency Stripe Subscriptions (`src/app/api/checkout/create/route.ts`):**
   - Fixed Stripe `payment_method_types` (uses `['card']`, which natively enables Apple Pay & Google Pay in Stripe Checkout).
   - Fixed currency handling so international clients are billed in their selected currency (`USD`, `EUR`, `GBP`, `AED`, `SAR`, `PKR`, etc.) in `mode: 'subscription'` with promotion codes enabled.
2. **Safepay Pakistan Live PKR Checkout (`src/app/api/checkout/create/route.ts`):**
   - Added real Safepay PK checkout session initiation for PKR JazzCash/EasyPaisa payments (automatically falls back to sandbox when `SAFEPAY_API_KEY` is unset).
3. **Full SaaS Subscription Webhook Lifecycle (`src/app/api/webhooks/stripe/route.ts`):**
   - Added handlers for `invoice.paid` (monthly/annual renewals), `invoice.payment_failed` (`past_due`), and `customer.subscription.deleted` (`cancelled`).
4. **Customer Self-Serve Billing Portal (`src/app/api/billing/portal/route.ts`):**
   - Added `POST /api/billing/portal` so subscribed clients can manage cards, download PDF invoices, and upgrade/cancel plans directly via Stripe Billing Portal.
5. **Meta Pixel + Server-Side Meta Conversions API (CAPI) + WhatsApp Concierge:**
   - Added `src/lib/meta-tracking.ts`, `src/app/api/meta-capi/route.ts`, and `src/components/shared/meta-pixel-and-whatsapp.tsx`.
   - Added Open Graph & Twitter Card metadata in `src/app/layout.tsx` for rich Facebook/Instagram/WhatsApp link previews.
   - Wired `Subscribe` Meta tracking into `src/components/checkout/checkout-modal.tsx` and `Lead` tracking into the floating WhatsApp Sales button (`+92 307 4903277`).
6. **UI & Pricing Bug Fixes:**
   - Fixed the Custom Module Builder subtotal bug in `src/components/pages/erp-detail-page.tsx` (`individualTotal - discount = totalPrice`).
   - Fixed 6-step progress bar clipping on `1280x800` and Step 4 dark-mode input contrast in `src/components/checkout/checkout-modal.tsx`.

## 2. Environment Variables to Set in Vercel → Project Settings → Environment Variables
- `NEXT_PUBLIC_APP_URL` = `https://apexflowpk.vercel.app` (or your custom domain)
- `NEXT_PUBLIC_WHATSAPP_NUMBER` = `923074903277`
- **Stripe (Global Auto-Subscriptions):**
  - `STRIPE_SECRET_KEY` (`sk_live_...` or `sk_test_...`)
  - `STRIPE_PUBLISHABLE_KEY` (`pk_live_...` or `pk_test_...`)
  - `STRIPE_WEBHOOK_SECRET` (`whsec_...` pointing to `https://apexflowpk.vercel.app/api/webhooks/stripe`)
- **Safepay Pakistan (PKR Local Payments):**
  - `SAFEPAY_API_KEY`
  - `SAFEPAY_ENV` = `production` (or `sandbox`)
- **Meta Ads Tracking (Facebook & Instagram):**
  - `NEXT_PUBLIC_META_PIXEL_ID`
  - `META_PIXEL_ID`
  - `META_CAPI_ACCESS_TOKEN`

## 3. Push to GitHub to Auto-Deploy on Vercel
Upload/commit the updated files in `c:\Users\E-com\Documents\LASTLOOK\ApexFlow\` to `https://github.com/apexflowerp/ApexFlow` (and remember to switch the repo back to **Private** once pushed!). Vercel will automatically run `prisma generate && next build` and deploy live.
