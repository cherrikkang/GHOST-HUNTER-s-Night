import { defineConfig, loadEnv } from 'vite'

function isPublishable(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true
  // Older and local projects can supply the legacy anon JWT.
  try {
    const parts = key.split('.')
    return parts.length === 3 && JSON.parse(Buffer.from(parts[1]!, 'base64url').toString()).role === 'anon'
  } catch {
    return false
  }
}

export default defineConfig(({ mode }) => {
  const key = loadEnv(mode, process.cwd(), 'VITE_SUPABASE_').VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (key && !isPublishable(key)) {
    throw Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable or legacy anon key.')
  }
  return {}
})
