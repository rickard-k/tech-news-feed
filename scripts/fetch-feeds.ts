/**
 * Download every feed in src/sources.ts to public/feeds/<id>.xml.
 *
 * The production site (GitHub Pages) is static and most feeds block browsers
 * with CORS, so the deploy workflow runs this on a schedule and ships the
 * files with the site. The app then reads them from its own origin.
 *
 *   npm run fetch-feeds
 *
 * If a feed can't be fetched and FALLBACK_BASE_URL is set (the deployed
 * site's feeds/ URL), the currently published copy is kept instead, so one
 * flaky feed doesn't disappear from the site until its next successful fetch.
 *
 * Also writes public/feeds/index.json with when each feed was last fetched
 * (see src/lib/snapshot.ts), so the site can show how old its data is.
 *
 * Requires Node 22.18+ (runs TypeScript directly).
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { SNAPSHOT_INDEX_FILE, type SnapshotIndex } from '../src/lib/snapshot.ts'
import { SOURCES, type FeedSource } from '../src/sources.ts'

const OUT_DIR = new URL('../public/feeds/', import.meta.url)
const TIMEOUT_MS = 20_000
const FALLBACK_BASE_URL = process.env.FALLBACK_BASE_URL?.replace(/\/?$/, '/')
const HEADERS = {
  Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
  // Some sites (e.g. TechCrunch) reject Node's default "node" User-Agent.
  'User-Agent': 'tech-news-feed/0.1 (RSS reader; +https://github.com/rickard-k/tech-news-feed)',
}

type Result = { source: FeedSource; status: 'fresh' | 'fallback' | 'failed'; detail?: string }

/** Cheap sanity check that we got a feed, not an HTML error/consent page. */
function looksLikeFeed(body: string): boolean {
  const head = body.slice(0, 2000)
  return /<(rss|feed|rdf:RDF)[\s>]/.test(head) && !/^\s*<!doctype html/i.test(head)
}

async function download(url: string): Promise<string> {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body = await response.text()
  if (!looksLikeFeed(body)) throw new Error('response is not an RSS/Atom feed')
  return body
}

async function fetchSource(source: FeedSource): Promise<Result> {
  const file = new URL(`${source.id}.xml`, OUT_DIR)
  try {
    await writeFile(file, await download(source.url))
    return { source, status: 'fresh' }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    if (FALLBACK_BASE_URL) {
      try {
        await writeFile(file, await download(`${FALLBACK_BASE_URL}${source.id}.xml`))
        return { source, status: 'fallback', detail }
      } catch {
        // No published copy either; report the original error below.
      }
    }
    return { source, status: 'failed', detail }
  }
}

/** The published index, so feeds kept via fallback keep their original fetch time. */
async function previousIndex(): Promise<SnapshotIndex | null> {
  if (!FALLBACK_BASE_URL) return null
  try {
    const response = await fetch(`${FALLBACK_BASE_URL}${SNAPSHOT_INDEX_FILE}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    return response.ok ? ((await response.json()) as SnapshotIndex) : null
  } catch {
    return null
  }
}

await mkdir(OUT_DIR, { recursive: true })
const [results, previous] = await Promise.all([Promise.all(SOURCES.map(fetchSource)), previousIndex()])

const now = new Date().toISOString()
const index: SnapshotIndex = { generatedAt: now, feeds: {} }
for (const { source, status } of results) {
  const fetchedAt = status === 'fresh' ? now : status === 'fallback' ? previous?.feeds[source.id]?.fetchedAt : undefined
  if (fetchedAt) index.feeds[source.id] = { fetchedAt }
}
await writeFile(new URL(SNAPSHOT_INDEX_FILE, OUT_DIR), JSON.stringify(index, null, 2))

const inActions = process.env.GITHUB_ACTIONS === 'true'
for (const { source, status, detail } of results) {
  if (status === 'fresh') continue
  const message =
    status === 'fallback'
      ? `${source.name}: ${detail}; kept the previously published copy`
      : `${source.name}: ${detail}`
  // ::warning:: shows up as an annotation on the workflow run.
  console.log(inActions ? `::warning title=Feed ${status}::${message}` : `[${status}] ${message}`)
}

const count = (status: Result['status']) => results.filter((r) => r.status === status).length
console.log(`Feeds: ${count('fresh')} fresh, ${count('fallback')} fallback, ${count('failed')} failed (${SOURCES.length} total)`)

// If nothing could be fetched it's most likely a network problem on our side:
// fail so the workflow doesn't deploy a site with no feeds.
if (count('fresh') + count('fallback') === 0) process.exit(1)
