import { NextResponse } from 'next/server'
import { warmup } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Lightweight uncached endpoint to warm up the Neon database connection
export async function GET() {
  const start = Date.now()
  const ok = await warmup()
  return NextResponse.json(
    { ok, latencyMs: Date.now() - start },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  )
}
