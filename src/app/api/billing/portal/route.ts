import { NextRequest, NextResponse } from 'next/server'
import { getStripe, isStripeConfigured } from '@/lib/stripe'

/**
 * POST /api/billing/portal
 * Creates a self-serve Stripe Customer Billing Portal session so subscribed
 * ERP clients can download invoices, update cards, or change plans.
 */
export async function POST(req: NextRequest) {
  try {
    if (!isStripeConfigured) {
      return NextResponse.json(
        {
          success: false,
          message: 'Stripe Billing Portal activates once STRIPE_SECRET_KEY is set in Vercel.',
        },
        { status: 503 },
      )
    }

    const { email } = await req.json()
    if (!email || typeof email !== 'string') {
      return NextResponse.json({ success: false, message: 'Customer email is required.' }, { status: 400 })
    }

    const stripe = getStripe()
    if (!stripe) {
      return NextResponse.json({ success: false, message: 'Stripe client unavailable.' }, { status: 503 })
    }

    const customers = await stripe.customers.list({ email: email.trim().toLowerCase(), limit: 1 })
    const customer = customers.data[0]
    if (!customer) {
      return NextResponse.json(
        { success: false, message: 'No active Stripe billing account found for this email.' },
        { status: 404 },
      )
    }

    const returnUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'https://apexflowpk.vercel.app'}/pricing`
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: customer.id,
      return_url: returnUrl,
    })

    return NextResponse.json({
      success: true,
      url: portalSession.url,
    })
  } catch (error) {
    console.error('[Billing Portal] Error:', error)
    return NextResponse.json({ success: false, message: 'Unable to open billing portal.' }, { status: 500 })
  }
}
