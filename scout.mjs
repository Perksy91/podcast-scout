import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchFeed } from './lib/rss.mjs';
import { decodeXmlEntities } from './lib/opml.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, 'episodes.json');

// Tip-of-the-spear shows from Kyle's OPML: singular minds, creators, frontier science, deep history
const CORE_FEEDS = [
  { id: 'tim-ferriss', title: 'The Tim Ferriss Show', weight: 24, feedUrl: 'https://rss.art19.com/tim-ferriss-show', ytChannelId: 'UCznv7Vf9nBdJYvBagFdAHWw' },
  { id: 'tetragrammaton', title: 'Tetragrammaton with Rick Rubin', weight: 26, feedUrl: 'https://feeds.megaphone.fm/tetragrammaton' },
  { id: 'rich-roll', title: 'The Rich Roll Podcast', weight: 20, feedUrl: 'https://feeds.megaphone.fm/the-rich-roll-podcast' },
  { id: 'moonshots', title: 'Moonshots with Peter Diamandis', weight: 22, feedUrl: 'https://feeds.megaphone.fm/DVVTS2890392624', ytChannelId: 'UCvJJ_dzjViJCoLf5uKUTwoA' },
  { id: 'rogan', title: 'The Joe Rogan Experience', weight: 14, feedUrl: 'https://feeds.megaphone.fm/GLT1412515089', ytChannelId: 'UCzQUP1qoWDoEbmsQxvdjxgQ' },
  { id: 'huberman', title: 'Huberman Lab', weight: 14, feedUrl: 'https://feeds.megaphone.fm/hubermanlab', ytChannelId: 'UC2D2CMWXMOVWx7giW1n3LIg' },
  { id: 'game-designer', title: 'Think Like A Game Designer', weight: 22, feedUrl: 'https://api.substack.com/feed/podcast/1945614/s/82824.rss' },
  { id: 'rest-is-science', title: 'The Rest Is Science', weight: 22, feedUrl: 'https://feeds.megaphone.fm/GLT6907573392' },
  { id: 'big-brains', title: 'Big Brains', weight: 20, feedUrl: 'https://feeds.simplecast.com/4FF7CAnQ' },
  { id: 'hardcore-history', title: "Dan Carlin's Hardcore History", weight: 26, feedUrl: 'https://feeds.feedburner.com/dancarlin/history?format=xml' },
  { id: 'fall-civ', title: 'Fall of Civilizations Podcast', weight: 26, feedUrl: 'https://anchor.fm/s/101adcf44/podcast/rss' },
  { id: '500-songs', title: 'A History of Rock Music in 500 Songs', weight: 22, feedUrl: 'https://500songs.com/feed/podcast/' },
  { id: 'doac', title: 'The Diary Of A CEO', weight: 10, feedUrl: 'https://rss2.flightcast.com/xmsftuzjjykcmqwolaqn6mdn', ytChannelId: 'UCGq-a57w-aPwyi3pW7XLiHw' },
  // Outside singular-mind shows not in Kyle's current Pocket Casts list
  { id: 'tyler-cowen', title: 'Conversations with Tyler', weight: 24, outside: true, feedUrl: 'https://rss.libsyn.com/shows/137081/destinations/850607.xml' },
  { id: 'founders', title: 'Founders', weight: 24, outside: true, feedUrl: 'https://feeds.megaphone.fm/DSLLC6297708582' },
  { id: 'knowledge-project', title: 'The Knowledge Project', weight: 22, outside: true, feedUrl: 'https://feeds.megaphone.fm/FSMI7575968096' },
  { id: 'mindscape', title: "Sean Carroll's Mindscape", weight: 24, outside: true, feedUrl: 'https://rss.libsyn.com/shows/604590/destinations/5264190.xml' },
];

// Hard blocklist: NO generic self-help/habits/optimization, NO doomer clickbait, NO ancient-world Rogan,
// NO inconsequential drama/sports/MMA, NO NYT/Ezra Klein/partisan news
const BLOCK_RE = /\b(rewire your subconscious|small habits|how to be happy|morning routine|self-improvement|self-help|life coach|manifest|optimize your|productivity|how to get unstuck|dry january|plant-based nutrition|guide to|q&a with tim|essentials:|bitesize|most replayed moment|trailer|preview|bonus clip|world.{0,12}end|end of the world|collapse|meltdown|crash is coming|apocalypse|extinction|doomsday|ww3|world war|terrifying warning|deadly crisis|we are doomed|ancient (world|civilization|egypt|aliens|apocalypse)|atlantis|graham hancock|younger dryas|gobekli|pyramids? mystery|tyson fury|mma show|ufc|fight companion|boxing|gossip|feud|celebrity drama|ezra klein|new york times|the daily|deportations|schumer|democrats|republicans|trump vs|election|dating|love life|your 20s)\b/i;

// Tip-of-the-spear signal: singular minds, creators, breakthroughs, frontier science, wild real stories
const SPEAR_RE = /\b(breakthrough|single-day treatment|eliminated my anxiety|superintelligence|post-encryption|quantum|physics|cosmos|consciousness|jhana|power of now|case against reality|psychedelic|ibogaine|game design|magic: the gathering|video game|novelist|author|writer|filmmaker|director|musician|composer|architect|artist|inventor|fighter jet|695 mph|civilization|subjugation|world-building|originality|eckhart tolle|henry shukman|alain de botton|jon batiste|kegan gill|jonathan downar|donald hoffman|ken burns|sebastian junger|rick rubin|craig mod|pierce brown|dave friedberg|dario amodei|jason fried)\b/i;

const LANE_PATTERNS = {
  frontier: /\b(breakthrough|single-day treatment|quantum|physics|cosmos|consciousness|jhana|power of now|reality|psychedelic|ibogaine|superintelligence|post-encryption|neuroscience|brain|science|ai|encryption|uap|ufo|eckhart tolle|henry shukman|jonathan downar|dario amodei|dave friedberg)\b/i,
  craft: /\b(game design|video game|writer|author|novelist|filmmaker|director|musician|composer|song|rock music|cinema|architect|artist|originality|world-building|gliding|planning|jason fried|jon batiste|alain de botton|pierce brown|rick rubin|tetragrammaton)\b/i,
};

function classifyLane(text) {
  if (LANE_PATTERNS.craft.test(text)) return 'craft';
  if (LANE_PATTERNS.frontier.test(text)) return 'frontier';
  return 'stories';
}

function median(nums) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function cleanTokens(str = '') {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !['with', 'from', 'that', 'this', 'about', 'what', 'your', 'into', 'episode', 'show', 'podcast'].includes(w));
}

async function fetchYouTubeOutliers(channelId) {
  if (!channelId) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'PodcastScout/1.0' },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const entries = [];
    const entryRe = /<entry>([\s\S]*?)<\/entry>/gi;
    let m;
    while ((m = entryRe.exec(xml)) !== null) {
      const block = m[1];
      const title = decodeXmlEntities((block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').trim());
      const videoId = (block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i)?.[1] || '').trim();
      const views = Number(block.match(/views="(\d+)"/i)?.[1] || 0);
      const published = (block.match(/<published>([^<]+)<\/published>/i)?.[1] || '').trim();
      if (title && views > 0) {
        entries.push({ title, videoId, views, published, tokens: new Set(cleanTokens(title)) });
      }
    }
    const med = median(entries.map((e) => e.views));
    return entries.map((e) => ({
      ...e,
      medianViews: med,
      multiplier: med > 0 ? Math.round((e.views / med) * 10) / 10 : 1,
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function formatViews(v) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}K`;
  return String(v);
}

// Curated Tip-of-the-Spear All-Timers & Science/Craft Award Winners (zero self-help, zero drama)
const CURATED_STANDOUTS = [
  {
    id: 'curated-sam-alain',
    showTitle: 'Making Sense with Sam Harris',
    title: "What's Missing From Modern Life? (with Alain de Botton)",
    lane: 'craft',
    badge: 'Word-of-Mouth Rave',
    why: 'Philosopher and writer Alain de Botton looking at modern secular life from a totally different angle: why beauty, architecture, and ritual matter to existence.',
    durationMin: 74,
    pubDate: '2025-10-15T12:00:00.000Z',
    source: 'buzz',
    score: 96,
    pocketCastsQuery: 'Making Sense Sam Harris Alain de Botton',
    image: '',
  },
  {
    id: 'curated-ferriss-batiste',
    showTitle: 'The Tim Ferriss Show',
    title: '#775: Jon Batiste on Originality, Grief, and Seeing Music Differently',
    lane: 'craft',
    badge: 'Reddit All-Timer',
    why: 'A singular musical mind talking about originality, art as communion, and playing an impromptu musical closer that stopped listeners cold.',
    durationMin: 118,
    pubDate: '2025-02-12T12:00:00.000Z',
    source: 'buzz',
    score: 95,
    pocketCastsQuery: 'Tim Ferriss Jon Batiste 775',
    image: '',
  },
  {
    id: 'curated-radiolab-ambies2026',
    showTitle: 'Radiolab',
    title: '2026 Ambies Winner: Best Science & Knowledge Podcast',
    lane: 'frontier',
    badge: '2026 Ambies Winner',
    why: 'Won the 2026 Ambies award for Best Science & Knowledge. Mind-bending audio explorations of perception, biology, and how reality actually works.',
    durationMin: 48,
    pubDate: '2026-03-20T12:00:00.000Z',
    source: 'award',
    score: 92,
    pocketCastsQuery: 'Radiolab',
    image: '',
  },
  {
    id: 'curated-natgeo-ambies2025',
    showTitle: 'Overheard at National Geographic',
    title: '2025 Ambies Winner: Best Science, Knowledge & Discovery',
    lane: 'stories',
    badge: '2025 Ambies Winner',
    why: 'Short dispatches from explorers and scientists at the edge of human discovery. Zero fluff, pure awe.',
    durationMin: 28,
    pubDate: '2025-04-01T12:00:00.000Z',
    source: 'award',
    score: 88,
    pocketCastsQuery: 'Overheard at National Geographic',
    image: '',
  },
];

async function run() {
  console.log('Scouting tip-of-the-spear RSS feeds + YouTube outliers...');
  const [feedResults, ytResults] = await Promise.all([
    Promise.all(CORE_FEEDS.map((s) => fetchFeed(s, 15000).then((r) => ({ show: s, res: r })))),
    Promise.all(CORE_FEEDS.map((s) => fetchYouTubeOutliers(s.ytChannelId).then((vids) => [s.id, vids]))),
  ]);

  const ytByShow = new Map(ytResults);
  const picks = [...CURATED_STANDOUTS];
  const now = Date.now();
  const DAY_MS = 86400 * 1000;

  for (const { show, res } of feedResults) {
    if (!res.ok) {
      console.log(`  [skip] ${show.title}: ${res.error || res.status}`);
      continue;
    }
    const ytVids = ytByShow.get(show.id) || [];
    console.log(`  [ok] ${show.title}: ${res.episodes.length} eps, ${ytVids.length} YT videos`);

    for (const ep of res.episodes) {
      const blob = `${ep.title} ${ep.description || ''}`;
      if (BLOCK_RE.test(blob)) continue;
      if (ep.durationSec && ep.durationSec < 1500) continue; // skip <25m clips

      const ageDays = ep.pubDate ? (now - Date.parse(ep.pubDate)) / DAY_MS : 999;
      const isRareDropShow = ['hardcore-history', 'fall-civ', '500-songs', 'tetragrammaton', 'game-designer'].includes(show.id);
      if (ageDays > 120 && !isRareDropShow) continue;

      const epTokens = cleanTokens(ep.title);
      let matchedYt = null;
      let bestOverlap = 0;
      for (const v of ytVids) {
        let overlap = 0;
        for (const t of epTokens) if (v.tokens.has(t)) overlap++;
        if (overlap >= 2 && overlap > bestOverlap) {
          bestOverlap = overlap;
          matchedYt = v;
        }
      }

      const isOutlier = Boolean(matchedYt && matchedYt.multiplier >= 2.2);
      const isSpear = SPEAR_RE.test(blob) || isRareDropShow || Boolean(show.outside);
      if (!isOutlier && !isSpear) continue;

      const lane = classifyLane(blob);
      let score = 52 + show.weight;
      let badge = show.outside ? 'Outside Gem' : isRareDropShow ? 'Master of Craft' : 'Tip of the Spear';
      const whyParts = [];

      if (isOutlier) {
        score += Math.min(24, Math.round(matchedYt.multiplier * 6));
        badge = `${matchedYt.multiplier}x Outlier (${formatViews(matchedYt.views)} views)`;
        whyParts.push(`${matchedYt.multiplier}x this show's normal YouTube views (${formatViews(matchedYt.views)}).`);
      }

      if (SPEAR_RE.test(blob)) score += 10;
      if (ageDays <= 14) score += 3;
      if (ep.durationSec && ep.durationSec >= 5400) score += 3;

      const summary = ep.description ? ep.description.slice(0, 170).trim() : '';
      const why = whyParts.length ? `${whyParts[0]} ${summary}` : summary;

      picks.push({
        id: ep.id,
        showTitle: show.title,
        title: ep.title,
        lane,
        badge,
        why: why.trim(),
        durationMin: ep.durationSec ? Math.round(ep.durationSec / 60) : null,
        pubDate: ep.pubDate,
        source: isOutlier ? 'outlier' : 'favorite',
        score: Math.min(99, Math.round(score)),
        audioUrl: ep.audioUrl || '',
        youtubeUrl: matchedYt ? `https://www.youtube.com/watch?v=${matchedYt.videoId}` : '',
        pocketCastsQuery: `${show.title} ${ep.title.slice(0, 45)}`,
        image: ep.image || res.channelImage || '',
      });
    }
  }

  // Cap at max 2 episodes per show so one show never crowds out other singular minds
  picks.sort((a, b) => b.score - a.score);
  const diverse = [];
  const perShow = new Map();
  for (const p of picks) {
    const c = perShow.get(p.showTitle) || 0;
    if (c >= 2) continue;
    perShow.set(p.showTitle, c + 1);
    diverse.push(p);
    if (diverse.length >= 15) break;
  }

  const payload = {
    asOf: new Date().toISOString(),
    totalPicks: diverse.length,
    picks: diverse,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`\nWrote ${payload.picks.length} tip-of-the-spear picks to ${OUT_FILE}`);
  for (const p of payload.picks) {
    console.log(`  [${p.score}] (${p.lane}) ${p.showTitle} | ${p.title} [${p.badge}]`);
  }
}

run();
