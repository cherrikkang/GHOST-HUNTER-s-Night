import type { SupabaseClient } from '@supabase/supabase-js'

type PhotoRow = {
  id: string
  filePath: string
  x: number
  y: number
  tilt: number
  color: number
  shape: 'ghost' | 'star'
  mine: boolean
}

export type WallPhoto = PhotoRow & { imageUrl: string }

export type WallPage = {
  page: number
  previous: number | null
  next: number | null
  position: number
  total: number
  photos: WallPhoto[]
}

type PageRow = Omit<WallPage, 'photos'> & { photos: PhotoRow[] }
type Reservation = { state: 'uploading' | 'resetting' | 'published'; filePath: string; page: number | null }
type WallError = { code?: string; status?: number; statusCode?: string; message?: string }

const projectUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const publicKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()
const bucket = 'hunter-wall'
const maxBytes = 700_000
const signedUrlSeconds = 900
let connection: Promise<SupabaseClient> | undefined
let signingIn: Promise<void> | undefined
let cleanup: Promise<void> | undefined

function connect() {
  return connection ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(projectUrl, publicKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    }),
  ).catch(error => {
    connection = undefined
    throw error
  })
}

function issue(error: WallError, fallback = 'Hunter Wall에 연결하지 못했어요. 다시 시도해 주세요.') {
  const status = Number(error.status ?? error.statusCode)
  if (error.code === 'PT429' || status === 429) return Error('연속으로 게시할 수 없어요. 잠시 뒤 다시 시도해 주세요.')
  if (status === 413) return Error('사진 용량이 너무 커요. 다시 시도해 주세요.')
  if (error.code === '42501' || status === 403) return Error('이 사진을 관리할 권한이 없어요.')
  if (error.code === 'PT410') return Error('이미 삭제한 사진이에요. 새로 촬영한 사진을 게시할 수 있어요.')
  if (error.message === 'wall_already_published') return Error('이미 게시한 촬영 결과예요. 새로 촬영한 사진을 게시할 수 있어요.')
  if (error.message === 'wall_delete_incomplete') return Error('게시판에서 사진을 숨겼어요. 파일 삭제를 다시 시도해 주세요.')
  return Error(fallback)
}

async function requireAuthor(client: SupabaseClient, create = false) {
  const { data } = await client.auth.getSession()
  if (data.session) return
  if (!create) throw Error('이 브라우저에서 작성자 정보를 확인할 수 없어요.')

  async function signIn() {
    if ((await client.auth.getSession()).data.session) return
    const { data: auth, error } = await client.auth.signInAnonymously()
    if (error) throw issue(error, '익명 인증을 시작하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    if (!auth.session) throw Error('이 브라우저에서 작성자 정보를 저장할 수 없어요.')
  }

  signingIn ??= (navigator.locks ? navigator.locks.request('hunter-wall-anonymous-sign-in', signIn) : signIn())
    .finally(() => { signingIn = undefined })
  await signingIn
}

async function hashPhoto(image: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await image.arrayBuffer())
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function remove(client: SupabaseClient, id: string, expired = false) {
  const args = { p_id: id, p_expired: expired }
  const { data: path, error: beginError } = await client.rpc('hunter_wall_start_delete', args)
  if (beginError) throw issue(beginError)
  if (!path) return
  // An unsuccessful response may still have removed the file. Only the
  // database can confirm absence and finish removing the hidden post.
  await client.storage.from(bucket).remove([path]).catch(() => undefined)
  const { error } = await client.rpc('hunter_wall_finish_delete', { p_id: id })
  if (error) throw issue(error)
}

function retryIncompleteDeletes(client: SupabaseClient) {
  cleanup ??= (async () => {
    if (!(await client.auth.getSession()).data.session) return
    const { data, error } = await client.rpc('hunter_wall_recoveries')
    if (error || !data) return
    for (const id of data as string[]) {
      await remove(client, id, true).catch(() => undefined)
    }
  })().catch(() => undefined).finally(() => { cleanup = undefined })
}

export const wallClient = {
  connected: !!(projectUrl && publicKey),
  async list(page: number | undefined, signal: AbortSignal): Promise<WallPage> {
    const client = await connect()
    const { data, error } = await client.rpc('hunter_wall_page', { p_page: page ?? null }).abortSignal(signal)
    if (error) throw issue(error)
    const result = data as PageRow
    if (!result.photos.length || signal.aborted) {
      if (!signal.aborted) retryIncompleteDeletes(client)
      return { ...result, photos: [] }
    }
    const { data: urls, error: signError } = await client.storage.from(bucket)
      .createSignedUrls(result.photos.map(photo => photo.filePath), signedUrlSeconds)
    if (signError) throw issue(signError)
    if (!signal.aborted) retryIncompleteDeletes(client)
    const byPath = new Map(urls.map(entry => [entry.path, entry.signedUrl]))
    const photos = result.photos.flatMap(photo => {
      const imageUrl = byPath.get(photo.filePath)
      return imageUrl ? [{ ...photo, imageUrl }] : []
    })
    return { ...result, photos }
  },
  async image(filePath: string) {
    const client = await connect()
    const { data, error } = await client.storage.from(bucket).createSignedUrl(filePath, signedUrlSeconds)
    if (error) throw issue(error, '사진을 다시 불러오지 못했어요.')
    return data.signedUrl
  },
  async download(filePath: string, signal: AbortSignal) {
    const client = await connect()
    const { data, error } = await client.storage.from(bucket).download(filePath, {}, { signal })
    if (error) throw issue(error, '사진을 저장하지 못했어요. 다시 시도해 주세요.')
    return data
  },
  async publish(id: string, image: Blob): Promise<{ id: string; page: number }> {
    const client = await connect()
    await requireAuthor(client, true)
    const args = { p_id: id, p_hash: await hashPhoto(image) }
    const reserve = async () => {
      const { data, error } = await client.rpc('hunter_wall_reserve', args)
      if (error) throw issue(error)
      return data as Reservation
    }
    let reservation = await reserve()
    const storage = client.storage.from(bucket)
    if (reservation.state === 'resetting') {
      await storage.remove([reservation.filePath]).catch(() => undefined)
      reservation = await reserve()
      if (reservation.state === 'resetting') throw Error('이전 업로드를 정리하지 못했어요. 다시 시도해 주세요.')
    }
    if (reservation.state === 'published' && reservation.page !== null) return { id, page: reservation.page }

    // Never overwrite a stored object. A retry may find the previous upload
    // even if its response was lost. Finalize checks its reserved path and owner.
    let uploadError: WallError | null = null
    try {
      const uploaded = await storage.upload(reservation.filePath, image, {
        cacheControl: '0', contentType: 'image/jpeg', upsert: false,
      })
      uploadError = uploaded.error
    } catch { uploadError = {} }
    const { data, error } = await client.rpc('hunter_wall_finalize', args)
    if (error) throw issue(error.message === 'wall_file_missing' && uploadError ? uploadError : error,
      '사진을 게시하지 못했어요. 다시 시도해 주세요.')
    return data as { id: string; page: number }
  },
  async remove(id: string) {
    const client = await connect()
    await requireAuthor(client)
    await remove(client, id)
  },
}

export async function compressWallPhoto(blob: Blob) {
  const bitmap = await createImageBitmap(blob)
  try {
    const ratio = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const context = canvas.getContext('2d', { alpha: false })!
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [.9, .82, .72]) {
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (jpeg && jpeg.size <= maxBytes) return jpeg
    }
    throw Error('사진 용량을 줄이지 못했어요. 다시 시도해 주세요.')
  } finally {
    bitmap.close()
  }
}
