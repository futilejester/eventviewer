import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Api-Key, Authorization',
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders })
}

// GET — list all insights for a project (identified by API key)
export async function GET(request: NextRequest) {
  const apiKey =
    request.headers.get('x-api-key') ??
    request.headers.get('authorization')?.replace('Bearer ', '')

  if (!apiKey) {
    return NextResponse.json({ error: 'Missing API key.' }, { status: 401, headers: corsHeaders })
  }

  const { data: project, error: projectError } = await supabaseAdmin
    .from('projects').select('id').eq('api_key', apiKey).single()

  if (projectError || !project) {
    return NextResponse.json({ error: 'Invalid API key.' }, { status: 401, headers: corsHeaders })
  }

  const { data, error } = await supabaseAdmin
    .from('insights')
    .select('*')
    .eq('project_id', project.id)
    .order('updated_at', { ascending: false })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: corsHeaders })
  }

  return NextResponse.json({ insights: data }, { headers: corsHeaders })
}

// POST — create or update an insight by title (upsert)
export async function POST(request: NextRequest) {
  const apiKey =
    request.headers.get('x-api-key') ??
    request.headers.get('authorization')?.replace('Bearer ', '')

  if (!apiKey) {
    return NextResponse.json({ error: 'Missing API key.' }, { status: 401, headers: corsHeaders })
  }

  const { data: project, error: projectError } = await supabaseAdmin
    .from('projects').select('id').eq('api_key', apiKey).single()

  if (projectError || !project) {
    return NextResponse.json({ error: 'Invalid API key.' }, { status: 401, headers: corsHeaders })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400, headers: corsHeaders })
  }

  const { title, value } = body as Record<string, unknown>

  if (typeof title !== 'string' || !title.trim()) {
    return NextResponse.json({ error: '`title` is required.' }, { status: 400, headers: corsHeaders })
  }
  if (typeof value !== 'string' || !value.trim()) {
    return NextResponse.json({ error: '`value` is required.' }, { status: 400, headers: corsHeaders })
  }

  // Upsert: if (project_id, title) already exists → update value + updated_at
  const { data: insight, error: upsertError } = await supabaseAdmin
    .from('insights')
    .upsert(
      {
        project_id: project.id,
        title: title.trim(),
        value: value.trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'project_id,title' }
    )
    .select()
    .single()

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500, headers: corsHeaders })
  }

  return NextResponse.json({ ok: true, insight }, { status: 200, headers: corsHeaders })
}
