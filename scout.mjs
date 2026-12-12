import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchFeed } from './lib/rss.mjs';
import { decodeXmlEntities } from './lib/opml.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = __dirname;
const OUT_FILE = path.join(OUT_DIR, 'episodes.json');

// Kyle's core RSS shows for fresh mind-expanding episodes
const CORE_FEEDS = [
  { id: 'tim-ferriss', title: 'The Tim Ferriss Show', weight: 28, feedUrl: 'https://rss.art19.com/tim-ferriss-show', ytChannelId: 'UCznv7Vf9nBdJYvBagFdAHWw' },
  { id: 'rich-roll', title: 'The Rich Roll Podcast', weight: 28, feedUrl: 'https://feeds.megaphone.fm/the-rich-roll-podcast', ytChannelId: 'UCpjlh0e319Gr3y7-a2K12iA' },
  { id: 'feel-better', title: 'Feel Better, Live More', weight: 26, feedUrl: 'https://feeds.megaphone.fm/feelbetterlivemore', ytChannelId: 'UCDDgSYP2s4f_mI4jI2J5YVw' },
  { id: 'moonshots', title: 'Moonshots with Peter Diamandis', weight: 24, feedUrl: 'https://feeds.megaphone.fm/DVVTS2890392624', ytChannelId: 'UCvJJ_dzjViJCoLf5uKUTwoA' },
  { id: 'doac', title: 'The Diary Of A CEO', weight: 16, feedUrl: 'https://rss2.flightcast.com/xmsftuzjjykcmqwolaqn6mdn', ytChannelId: 'UCGq-a57w-aPwyi3pW7XLiHw' },
  { id: 'rogan', title: 'The Joe Rogan Experience', weight: 15, feedUrl: 'https://feeds.megaphone.fm/GLT1412515089', ytChannelId: 'UCzQUP1qoWDoEbmsQxvdjxgQ' },
  { id: 'huberman', title: 'Huberman Lab', weight: 18, feedUrl: 'https://feeds.megaphone.fm/hubermanlab', ytChannelId: 'UC2D2CMWXMOVWx7giW1n3LIg' },
  { id: 'modern-wisdom', title: 'Modern Wisdom', weight: 16, feedUrl: 'https://feeds.megaphone.fm/SIXMSB5088139739', ytChannelId: 'UCIaH-gZIVC432YRjNVvnyCA' },
  { id: 'arthur-brooks', title: 'Office Hours with Arthur Brooks', weight: 20, feedUrl: 'https://anchor.fm/s/107fc00dc/podcast/rss' },
  { id: 'ten-percent', title: '10% Happier with Dan Harris', weight: 18, feedUrl: 'https://rss.libsyn.com/shows/570160/destinations/4933335.xml' },
  { id: 'hardcore-history', title: "Dan Carlin's Hardcore History", weight: 22, feedUrl: 'https://feeds.feedburner.com/dancarlin/history?format=xml' },
  { id: 'fall-civ', title: 'Fall of Civilizations Podcast', weight: 22, feedUrl: 'https://anchor.fm/s/101adcf44/podcast/rss' },
];

// Hard filters: zero inconsequential drama, zero doomer clickbait, zero ancient-world Rogan, zero NYT/Ezra Klein
const BLOCK_RE = /\b(world.{0,12}end|end of the world|collapse|apocalypse|extinction|doomsday|ww3|world war|terrifying warning|deadly crisis|we are doomed|ancient (world|civilization|egypt|aliens|apocalypse)|atlantis|graham hancock|younger dryas|gobekli|pyramids? mystery|most replayed moment|bitesize|essentials:|trailer|preview|bonus clip|tyson fury|mma show|ufc|fight companion|boxing|gossip|feud|celebrity drama|ezra klein|new york times|the daily|deportations|schumer|democrats|republicans|trump vs|election)\b/i;

const LANE_PATTERNS = {
  consciousness: /\b(conscious|meditat|zen|buddhis|psychedelic|ayahuasca|ibogaine|psilocybin|reality|spacetime|quantum|perception|mind-body|awakening|spiritual|transcend|meaning|existence|philosophy|awe|uap|ufo|near-death|neuroscience|brain)\b/i,
  relationships: /\b(relationship|love|marriage|parent|kids|resilient|emotional|therapy|psychiatrist|psycholog|happiness|anxiety|connection|loneliness|meaning|self-acceptance|boundaries|communication|luck|habit|subconscious|compassion|grief|inner voice|alain de botton|terry real|becky kennedy|arthur brooks|phil stutz|brene brown|ellen langer)\b/i,
  mastery: /\b(longevity|sleep|fitness|endurance|human potential|survival|fighter jet|walk|japan|creativity|originality|mastery|learning|focus|energy|metabolic|science|history|civilization|moonshot|education|ai tutor|future of|breakthrough|superintelligence)\b/i,
};

// Groundbreaking / paradigm-shift signal (not routine interviews or pop culture)
const GROUNDBREAKING_RE = /\b(breakthrough|paradigm|single-day treatment|eliminated my anxiety|cure|rewire|jhana|power of now|case against reality|consciousness|ibogaine|psychedelic|ayahuasca|psilocybin|metabolic psychiatry|brain energy|superintelligence|ai tutor|post-encryption|longevity|aging|near-death|uap|whistleblower|neuroplasticity|subconscious|eckhart tolle|henry shukman|donald hoffman|alain de botton|phil stutz|jon batiste|kegan gill|jonathan downar|tina seelig|arthur brooks|ellen langer|gabor mate|michael pollan|chris palmer)\b/i;

function classifyLane(text) {
  if (LANE_PATTERNS.consciousness.test(text)) return 'consciousness';
  if (LANE_PATTERNS.relationships.test(text)) return 'relationships';
  return 'mastery';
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

// Curated Mind-Expanding Award Winners & Word-of-Mouth All-Timers (zero inconsequential drama)
const CURATED_STANDOUTS = [
  {
    id: 'curated-sam-alain',
    showTitle: 'Making Sense with Sam Harris',
    title: "What's Missing From Modern Life? (with Alain de Botton)",
    lane: 'relationships',
    badge: 'Word-of-Mouth Rave',
    why: 'Calm, deeply philosophical dive into why modern secular life feels hollow and what actually replaces ritual, community, and meaning.',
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
    title: '#775: Jon Batiste - The Quest for Originality, Grief, and Living a Creative Life',
    lane: 'mastery',
    badge: 'Reddit All-Timer',
    why: 'Widely cited by Ferriss listeners as one of his most moving episodes in years: beauty inside suffering, originality, and an impromptu musical closer.',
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
    lane: 'consciousness',
    badge: '2026 Ambies Winner',
    why: 'Won the 2026 Ambies award for Best Science & Knowledge. Mind-bending audio essays on how perception, biology, and reality actually work.',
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
    lane: 'mastery',
    badge: '2025 Ambies Winner',
    why: 'Award-winning short dispatches from explorers and scientists at the edge of human knowledge. Zero drama, pure awe.',
    durationMin: 28,
    pubDate: '2025-04-01T12:00:00.000Z',
    source: 'award',
    score: 88,
    pocketCastsQuery: 'Overheard at National Geographic',
    image: '',
  },
  {
    id: 'curated-all-there-is-bj-miller',
    showTitle: 'All There Is with Anderson Cooper',
    title: 'Dr. BJ Miller on Mortality, Presence, and What Actually Matters',
    lane: 'relationships',
    badge: 'Word-of-Mouth Rave',
    why: 'Hospice physician BJ Miller reframes mortality and grief into a grounded guide for being fully alive right now. Frequently called life-changing on Reddit.',
    durationMin: 52,
    pubDate: '2025-01-20T12:00:00.000Z',
    source: 'buzz',
    score: 91,
    pocketCastsQuery: 'All There Is Anderson Cooper BJ Miller',
    image: '',
  },
  {
    id: 'curated-what-to-carry',
    showTitle: 'What to Carry, What to Burn',
    title: 'Human Survival & Crisis Psychology (with Blair Braverman)',
    lane: 'mastery',
    badge: 'Breakout Series',
    why: 'Deeply researched stories of what happens to the human mind and will when pushed to the absolute edge of existence.',
    durationMin: 45,
    pubDate: '2025-11-10T12:00:00.000Z',
    source: 'award',
    score: 89,
    pocketCastsQuery: 'What to Carry What to Burn Blair Braverman',
    image: '',
  },
];

async function run() {
  console.log('Scouting RSS feeds + YouTube outlier view counts...');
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
      if (ep.durationSec && ep.durationSec < 1200) continue; // skip <20m clips/promos

      const ageDays = ep.pubDate ? (now - Date.parse(ep.pubDate)) / DAY_MS : 999;
      if (ageDays > 120 && show.id !== 'hardcore-history' && show.id !== 'fall-civ') continue;

      // Match against YouTube videos to detect real outsized view spikes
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

      // High bar: skip routine episodes. Must be either a real 2.2x+ YouTube outlier
      // OR a genuine groundbreaking/paradigm-shift topic on a core show.
      const isOutlier = Boolean(matchedYt && matchedYt.multiplier >= 2.2);
      const isGroundbreaking = GROUNDBREAKING_RE.test(blob);
      if (!isOutlier && !isGroundbreaking) continue;

      const lane = classifyLane(blob);
      let score = 50 + show.weight;
      let badge = 'Groundbreaking';
      const whyParts = [];

      if (isOutlier) {
        score += Math.min(24, Math.round(matchedYt.multiplier * 6));
        badge = `${matchedYt.multiplier}x Outlier (${formatViews(matchedYt.views)} views)`;
        whyParts.push(`${matchedYt.multiplier}x this show's normal YouTube views (${formatViews(matchedYt.views)}).`);
      }

      if (isGroundbreaking) {
        score += 12;
      }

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

  picks.sort((a, b) => b.score - a.score);

  const payload = {
    asOf: new Date().toISOString(),
    totalPicks: Math.min(15, picks.length),
    picks: picks.slice(0, 15),
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`\nWrote ${payload.picks.length} mind-expanding picks to ${OUT_FILE}`);
  console.log('Top 8 picks:');
  for (const p of payload.picks.slice(0, 8)) {
    console.log(`  [${p.score}] ${p.showTitle} | ${p.title} (${p.badge})`);
  }
}

run();
