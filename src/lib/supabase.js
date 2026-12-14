import { createClient } from '@supabase/supabase-js'

// The single Supabase client for the whole app.
// Only the publishable (anon) key is used here. Never the service_role key.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env and fill in the values.',
  )
}

export const supabase = createClient(url, key)
