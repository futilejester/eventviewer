import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export type Project = {
  id: string
  name: string
  api_key: string
  created_at: string
}

export type Event = {
  id: string
  project_id: string
  channel: string
  title: string
  description: string | null
  emoji: string | null
  tags: string[]
  created_at: string
}

export type Insight = {
  id: string
  project_id: string
  title: string
  value: string
  updated_at: string
}
