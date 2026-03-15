import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST(request: NextRequest) {
  const apiKey =
    request.headers.get('x-api-key') ??
    request.headers.get('authorization')?.replace('Bearer ', '')

  if (!apiKey) {
    return NextResponse.json(
      { error: 'Missing API key. Send it as the X-Api-Key header.' },
      { status: 401 }
    )
  }

  const { data: project, error: projectError } = await supabaseAdmin
    .from('projects')
    .select('id')
    .eq('api_key', apiKey)
    .single()

  if (projectError || !project) {
    return NextResponse.json({ error: 'Invalid API key.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const { channel, title, description, emoji, tags } = body as Record<string, unknown>

  if (typeof channel !== 'string' || !channel.trim()) {
    return NextResponse.json({ error: '`channel` is required.' }, { status: 400 })
  }
  if (typeof title !== 'string' || !title.trim()) {
    return NextResponse.json({ error: '`title` is required.' }, { status: 400 })
  }

  const normalizedTags = Array.isArray(tags)
    ? (tags as unknown[]).filter((t) => typeof t === 'string')
    : []

  const { data: event, error: insertError } = await supabaseAdmin
    .from('events')
    .insert({
      project_id: project.id,
      channel: channel.trim().toLowerCase(),
      title: (title as string).trim(),
      description: typeof description === 'string' ? description.trim() || null : null,
      emoji: typeof emoji === 'string' ? emoji.trim() || null : null,
      tags: normalizedTags,
    })
    .select()
    .single()

  if (insertError) {
    return NextResponse.json({ error: 'Failed to store event.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, event }, { status: 201 })
}
