/**
 * feeds/index.json, written by scripts/fetch-feeds.ts next to the feed
 * snapshots. Tells the production site how old each saved feed is.
 */
export interface SnapshotIndex {
  /** When the fetch script ran (ISO 8601). */
  generatedAt: string;
  /** Per source id: when that feed was last fetched successfully. */
  feeds: Record<string, { fetchedAt: string }>;
}

export const SNAPSHOT_INDEX_FILE = 'index.json';
