export interface FeedSource {
  /** Stable unique key. */
  id: string
  name: string
  url: string
  category: string
}

/** The feeds shown in the picker, grouped by `category` in this order. */
export const SOURCES: FeedSource[] = [
  // News
  { id: 'verge', name: 'The Verge', category: 'news', url: 'https://www.theverge.com/rss/index.xml' },
  { id: 'ars', name: 'Ars Technica', category: 'news', url: 'https://feeds.arstechnica.com/arstechnica/index' },
  { id: 'techcrunch', name: 'TechCrunch', category: 'news', url: 'https://techcrunch.com/feed/' },
  { id: 'wired', name: 'WIRED', category: 'news', url: 'https://www.wired.com/feed/rss' },
  { id: 'register', name: 'The Register', category: 'news', url: 'https://www.theregister.com/headlines.atom' },
  { id: 'engadget', name: 'Engadget', category: 'news', url: 'https://www.engadget.com/rss.xml' },
  { id: 'information', name: 'The Information', category: 'news', url: 'https://www.theinformation.com/feed' },
  { id: 'hackaday', name: 'Hackaday', category: 'news', url: 'https://hackaday.com/blog/feed/' },
  { id: 'servethehome', name: 'ServeTheHome', category: 'news', url: 'https://www.servethehome.com/feed/' },

  // Analysis
  { id: 'techreview', name: 'MIT Tech Review', category: 'analysis', url: 'https://www.technologyreview.com/feed/' },
  { id: 'spectrum', name: 'IEEE Spectrum', category: 'analysis', url: 'https://spectrum.ieee.org/feeds/feed.rss' },
  { id: 'restofworld', name: 'Rest of World', category: 'analysis', url: 'https://restofworld.org/feed/latest/' },
  { id: '404media', name: '404 Media', category: 'analysis', url: 'https://www.404media.co/rss/' },
  { id: 'atlantic', name: 'The Atlantic Tech', category: 'analysis', url: 'https://www.theatlantic.com/feed/channel/technology/' },
  { id: 'oneusefulthing', name: 'One Useful Thing', category: 'analysis', url: 'https://www.oneusefulthing.org/feed' },
  { id: 'zitron', name: 'Ed Zitron', category: 'analysis', url: 'https://www.wheresyoured.at/rss/' },

  // Culture
  { id: 'garbageday', name: 'Garbage Day', category: 'culture', url: 'https://www.garbageday.email/feed' },
  { id: 'usermag', name: 'User Mag', category: 'culture', url: 'https://www.usermag.co/feed' },
  { id: 'embedded', name: 'Embedded', category: 'culture', url: 'https://embedded.substack.com/feed' },
  { id: 'todayintabs', name: 'Today in Tabs', category: 'culture', url: 'https://www.todayintabs.com/feed' },
  { id: 'waxy', name: 'Waxy', category: 'culture', url: 'https://waxy.org/feed/' },
  { id: 'kottke', name: 'Kottke', category: 'culture', url: 'https://feeds.kottke.org/main' },
  { id: 'tedium', name: 'Tedium', category: 'culture', url: 'https://feed.tedium.co/' },
  { id: 'wiredculture', name: 'WIRED Culture', category: 'culture', url: 'https://www.wired.com/feed/category/culture/latest/rss' },
  { id: 'arsculture', name: 'Ars Culture', category: 'culture', url: 'https://arstechnica.com/culture/feed/' },
  { id: 'aftermath', name: 'Aftermath', category: 'culture', url: 'https://aftermath.site/rss' },

  // Developers
  { id: 'hn', name: 'Hacker News', category: 'dev', url: 'https://hnrss.org/frontpage' },
  { id: 'lobsters', name: 'Lobsters', category: 'dev', url: 'https://lobste.rs/rss' },
  { id: 'github', name: 'GitHub Blog', category: 'dev', url: 'https://github.blog/feed/' },
  { id: 'lwn', name: 'LWN.net', category: 'dev', url: 'https://lwn.net/headlines/rss' },
  { id: 'simonw', name: 'Simon Willison', category: 'dev', url: 'https://simonwillison.net/atom/everything/' },
  { id: 'phoronix', name: 'Phoronix', category: 'dev', url: 'https://www.phoronix.com/rss.php' },
  { id: 'pragmatic', name: 'Pragmatic Engineer', category: 'dev', url: 'https://newsletter.pragmaticengineer.com/feed' },
  { id: 'fowler', name: 'Martin Fowler', category: 'dev', url: 'https://martinfowler.com/feed.atom' },

  // Security
  { id: 'bleeping', name: 'BleepingComputer', category: 'security', url: 'https://www.bleepingcomputer.com/feed/' },
  { id: 'krebs', name: 'Krebs on Security', category: 'security', url: 'https://krebsonsecurity.com/feed/' },
  { id: 'thehackernews', name: 'The Hacker News', category: 'security', url: 'https://feeds.feedburner.com/TheHackersNews' },
  { id: 'darkreading', name: 'Dark Reading', category: 'security', url: 'https://www.darkreading.com/rss.xml' },
  { id: 'wiredsecurity', name: 'WIRED Security', category: 'security', url: 'https://www.wired.com/feed/category/security/latest/rss' },
  { id: 'therecord', name: 'The Record', category: 'security', url: 'https://therecord.media/feed' },

  // Privacy & digital rights
  { id: 'eff', name: 'EFF Deeplinks', category: 'privacy', url: 'https://www.eff.org/rss/updates.xml' },
  { id: 'epic', name: 'EPIC', category: 'privacy', url: 'https://epic.org/feed/' },
  { id: 'noyb', name: 'noyb', category: 'privacy', url: 'https://noyb.eu/en/rss' },
  { id: 'accessnow', name: 'Access Now', category: 'privacy', url: 'https://www.accessnow.org/feed/' },
  { id: 'openrights', name: 'Open Rights Group', category: 'privacy', url: 'https://www.openrightsgroup.org/feed/' },
  { id: 'citizenlab', name: 'Citizen Lab', category: 'privacy', url: 'https://citizenlab.ca/feed/' },
  { id: 'schneier', name: 'Schneier on Security', category: 'privacy', url: 'https://www.schneier.com/feed/atom/' },
  { id: 'tor', name: 'Tor Project', category: 'privacy', url: 'https://blog.torproject.org/rss.xml' },
  { id: 'signal', name: 'Signal', category: 'privacy', url: 'https://signal.org/blog/rss.xml' },
  { id: 'proton', name: 'Proton', category: 'privacy', url: 'https://proton.me/blog/feed' },
  { id: 'techdirt', name: 'Techdirt', category: 'privacy', url: 'https://www.techdirt.com/feed/' },
  { id: 'pluralistic', name: 'Pluralistic', category: 'privacy', url: 'https://pluralistic.net/feed/' },
]

/** Sources grouped by category, keeping the order above. */
export const SOURCES_BY_CATEGORY: [category: string, sources: FeedSource[]][] = [
  ...SOURCES.reduce((groups, source) => {
    groups.set(source.category, [...(groups.get(source.category) ?? []), source])
    return groups
  }, new Map<string, FeedSource[]>()),
]
