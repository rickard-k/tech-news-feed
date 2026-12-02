/**
 * Fetch and parse RSS 2.0, RSS 1.0 (RDF) and Atom feeds in the browser.
 * Every format is turned into the same `Feed` / `FeedItem` shape.
 */

export type FeedFormat = 'rss' | 'atom';

export interface FeedItem {
  /** guid / id when present, otherwise the link or title. */
  id: string;
  title: string;
  link: string | null;
  published: Date | null;
  /** Short description. May contain HTML; sanitize before rendering. */
  summary: string | null;
  /** Full content (content:encoded / atom:content). May contain HTML. */
  content: string | null;
  author: string | null;
}

export interface Feed {
  format: FeedFormat;
  title: string;
  link: string | null;
  description: string | null;
  items: FeedItem[];
}

export interface FetchFeedOptions {
  signal?: AbortSignal;
  /**
   * Rewrites the URL before fetching. Use this to go through a CORS proxy,
   * e.g. `(url) => \`https://my-proxy.example/?url=${encodeURIComponent(url)}\``.
   */
  proxy?: (url: string) => string;
  /** Passed to fetch(); e.g. 'no-cache' to bypass the browser's HTTP cache. */
  cache?: RequestCache;
}

export class FeedError extends Error {
  url: string | undefined;

  constructor(message: string, url?: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'FeedError';
    this.url = url;
  }
}

/** Fetch a feed URL and parse it as RSS or Atom. */
export async function fetchFeed(
  url: string,
  options: FetchFeedOptions = {},
): Promise<Feed> {
  const requestUrl = options.proxy ? options.proxy(url) : url;

  let response: Response;
  try {
    response = await fetch(requestUrl, {
      signal: options.signal,
      cache: options.cache,
      headers: {
        Accept:
          'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError')
      throw error;
    // Browsers report CORS failures as generic network errors.
    throw new FeedError(
      `Network error fetching feed (possibly blocked by CORS): ${url}`,
      url,
      { cause: error },
    );
  }

  if (!response.ok) {
    throw new FeedError(
      `Failed to fetch feed (${response.status} ${response.statusText}): ${url}`,
      url,
    );
  }

  return parseFeed(await response.text(), url);
}

/** Fetch several feeds in parallel. Failed feeds are reported, not thrown. */
export async function fetchFeeds(
  urls: string[],
  options: FetchFeedOptions = {},
): Promise<{ feeds: Feed[]; errors: FeedError[] }> {
  const results = await Promise.allSettled(
    urls.map((url) => fetchFeed(url, options)),
  );
  const feeds: Feed[] = [];
  const errors: FeedError[] = [];
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') feeds.push(result.value);
    else
      errors.push(
        result.reason instanceof FeedError
          ? result.reason
          : new FeedError(String(result.reason), urls[i], {
              cause: result.reason,
            }),
      );
  });
  return { feeds, errors };
}

/**
 * Parse RSS or Atom XML into a `Feed`.
 * `baseUrl` is used to resolve relative links.
 */
export function parseFeed(xml: string, baseUrl?: string): Feed {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new FeedError('Feed is not valid XML', baseUrl);
  }

  const root = doc.documentElement;
  switch (root.localName) {
    case 'rss':
      return parseRss(root, child(root, 'channel'), baseUrl);
    case 'RDF': // RSS 1.0: <item>s are siblings of <channel>
      return parseRss(root, child(root, 'channel'), baseUrl);
    case 'feed':
      return parseAtom(root, baseUrl);
    default:
      throw new FeedError(
        `Unrecognized feed format: <${root.localName}>`,
        baseUrl,
      );
  }
}

function parseRss(
  root: Element,
  channel: Element | null,
  baseUrl?: string,
): Feed {
  if (!channel) throw new FeedError('RSS feed has no <channel>', baseUrl);

  // RSS 2.0 puts items inside <channel>; RSS 1.0 puts them under the root.
  const itemEls = [...children(channel, 'item'), ...children(root, 'item')];

  const items = itemEls.map((item): FeedItem => {
    const link = resolveUrl(text(item, 'link'), baseUrl);
    const title = text(item, 'title') ?? '';
    return {
      id: text(item, 'guid') ?? link ?? title,
      title,
      link,
      published: parseDate(text(item, 'pubDate') ?? text(item, 'date')), // date = dc:date
      summary: text(item, 'description'),
      content: text(item, 'encoded'), // content:encoded
      author: text(item, 'creator') ?? text(item, 'author'), // creator = dc:creator
    };
  });

  return {
    format: 'rss',
    title: text(channel, 'title') ?? '',
    link: resolveUrl(text(channel, 'link'), baseUrl),
    description: text(channel, 'description'),
    items,
  };
}

function parseAtom(feed: Element, baseUrl?: string): Feed {
  const items = children(feed, 'entry').map((entry): FeedItem => {
    const link = resolveUrl(atomLink(entry), baseUrl);
    const title = atomText(child(entry, 'title')) ?? '';
    return {
      id: text(entry, 'id') ?? link ?? title,
      title,
      link,
      published: parseDate(text(entry, 'published') ?? text(entry, 'updated')),
      summary: atomText(child(entry, 'summary')),
      content: atomText(child(entry, 'content')),
      author: atomAuthor(entry) ?? atomAuthor(feed),
    };
  });

  return {
    format: 'atom',
    title: atomText(child(feed, 'title')) ?? '',
    link: resolveUrl(atomLink(feed), baseUrl),
    description: atomText(child(feed, 'subtitle')),
    items,
  };
}

/** The `alternate` link (a <link> with no rel counts as alternate). */
function atomLink(el: Element): string | null {
  const links = children(el, 'link');
  const alternate = links.find(
    (l) => (l.getAttribute('rel') ?? 'alternate') === 'alternate',
  );
  return (alternate ?? links[0])?.getAttribute('href') ?? null;
}

function atomAuthor(el: Element): string | null {
  const author = child(el, 'author');
  return author ? text(author, 'name') : null;
}

/** Atom text constructs: type="text" | "html" | "xhtml". */
function atomText(el: Element | null): string | null {
  if (!el) return null;
  if (el.getAttribute('type') === 'xhtml') {
    const div = child(el, 'div');
    return (div ?? el).innerHTML.trim() || null;
  }
  return el.textContent?.trim() || null;
}

// Matching on localName ignores namespace prefixes (dc:, content:, atom:).
function children(el: Element, name: string): Element[] {
  return Array.from(el.children).filter((c) => c.localName === name);
}

function child(el: Element, name: string): Element | null {
  return children(el, name)[0] ?? null;
}

function text(el: Element, name: string): string | null {
  return child(el, name)?.textContent?.trim() || null;
}

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function resolveUrl(url: string | null, baseUrl?: string): string | null {
  if (!url) return null;
  try {
    return new URL(url, baseUrl).href;
  } catch {
    return url;
  }
}
