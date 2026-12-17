const maxBytes = 700_000
const photoId = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}'
const photoPath = new RegExp(`^/photos/(${photoId})(/image)?$`)
const encoder = new TextEncoder()

const json = (value, status = 200) => Response.json(value, { status })
const error = (status, message) => json({ error: message }, status)
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
const sample = () => crypto.getRandomValues(new Uint16Array(1))[0] / 65536

async function authorOf(request) {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') ?? '')?.[1]
  return token ? hex(await crypto.subtle.digest('SHA-256', encoder.encode(token))) : null
}

async function addressOf(request, secret) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(request.headers.get('CF-Connecting-IP') ?? 'local')))
}

async function readImage(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > maxBytes) return null
  const stream = request.body.getReader()
  const chunks = []
  let size = 0
  while (true) {
    const { done, value } = await stream.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await stream.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

function supportedJpeg(bytes) {
  const size = bytes.length
  if (size < 16 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[size - 2] !== 0xff || bytes[size - 1] !== 0xd9) return false
  const data = new DataView(bytes.buffer)
  let dimensions
  for (let offset = 2; offset + 4 <= size;) {
    if (bytes[offset++] !== 0xff) return false
    while (bytes[offset] === 0xff) offset++
    const marker = bytes[offset++]
    if (offset + 2 > size) return false
    const length = data.getUint16(offset)
    if (length < 2 || offset + length > size) return false
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8 || bytes[offset + 2] !== 8) return false
      dimensions = [data.getUint16(offset + 3), data.getUint16(offset + 5)]
    }
    if (marker === 0xda) return Boolean(dimensions?.every(side => side > 0 && side <= 1440))
    offset += length
  }
  return false
}

async function list(db, url, author) {
  const requested = url.searchParams.get('page')
  const page = requested === null ? null : Number(requested)
  if (page !== null && (!Number.isSafeInteger(page) || page < 1)) return error(400, 'Invalid page')
  const [selection, items] = await db.batch([
    db.prepare(`
      WITH target AS (
        SELECT COALESCE(MAX(CASE WHEN ?1 IS NULL OR page <= ?1 THEN page END), MIN(page), 1) AS selected FROM wall_posts
      )
      SELECT selected AS page, MAX(CASE WHEN page < selected THEN page END) AS previous,
        MIN(CASE WHEN page > selected THEN page END) AS next,
        COUNT(DISTINCT CASE WHEN page <= selected THEN page END) AS position,
        COUNT(DISTINCT page) AS total
      FROM target LEFT JOIN wall_posts ON TRUE GROUP BY selected
    `).bind(page),
    db.prepare(`
      SELECT id, x, y, tilt, color, shape, author = ?2 AS mine FROM wall_posts
      WHERE page = (SELECT COALESCE(MAX(CASE WHEN ?1 IS NULL OR page <= ?1 THEN page END), MIN(page), 1) FROM wall_posts)
      ORDER BY slot
    `).bind(page, author),
  ])
  return json({ ...selection.results[0], photos: items.results.map(photo => ({ ...photo, mine: Boolean(photo.mine) })) })
}

const reserve = `
  WITH latest AS (SELECT COALESCE(MAX(page), 1) AS page FROM wall_uploads),
  target AS (
    SELECT page + ((SELECT COUNT(*) FROM wall_posts WHERE wall_posts.page = latest.page) >= 8) AS page FROM latest
  ),
  slots(slot) AS (VALUES (0),(1),(2),(3),(4),(5),(6),(7)),
  spot AS (
    SELECT target.page, slots.slot FROM slots CROSS JOIN target
    WHERE NOT EXISTS (SELECT 1 FROM wall_posts WHERE page = target.page AND slot = slots.slot)
    ORDER BY random() LIMIT 1
  )
  INSERT INTO wall_posts (id, author, page, slot, x, y, tilt, color, shape)
  SELECT ?1, ?2, spot.page, spot.slot, 25 + (spot.slot % 4) * 16.5 + ?5,
    39 + CAST(spot.slot / 4 AS INTEGER) * 30 + ?6, ?7, ?8, ?9
  FROM spot
  WHERE NOT EXISTS (SELECT 1 FROM wall_uploads WHERE id = ?1)
    AND NOT EXISTS (SELECT 1 FROM wall_uploads WHERE author = ?2 AND posted_at > ?4 - 8000)
    AND (SELECT count(*) FROM wall_uploads WHERE ip_hash = ?3 AND posted_at > ?4 - 3600000) < 20
`

async function publish(request, env, id, author) {
  const db = env.WALL_DB
  const outcome = row => row.author !== author ? error(403, 'This photo belongs to someone else')
    : row.visible ? json({ id, page: row.page }) : error(410, 'This photo was deleted')
  const receipt = () => db.prepare(`
    SELECT author, page, EXISTS(SELECT 1 FROM wall_posts WHERE id = ?1) AS visible
    FROM wall_uploads WHERE id = ?1
  `).bind(id)
  const existing = await receipt().first()
  if (existing) return outcome(existing)
  if (!env.WALL_RATE_SECRET) return error(503, 'Upload service is not configured')
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'image/jpeg') return error(415, 'JPEG required')
  const data = await readImage(request)
  if (!data) return error(413, 'Image too large')
  if (!supportedJpeg(data)) return error(415, 'Invalid JPEG')
  const ip = await addressOf(request, env.WALL_RATE_SECRET)
  const now = Date.now()
  const results = await db.batch([
    db.prepare(reserve).bind(id, author, ip, now, sample() * 1.3 - .65, sample() * 6 - 3,
      sample() * 16 - 8, Math.floor(sample() * 4), sample() < .5 ? 'ghost' : 'star'),
    db.prepare(`
      INSERT INTO wall_images (id, jpeg)
      SELECT id, ?3 FROM wall_posts WHERE id = ?1 AND author = ?2
        AND NOT EXISTS (SELECT 1 FROM wall_uploads WHERE id = ?1)
    `).bind(id, author, data),
    db.prepare(`
      INSERT INTO wall_uploads (id, author, ip_hash, posted_at, page)
      SELECT id, author, ?3, ?4, page FROM wall_posts WHERE id = ?1 AND author = ?2
        AND NOT EXISTS (SELECT 1 FROM wall_uploads WHERE id = ?1)
    `).bind(id, author, ip, now),
    receipt(),
  ])
  const saved = results[3].results[0]
  return saved ? outcome(saved) : error(429, 'Upload limit reached')
}

async function route(request, env) {
  const url = new URL(request.url)
  const db = env.WALL_DB
  const match = photoPath.exec(url.pathname)
  if (request.method === 'GET' && url.pathname === '/photos') return list(db, url, await authorOf(request))
  if (!match) return error(404, 'Photo route not found')
  const [, id, image] = match
  if (image && request.method === 'GET') {
    const row = await db.prepare('SELECT jpeg FROM wall_images WHERE id = ?').bind(id).first()
    return row ? new Response(Uint8Array.from(row.jpeg), { headers: { 'Content-Type': 'image/jpeg' } }) : error(404, 'Image not found')
  }
  if (image || !['PUT', 'DELETE'].includes(request.method)) return error(405, 'Method not allowed')
  const author = await authorOf(request)
  if (!author) return error(401, 'Anonymous identity required')
  if (request.method === 'PUT') return publish(request, env, id, author)
  const removed = await db.prepare('DELETE FROM wall_posts WHERE id = ? AND author = ?').bind(id, author).run()
  if (removed.meta.changes) return new Response(null, { status: 204 })
  const receipt = await db.prepare('SELECT author FROM wall_uploads WHERE id = ?').bind(id).first()
  return receipt?.author === author ? new Response(null, { status: 204 }) : error(403, 'This photo belongs to someone else')
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    const allowed = (env.WALL_ORIGINS ?? '').split(',').map(value => value.trim())
    if (origin && !allowed.includes(origin)) return error(403, 'Origin not allowed')
    let response
    try {
      response = request.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await route(request, env)
    } catch (cause) {
      console.error('Hunter Wall request failed', cause)
      response = error(503, 'Hunter Wall is temporarily unavailable')
    }
    const headers = new Headers(response.headers)
    headers.set('Cache-Control', 'no-store')
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('Vary', 'Origin')
    if (origin) {
      headers.set('Access-Control-Allow-Origin', origin)
      headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
      headers.set('Access-Control-Allow-Methods', 'GET, PUT, DELETE, OPTIONS')
    }
    return new Response(response.body, { status: response.status, headers })
  },
}
