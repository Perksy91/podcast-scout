import crypto from 'node:crypto';
import { decodeXmlEntities } from './opml.mjs';

function stripCdata(str = '') {
  return str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function stripHtml(str = '') {
  return decodeXmlEntities(stripCdata(str))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? stripCdata(m[1]).trim() : '';
}

function extractAttr(block, tagName, attrName) {
  const re = new RegExp(`<${tagName}\\b[^>]*\\b${attrName}=["']([^"']+)["'][^>]*>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

export function parseDurationSeconds(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);
  const parts = s.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

export function parseRssFeed(xml, show, maxEpisodes = 6) {
  const channelHeader = xml.split(/<item\b/i)[0] || xml;
  const channelTitle = stripHtml(extractTag(channelHeader, 'title'));
  const channelImage =
    extractAttr(channelHeader, 'itunes:image', 'href') ||
    extractTag(extractTag(channelHeader, 'image'), 'url') ||
    '';

  const items = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRegex.exec(xml)) !== null && items.length < maxEpisodes) {
    const block = m[1];
    const title = stripHtml(extractTag(block, 'title'));
    if (!title) continue;

    const pubDateStr = extractTag(block, 'pubDate') || extractTag(block, 'dc:date');
    const parsedDate = pubDateStr ? Date.parse(pubDateStr) : NaN;
    const pubDate = Number.isNaN(parsedDate) ? null : new Date(parsedDate).toISOString();

    const audioUrl = extractAttr(block, 'enclosure', 'url');
    const audioLength = Number(extractAttr(block, 'enclosure', 'length')) || 0;
    const audioType = extractAttr(block, 'enclosure', 'type') || 'audio/mpeg';
    const link = stripHtml(extractTag(block, 'link')) || audioUrl;
    const guid = stripHtml(extractTag(block, 'guid')) || audioUrl || `${show.id}:${title}`;
    const durationSec = parseDurationSeconds(extractTag(block, 'itunes:duration'));
    const rawDesc =
      extractTag(block, 'itunes:summary') ||
      extractTag(block, 'description') ||
      extractTag(block, 'content:encoded');
    const description = stripHtml(rawDesc).slice(0, 420);
    const episodeImage = extractAttr(block, 'itunes:image', 'href') || channelImage;

    const id = crypto.createHash('sha1').update(`${show.id}|${guid}`).digest('hex').slice(0, 14);
    items.push({
      id,
      showId: show.id,
      showTitle: show.needsTitle && channelTitle ? channelTitle : show.title,
      showCategory: show.category,
      title,
      pubDate,
      durationSec,
      description,
      audioUrl,
      audioLength,
      audioType,
      link,
      image: episodeImage,
      guid,
    });
  }

  return {
    channelTitle,
    channelImage,
    episodes: items,
  };
}

export async function fetchFeed(show, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(show.feedUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PodcastRadar/1.0 (+local)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) {
      return { ok: false, status: res.status, showId: show.id, episodes: [] };
    }
    const xml = await res.text();
    const parsed = parseRssFeed(xml, show, 15);
    return {
      ok: true,
      showId: show.id,
      channelTitle: parsed.channelTitle,
      channelImage: parsed.channelImage,
      episodes: parsed.episodes,
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err),
      showId: show.id,
      episodes: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAllFeeds(shows, concurrency = 14) {
  const results = [];
  let idx = 0;

  async function worker() {
    while (idx < shows.length) {
      const current = shows[idx++];
      const res = await fetchFeed(current);
      results.push(res);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, shows.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
