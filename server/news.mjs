import fs from 'node:fs';
import crypto from 'node:crypto';
import { getJson, getText, pMap, withCache } from './http.mjs';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';

const FEEDS = [
  { key: 'bbc', name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/football/rss.xml' },
  {
    key: 'guardian',
    name: 'The Guardian',
    url: 'https://www.theguardian.com/football/rss',
    userAgent: 'curl/8.0',
  },
  { key: 'sky', name: 'Sky Sports', url: 'https://www.skysports.com/rss/11095' },
  { key: 'cbs', name: 'CBS Sports', url: 'https://www.cbssports.com/rss/headlines/soccer/' },
  { key: 'yahoo', name: 'Yahoo Sports', url: 'https://sports.yahoo.com/soccer/rss/' },
  {
    key: 'independent',
    name: 'The Independent',
    url: 'https://www.independent.co.uk/sport/football/rss',
  },
  { key: 'f365', name: 'Football365', url: 'https://www.football365.com/feed' },
  { key: 'talksport', name: 'talkSPORT', url: 'https://talksport.com/football/feed/' },
  { key: 'fourfourtwo', name: 'FourFourTwo', url: 'https://www.fourfourtwo.com/feeds.xml' },
  { key: 'sportingnews', name: 'Sporting News', url: 'https://www.sportingnews.com/us/rss/soccer' },
];

const ESPN_LEAGUES = [
  { slug: 'eng.1', label: 'Premier League' },
  { slug: 'esp.1', label: 'LALIGA' },
  { slug: 'uefa.champions', label: 'Champions League' },
  { slug: 'ita.1', label: 'Serie A' },
];

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ldquo: '\u201c',
  rdquo: '\u201d',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
};

export function decodeEntities(input = '') {
  return String(input)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(parseInt(num, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

export function stripHtml(input = '') {
  return decodeEntities(String(input).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function tagText(item, tag) {
  const match = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? decodeEntities(match[1]).trim() : '';
}

function attrFromTag(item, tag, attr) {
  const match = item.match(new RegExp(`<${tag}\\b[^>]*\\b${attr}=["']([^"']+)["'][^>]*>`, 'i'));
  return match ? decodeEntities(match[1]).trim() : '';
}

function clip(text, limit) {
  if (!text) return '';
  if (text.length <= limit) return text;
  return `${text.slice(0, limit - 1).trimEnd()}\u2026`;
}

function normalizeDate(value) {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}

function makeId(prefix, value) {
  return `${prefix}-${crypto.createHash('sha1').update(String(value)).digest('hex').slice(0, 12)}`;
}

function parseRss(xml, source) {
  const items = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
  return items
    .map((item) => {
      const title = stripHtml(tagText(item, 'title'));
      let link = tagText(item, 'link') || tagText(item, 'guid');
      link = link.replace(/&amp;/g, '&').trim();
      const rawDescription =
        tagText(item, 'description') || tagText(item, 'content:encoded') || '';
      const description = clip(stripHtml(rawDescription), 220);
      const published = normalizeDate(
        tagText(item, 'pubDate') || tagText(item, 'dc:date') || tagText(item, 'published'),
      );
      let image =
        attrFromTag(item, 'media:content', 'url') ||
        attrFromTag(item, 'media:thumbnail', 'url') ||
        attrFromTag(item, 'enclosure', 'url') ||
        attrFromTag(item, 'image', 'url') ||
        '';
      if (source.key === 'bbc' && image.includes('/240/')) {
        image = image.replace('/240/', '/976/');
      }
      let author = stripHtml(tagText(item, 'dc:creator') || tagText(item, 'author'));
      if (author.length > 60) author = '';
      const category =
        stripHtml(tagText(item, 'category')) ||
        stripHtml(tagText(item, 'dc:subject')).split(',')[0] ||
        'Football';
      if (!title || !link) return null;
      return {
        id: makeId(source.key, link),
        title,
        description,
        link,
        source: source.name,
        sourceKey: source.key,
        published,
        image: image || null,
        author: author || null,
        category,
      };
    })
    .filter(Boolean);
}

export function normalizeEspnArticle(article, source = 'ESPN', sourceKey = 'espn') {
  if (!article) return null;
  const title = stripHtml(article.headline || article.displayName || '');
  const link = article.links?.web?.href || article.link?.web?.href || article.link?.href || '';
  if (!title || !link) return null;
  const image =
    article.images?.[0]?.url ||
    article.images?.[0]?.href ||
    article.image?.default ||
    article.image?.url ||
    null;
  const description = clip(stripHtml(article.description || article.summary || ''), 220);
  return {
    id: makeId(sourceKey, link),
    title,
    description,
    link,
    source,
    sourceKey,
    published: normalizeDate(article.published || article.lastModified || article.date),
    image,
    author: article.byline || null,
    category: 'Football',
  };
}

async function fetchRssFeed(feed) {
  const xml = await getText(feed.url, {
    ttl: 300000,
    timeout: 11000,
    userAgent: feed.userAgent,
  });
  return parseRss(xml, feed);
}

async function fetchEspnFeed(entry) {
  const data = await getJson(`${SITE}/${entry.slug}/news`, { ttl: 300000, timeout: 11000 });
  return (data.articles || [])
    .map((article) => normalizeEspnArticle(article))
    .filter(Boolean);
}

function readFallback() {
  try {
    const file = new URL('./data/fallback-news.json', import.meta.url);
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function dedupeAndSort(articles) {
  const seenLinks = new Set();
  const seenTitles = new Set();
  const out = [];
  for (const article of articles) {
    if (!article) continue;
    const linkKey = article.link.split('#')[0].replace(/[?&](at_medium|at_campaign|output)=[^&]*/g, '');
    const titleKey = article.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seenLinks.has(linkKey) || seenTitles.has(titleKey)) continue;
    seenLinks.add(linkKey);
    seenTitles.add(titleKey);
    out.push(article);
  }
  return out.sort((a, b) => new Date(b.published) - new Date(a.published));
}

export async function getNews() {
  return withCache('news:all:v2', 240000, async () => {
    const tasks = [
      ...FEEDS.map((feed) => () => fetchRssFeed(feed)),
      ...ESPN_LEAGUES.map((entry) => () => fetchEspnFeed(entry)),
    ];
    const settled = await Promise.allSettled(tasks.map((task) => task()));
    let articles = [];
    settled.forEach((result) => {
      if (result.status === 'fulfilled' && Array.isArray(result.value)) {
        articles.push(...result.value);
      }
    });
    articles = dedupeAndSort(articles);
    let usingFallback = false;
    if (!articles.length) {
      articles = dedupeAndSort(readFallback());
      usingFallback = articles.length > 0;
    }
    const sources = [
      { key: 'bbc', name: 'BBC Sport' },
      { key: 'guardian', name: 'The Guardian' },
      { key: 'sky', name: 'Sky Sports' },
      { key: 'cbs', name: 'CBS Sports' },
      { key: 'yahoo', name: 'Yahoo Sports' },
      { key: 'independent', name: 'The Independent' },
      { key: 'f365', name: 'Football365' },
      { key: 'talksport', name: 'talkSPORT' },
      { key: 'fourfourtwo', name: 'FourFourTwo' },
      { key: 'sportingnews', name: 'Sporting News' },
      { key: 'espn', name: 'ESPN' },
    ].map((source) => ({
      ...source,
      count: articles.filter((article) => article.sourceKey === source.key).length,
    }));
    return {
      articles: articles.slice(0, 240),
      sources,
      total: articles.length,
      usingFallback,
      updatedAt: new Date().toISOString(),
    };
  });
}

export async function getLeagueNews(slug, limit = 6) {
  return withCache(`news:league:${slug}:${limit}`, 300000, async () => {
    try {
      const data = await getJson(`${SITE}/${slug}/news`, { ttl: 300000, timeout: 10000 });
      return (data.articles || [])
        .map((article) => normalizeEspnArticle(article))
        .filter(Boolean)
        .slice(0, limit);
    } catch {
      return [];
    }
  });
}

export async function getNewsForSearch(limit = 4) {
  try {
    const bundle = await getNews();
    return bundle.articles.slice(0, limit);
  } catch {
    return [];
  }
}

export { pMap };
