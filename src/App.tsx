import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FeedItemList, type ListItem } from './components/FeedItemList';
import { LATEST, SourcePicker, type LoadState } from './components/SourcePicker';
import { fetchFeed, type Feed } from './lib/feeds';
import { SNAPSHOT_INDEX_FILE, type SnapshotIndex } from './lib/snapshot';
import { loadSetting, saveSetting } from './lib/storage';
import { plausibleDate, timeAgo } from './lib/time';
import { hostOf } from './lib/url';
import { SOURCES, type FeedSource } from './sources';

/**
 * Where the browser actually loads a source's feed from. Most feeds block
 * browsers with CORS, so:
 * - dev: the live feed through the Vite proxy (see vite.config.ts)
 * - production: the snapshot the deploy workflow saved next to the site
 *   (see scripts/fetch-feeds.ts), refreshed every 30 minutes
 */
function feedLocation(source: FeedSource): string {
  return import.meta.env.DEV
    ? `/feed-proxy?url=${encodeURIComponent(source.url)}`
    : `${import.meta.env.BASE_URL}feeds/${source.id}.xml`;
}

/** Some feeds return hundreds of items; only show the newest ones. */
const MAX_ITEMS = 50;
/** Items shown in the merged "latest" view. */
const MAX_LATEST_ITEMS = 100;

/**
 * Snapshots older than this get a "stale" warning. The deploy workflow runs
 * every 30 minutes, but GitHub drops scheduled runs under load, so allow a
 * few missed runs before flagging it.
 */
const STALE_AFTER_MS = 2 * 60 * 60_000;

const SELECTED_KEY = 'tnf:selected';
const COMPACT_KEY = 'tnf:compact';
const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

/** Newest first; undated items (or implausible future dates) last. */
function newestFirst(items: ListItem[], now: number): ListItem[] {
  const time = ({ item }: ListItem) => plausibleDate(item.published, now)?.getTime() ?? -Infinity;
  return items.toSorted((a, b) => time(b) - time(a));
}

/** The view to open with: the one picked last time, or "latest". */
function initialSelection(): string {
  const saved = loadSetting<string>(SELECTED_KEY, LATEST);
  return saved === LATEST || SOURCE_BY_ID.has(saved) ? saved : LATEST;
}

/** Current time, updated every minute so "3m ago" labels stay correct. */
function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function App() {
  const now = useNow();
  const [selectedId, setSelectedId] = useState(initialSelection);
  const [compact, setCompact] = useState(() => loadSetting(COMPACT_KEY, false));
  // Fetched feeds by source id. Kept while refreshing so the list doesn't disappear.
  const [feeds, setFeeds] = useState<Record<string, Feed>>({});
  // Sources currently loading or that failed; absent = idle.
  const [loadStates, setLoadStates] = useState<Record<string, LoadState>>({});
  // Production only: when the deployed feed snapshots were fetched.
  const [snapshot, setSnapshot] = useState<SnapshotIndex | null>(null);
  const inFlight = useRef(new Set<string>());
  const contentRef = useRef<HTMLDivElement>(null);

  // Each result is stored under its own source id, so overlapping requests
  // (e.g. switching views while "latest" loads) can't show the wrong feed.
  async function load(source: FeedSource, refresh: boolean) {
    if (inFlight.current.has(source.id)) return;
    inFlight.current.add(source.id);
    setLoadStates((s) => ({ ...s, [source.id]: { status: 'loading' } }));
    try {
      // `source.url` is still passed so relative links in the feed resolve against the real site.
      const feed = await fetchFeed(source.url, {
        proxy: () => feedLocation(source),
        // On refresh, skip the browser cache (GitHub Pages caches files for ~10 minutes).
        cache: refresh ? 'no-cache' : 'default',
      });
      setFeeds((f) => ({ ...f, [source.id]: feed }));
      setLoadStates((s) => {
        const next = { ...s };
        delete next[source.id];
        return next;
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setLoadStates((s) => ({ ...s, [source.id]: { status: 'error', message } }));
    } finally {
      inFlight.current.delete(source.id);
    }
  }

  async function loadSnapshotIndex(refresh: boolean) {
    if (import.meta.env.DEV) return; // dev reads live feeds; there are no snapshots
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}feeds/${SNAPSHOT_INDEX_FILE}`, {
        cache: refresh ? 'no-cache' : 'default',
      });
      if (response.ok) setSnapshot((await response.json()) as SnapshotIndex);
    } catch {
      // Only used for "updated 5m ago" labels; fine to go without.
    }
  }

  /** Switch view, fetching whatever it needs that isn't loaded yet. */
  function show(id: string, { refresh = false } = {}) {
    setSelectedId(id);
    saveSetting(SELECTED_KEY, id);
    const source = SOURCE_BY_ID.get(id);
    const needed = id === LATEST ? SOURCES : source ? [source] : [];
    for (const s of needed) {
      if (refresh || !feeds[s.id]) void load(s, refresh);
    }
    if (refresh) void loadSnapshotIndex(true);
  }

  function pick(id: string) {
    show(id);
    // If the user had scrolled down the previous feed, jump back to the top of the content.
    const content = contentRef.current;
    if (content && content.getBoundingClientRect().top < 0) content.scrollIntoView({ block: 'start' });
  }

  function toggleCompact() {
    setCompact(!compact);
    saveSetting(COMPACT_KEY, !compact);
  }

  // Start fetching the initial view once, on mount. This kicks off network requests
  // (an external system), so an effect is the right place; later loads come from clicks.
  // In dev, StrictMode runs effects twice; `inFlight` dedupes the requests.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    show(selectedId);
    void loadSnapshotIndex(false);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- intentionally only on mount
  }, []);

  const selectedSource = SOURCE_BY_ID.get(selectedId);
  const loadedIds = new Set(Object.keys(feeds));
  const updatedAt = snapshot ? new Date(snapshot.generatedAt) : null;
  const stale = updatedAt !== null && now - updatedAt.getTime() > STALE_AFTER_MS;

  const viewProps = { now, compact, onToggleCompact: toggleCompact };

  return (
    <main className="mx-auto min-h-svh max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-dashed border-crt-line pb-3 lg:mb-0">
        <h1 className="text-base font-bold tracking-wider text-crt-bright uppercase text-glow sm:text-lg">
          <span className="font-normal tracking-normal text-crt-dim normal-case">user@news:~$ </span>
          ./tech-news-feed
          <span aria-hidden="true" className="ml-0.5 motion-safe:animate-blink">
            _
          </span>
        </h1>
        <p className="text-[0.6875rem] text-crt-dim">
          {import.meta.env.DEV ? (
            'live feeds · dev proxy'
          ) : updatedAt ? (
            <>
              feeds updated{' '}
              <time dateTime={updatedAt.toISOString()} title={updatedAt.toLocaleString()}>
                {timeAgo(updatedAt, now)}
              </time>{' '}
              {stale ? (
                <span
                  className="text-crt-amber"
                  title="Feeds normally refresh every 30 minutes, but the last few scheduled updates didn't run. Items may be out of date."
                >
                  · stale, may be out of date
                </span>
              ) : (
                '· every 30 min'
              )}
            </>
          ) : null}
        </p>
      </header>

      {/* Picker on the left, feed on the right. On narrow screens the picker folds into a sticky bar. */}
      <div className="lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12">
        <SourcePicker
          selectedId={selectedId}
          selectedLabel={selectedSource?.name ?? 'latest'}
          onSelect={pick}
          loadedIds={loadedIds}
          loadStates={loadStates}
        />

        <div ref={contentRef} className="mt-2 min-w-0 scroll-mt-12 lg:mt-0 lg:scroll-mt-0">
          {selectedSource ? (
            <SingleFeedView
              {...viewProps}
              source={selectedSource}
              feed={feeds[selectedSource.id]}
              state={loadStates[selectedSource.id]}
              fetchedAt={snapshot?.feeds[selectedSource.id]?.fetchedAt}
              onRefresh={() => show(selectedSource.id, { refresh: true })}
            />
          ) : (
            <LatestView
              {...viewProps}
              feeds={feeds}
              loadStates={loadStates}
              onRefresh={() => show(LATEST, { refresh: true })}
            />
          )}
        </div>
      </div>
    </main>
  );
}

interface ViewProps {
  now: number;
  compact: boolean;
  onToggleCompact: () => void;
  onRefresh: () => void;
}

function SingleFeedView({
  source,
  feed,
  state,
  fetchedAt,
  now,
  compact,
  onToggleCompact,
  onRefresh,
}: ViewProps & {
  source: FeedSource;
  feed: Feed | undefined;
  state: LoadState | undefined;
  /** Production: when the deployed snapshot of this feed was fetched. */
  fetchedAt: string | undefined;
}) {
  const loading = state?.status === 'loading';
  const sourceHost = hostOf(feed?.link ?? source.url) ?? undefined;
  const items = feed
    ? newestFirst(
        feed.items.map((item, i) => ({ key: `${i}:${item.id}`, item, sourceHost })),
        now,
      ).slice(0, MAX_ITEMS)
    : [];

  return (
    <section>
      <ViewHeader
        title={
          feed?.link ? (
            <a href={feed.link} target="_blank" rel="noreferrer" className="hover:text-crt-amber">
              {feed.title || source.name}
            </a>
          ) : (
            feed?.title || source.name
          )
        }
        loading={loading}
        compact={compact}
        onToggleCompact={onToggleCompact}
        onRefresh={onRefresh}
      >
        {feed && (
          <p>
            {feed.items.length > MAX_ITEMS
              ? `newest ${MAX_ITEMS} of ${feed.items.length} items`
              : `${feed.items.length} items`}
            {fetchedAt && <> · fetched {timeAgo(new Date(fetchedAt), now)}</>}
            {feed.description && <span className="hidden sm:inline"> · {feed.description}</span>}
          </p>
        )}
      </ViewHeader>

      {state?.status === 'error' && (
        <ErrorBox>
          {feed ? 'refresh failed: ' : ''}
          {state.message}
        </ErrorBox>
      )}
      {!feed && loading && <Fetching>fetching {source.name}</Fetching>}
      {feed && (
        <div className={`transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <FeedItemList items={items} now={now} compact={compact} />
        </div>
      )}
    </section>
  );
}

/** Every source merged into one timeline, newest first. Fills in as feeds arrive. */
function LatestView({
  feeds,
  loadStates,
  now,
  compact,
  onToggleCompact,
  onRefresh,
}: ViewProps & {
  feeds: Record<string, Feed>;
  loadStates: Record<string, LoadState>;
}) {
  const items = newestFirst(
    SOURCES.flatMap((source) => {
      const feed = feeds[source.id];
      const sourceHost = hostOf(feed?.link ?? source.url) ?? undefined;
      return (feed?.items ?? []).map((item, i) => ({
        key: `${source.id}:${i}:${item.id}`,
        item,
        sourceName: source.name,
        sourceHost,
      }));
    }),
    now,
  ).slice(0, MAX_LATEST_ITEMS);

  const loadedCount = SOURCES.filter((s) => feeds[s.id]).length;
  const loadingCount = SOURCES.filter((s) => loadStates[s.id]?.status === 'loading').length;
  const failed = SOURCES.flatMap((s) => {
    const state = loadStates[s.id];
    return state?.status === 'error' ? [{ source: s, message: state.message }] : [];
  });

  return (
    <section>
      <ViewHeader
        title="latest"
        loading={loadingCount > 0}
        compact={compact}
        onToggleCompact={onToggleCompact}
        onRefresh={onRefresh}
      >
        <p>
          newest {MAX_LATEST_ITEMS} from all feeds · {loadedCount}/{SOURCES.length} loaded
          {loadingCount > 0 && <span className="text-crt-amber"> · {loadingCount} loading…</span>}
          {failed.length > 0 && <span className="text-crt-red"> · {failed.length} failed</span>}
        </p>
      </ViewHeader>

      {failed.length > 0 && (
        <details className="mt-3 text-[0.6875rem] text-crt-red">
          <summary className="cursor-pointer">show failed feeds</summary>
          <ul className="mt-1 space-y-1 pl-4">
            {failed.map(({ source, message }) => (
              <li key={source.id}>
                {source.name}: {message}
              </li>
            ))}
          </ul>
        </details>
      )}

      {items.length === 0 && loadingCount > 0 ? (
        <Fetching>fetching {SOURCES.length} feeds</Fetching>
      ) : (
        <FeedItemList items={items} now={now} compact={compact} />
      )}
    </section>
  );
}

const controlClass =
  'cursor-pointer tracking-wider uppercase hover:text-crt-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crt-amber';

/** View title, status line and controls. Sticks to the top of the column on wide screens. */
function ViewHeader({
  title,
  loading,
  compact,
  onToggleCompact,
  onRefresh,
  children,
}: Omit<ViewProps, 'now'> & { title: ReactNode; loading: boolean; children?: ReactNode }) {
  return (
    <div className="border-b border-dashed border-crt-line bg-crt-bg pt-2 pb-3 lg:sticky lg:top-0 lg:z-10 lg:pt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="min-w-0 text-lg font-bold text-crt-bright uppercase text-glow">## {title}</h2>
        <div className="flex shrink-0 gap-4 text-xs text-crt-dim">
          <button type="button" aria-pressed={compact} onClick={onToggleCompact} className={controlClass}>
            [{compact ? 'x' : ' '}] compact
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className={`${controlClass} disabled:cursor-wait disabled:text-crt-amber`}
          >
            {loading ? '[ loading… ]' : '[ refresh ]'}
          </button>
        </div>
      </div>
      <div className="mt-1 truncate text-[0.6875rem] text-crt-dim">{children}</div>
    </div>
  );
}

function Fetching({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mt-5 text-sm text-crt-amber">
      &gt; {children}
      <span aria-hidden="true" className="motion-safe:animate-blink">
        …
      </span>
    </p>
  );
}

function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-3 border border-crt-red/50 bg-crt-red/10 px-4 py-3 text-sm text-crt-red">
      ERR: {children}
    </p>
  );
}

export default App;
