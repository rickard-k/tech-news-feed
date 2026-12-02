import { useRef, useState } from 'react';
import { fetchFeed, type Feed, type FeedItem } from './lib/feeds';
import { SOURCES_BY_CATEGORY, type FeedSource } from './sources';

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

/** Turn feed HTML into plain text. DOMParser doesn't run scripts or load images. */
function toPlainText(html: string | null): string {
  if (!html) return '';
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
  return text.replace(/\s+/g, ' ').trim();
}

/** Some feeds return hundreds of items; only show the newest ones. */
const MAX_ITEMS = 50;

/** Items sorted newest first; items without a date keep their feed order at the end. */
function newestFirst(items: FeedItem[]): FeedItem[] {
  return items.toSorted(
    (a, b) => (b.published?.getTime() ?? -Infinity) - (a.published?.getTime() ?? -Infinity),
  );
}

function excerpt(item: FeedItem, maxLength = 280): string {
  const text = toPlainText(item.summary ?? item.content);
  return text.length > maxLength ? `${text.slice(0, maxLength).trimEnd()}…` : text;
}

function App() {
  const [selected, setSelected] = useState<FeedSource | undefined>();
  // Feeds already fetched, by source id, so switching back is instant.
  const [cache, setCache] = useState<Record<string, Feed>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const inFlight = useRef<AbortController | null>(null);

  async function selectSource(source: FeedSource, { refresh = false } = {}) {
    setSelected(source);
    setError(undefined);
    // Cancel the previous request so a slow feed can't overwrite a newer pick.
    inFlight.current?.abort();
    if (cache[source.id] && !refresh) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    inFlight.current = controller;
    setLoading(true);
    try {
      // `source.url` is still passed so relative links in the feed resolve against the real site.
      const feed = await fetchFeed(source.url, {
        proxy: () => feedLocation(source),
        signal: controller.signal,
        // On refresh, skip the browser cache (GitHub Pages caches files for ~10 minutes).
        cache: refresh ? 'no-cache' : 'default',
      });
      setCache((c) => ({ ...c, [source.id]: feed }));
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setLoading(false);
      }
    }
  }

  const feed = selected ? cache[selected.id] : undefined;

  return (
    <main className="mx-auto min-h-svh max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
      <header className="mb-10 border-b border-dashed border-crt-line pb-6">
        <p className="text-sm text-crt-dim">user@news:~$ ./feed</p>
        <h1 className="mt-2 text-2xl font-bold tracking-wider text-crt-bright uppercase text-glow sm:text-3xl">
          &gt; Tech News Feed
          <span aria-hidden="true" className="ml-1 motion-safe:animate-blink">
            _
          </span>
        </h1>
      </header>

      {/* Picker on the left, feed on the right; stacked on narrow screens. */}
      <div className="lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12">
        <nav
          aria-label="Feed sources"
          className="space-y-5 lg:sticky lg:top-6 lg:max-h-[calc(100svh-3rem)] lg:self-start lg:overflow-y-auto lg:border-r lg:border-dashed lg:border-crt-line lg:pr-6"
        >
          {SOURCES_BY_CATEGORY.map(([category, sources]) => (
            <div key={category} className="flex flex-col gap-2">
              <h2 className="text-xs tracking-widest text-crt-dim uppercase">
                # {category}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {sources.map((source) => {
                  const active = selected?.id === source.id;
                  return (
                    <li key={source.id}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectSource(source)}
                        className={`cursor-pointer border px-2 py-1 text-xs tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crt-amber ${
                          active
                            ? 'border-crt-fg bg-crt-fg text-crt-bg'
                            : 'border-crt-line hover:border-crt-fg hover:text-crt-bright'
                        }`}
                      >
                        {source.name}
                        {cache[source.id] && !active && (
                          <span aria-label="(loaded)" className="ml-1 text-crt-dim">
                            ✓
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="mt-10 min-w-0 lg:mt-0">
          {!selected && (
            <p className="text-sm text-crt-dim">
              &gt; select a source to load its feed
            </p>
          )}

          {selected && loading && (
            <p role="status" className="text-sm text-crt-amber">
              &gt; fetching {selected.name}
              <span aria-hidden="true" className="motion-safe:animate-blink">…</span>
            </p>
          )}

          {error && (
            <p role="alert" className="border border-crt-red/50 bg-crt-red/10 px-4 py-3 text-sm text-crt-red">
              ERR: {error}
            </p>
          )}

          {feed && selected && !loading && (
            <section>
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-lg font-bold text-crt-bright uppercase text-glow">
                  ##{' '}
                  {feed.link ? (
                    <a href={feed.link} target="_blank" rel="noreferrer" className="hover:text-crt-amber">
                      {feed.title}
                    </a>
                  ) : (
                    feed.title
                  )}
                </h2>
                <button
                  type="button"
                  onClick={() => selectSource(selected, { refresh: true })}
                  className="shrink-0 cursor-pointer text-xs tracking-wider text-crt-dim uppercase hover:text-crt-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crt-amber"
                >
                  [ refresh ]
                </button>
              </div>
              {feed.description && <p className="mt-1 text-[0.8125rem] text-crt-dim">{feed.description}</p>}
              <p className="mt-1 text-[0.6875rem] text-crt-dim">
                {feed.items.length > MAX_ITEMS
                  ? `showing ${MAX_ITEMS} of ${feed.items.length} items`
                  : `${feed.items.length} items`}{' '}
                · format={feed.format}
              </p>

              <ol className="mt-5">
                {newestFirst(feed.items).slice(0, MAX_ITEMS).map((item, i) => (
                  <li
                    key={item.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 border-t border-dashed border-crt-line py-5"
                  >
                    <span className="text-sm leading-snug text-crt-dim sm:text-base">
                      [{String(i + 1).padStart(2, '0')}]
                    </span>
                    <h3 className="text-sm leading-snug font-semibold text-crt-bright sm:text-base">
                      {item.link ? (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noreferrer"
                          className="underline decoration-crt-line underline-offset-4 hover:text-crt-amber hover:decoration-crt-amber"
                        >
                          {toPlainText(item.title)}
                        </a>
                      ) : (
                        <span>{toPlainText(item.title)}</span>
                      )}
                    </h3>
                    <p className="col-start-2 mt-1 text-[0.6875rem] tracking-wide text-crt-amber/80">
                      {[item.author, item.published?.toLocaleString()].filter(Boolean).join(' // ')}
                    </p>
                    <p className="col-start-2 mt-2 text-[0.8125rem] leading-relaxed">{excerpt(item)}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

export default App;
