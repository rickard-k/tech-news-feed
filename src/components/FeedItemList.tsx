import type { FeedItem } from '../lib/feeds';
import { dayKey, dayLabel, plausibleDate, timeAgo } from '../lib/time';
import { hostOf } from '../lib/url';

/** Turn feed HTML into plain text. DOMParser doesn't run scripts or load images. */
function toPlainText(html: string | null): string {
  if (!html) return '';
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
  return text.replace(/\s+/g, ' ').trim();
}

function excerpt(item: FeedItem, maxLength = 280): string {
  const text = toPlainText(item.summary ?? item.content);
  return text.length > maxLength ? `${text.slice(0, maxLength).trimEnd()}…` : text;
}

/**
 * The item link's domain when it points away from the source's own site, e.g.
 * the article a Hacker News or Lobsters entry links to.
 */
function externalDomain(link: string | null, sourceHost: string | undefined): string | null {
  const host = hostOf(link);
  if (!host || !sourceHost) return null;
  const sameSite = host === sourceHost || host.endsWith(`.${sourceHost}`) || sourceHost.endsWith(`.${host}`);
  return sameSite ? null : host;
}

export interface ListItem {
  key: string;
  item: FeedItem;
  /** Shown in the meta line; used by the merged "latest" view. */
  sourceName?: string;
  /** The source's own hostname, to spot links to other sites. */
  sourceHost?: string;
}

interface FeedItemListProps {
  /** Already sorted newest first. */
  items: ListItem[];
  /** Current time, for relative dates ("3h ago"). */
  now: number;
  /** Headlines only. */
  compact: boolean;
}

/** Items grouped under day dividers ("--- today ---"), numbered across groups. */
export function FeedItemList({ items, now, compact }: FeedItemListProps) {
  const groups: { key: string; label: string; items: ListItem[] }[] = [];
  for (const listItem of items) {
    const date = plausibleDate(listItem.item.published, now);
    const key = date ? dayKey(date) : 'undated';
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(listItem);
    else groups.push({ key, label: date ? dayLabel(date, now) : 'undated', items: [listItem] });
  }

  let number = 0;
  return (
    <div className="mt-4">
      {groups.map((group) => {
        const start = number + 1;
        number += group.items.length;
        return (
          <section key={group.key} aria-label={group.label}>
            <h3 className="flex items-center gap-3 pt-4 pb-1 text-[0.6875rem] tracking-widest text-crt-dim uppercase">
              <span aria-hidden="true">---</span>
              {group.label}
              <span aria-hidden="true" className="h-px flex-1 border-t border-dashed border-crt-line" />
            </h3>
            <ol start={start}>
              {group.items.map(({ key, ...listItem }, i) => (
                <Item key={key} {...listItem} number={start + i} now={now} compact={compact} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function Item({
  item,
  sourceName,
  sourceHost,
  number,
  now,
  compact,
}: Omit<ListItem, 'key'> & { number: number; now: number; compact: boolean }) {
  const title = toPlainText(item.title) || '(untitled)';
  const domain = externalDomain(item.link, sourceHost);
  const date = plausibleDate(item.published, now);
  const text = compact ? '' : excerpt(item);

  return (
    <li
      className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 [overflow-wrap:anywhere] border-t border-dashed border-crt-line first:border-t-0 ${
        compact ? 'py-2' : 'py-5'
      }`}
    >
      <span className={`leading-snug text-crt-dim ${compact ? 'text-xs' : 'text-sm sm:text-base'}`}>
        [{String(number).padStart(2, '0')}]
      </span>
      <h4 className={`max-w-[70ch] leading-snug font-semibold text-crt-bright ${compact ? 'text-[0.8125rem]' : 'text-sm sm:text-base'}`}>
        {item.link ? (
          <a
            href={item.link}
            target="_blank"
            rel="noreferrer"
            className="underline decoration-crt-line underline-offset-4 hover:text-crt-amber hover:decoration-crt-amber"
          >
            {title}
          </a>
        ) : (
          <span>{title}</span>
        )}
        {domain && <span className="ml-2 text-[0.6875rem] font-normal text-crt-dim">({domain})</span>}
      </h4>
      <p className="col-start-2 mt-1 text-[0.6875rem] tracking-wide text-crt-amber/80">
        {[sourceName, item.author].filter(Boolean).join(' // ')}
        {date && (
          <>
            {(sourceName || item.author) && ' // '}
            <time dateTime={date.toISOString()} title={date.toLocaleString()}>
              {timeAgo(date, now)}
            </time>
          </>
        )}
      </p>
      {text && <p className="col-start-2 mt-2 max-w-[70ch] text-[0.8125rem] leading-relaxed">{text}</p>}
    </li>
  );
}
