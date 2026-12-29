import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchFeed } from './lib/rss.mjs';
import { decodeXmlEntities } from './lib/opml.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, 'episodes.json');

// Tip-of-the-spear shows from Kyle's OPML: singular minds, creators, frontier science, deep history
const CORE_FEEDS = [
  { id: 'tim-ferriss', title: 'The Tim Ferriss Show', weight: 24, feedUrl: 'https://rss.art19.com/tim-ferriss-show', pcUuid: '046f9e00-a81a-0131-c656-723c91aeae46', ytChannelId: 'UCznv7Vf9nBdJYvBagFdAHWw' },
  { id: 'tetragrammaton', title: 'Tetragrammaton with Rick Rubin', weight: 26, feedUrl: 'https://feeds.megaphone.fm/tetragrammaton', pcUuid: 'ad6a6840-8f1b-013b-f30a-0acc26574db2' },
  { id: 'rich-roll', title: 'The Rich Roll Podcast', weight: 20, feedUrl: 'https://feeds.megaphone.fm/the-rich-roll-podcast', pcUuid: 'cf71a310-1cbf-0130-c1d4-723c91aeae46' },
  { id: 'moonshots', title: 'Moonshots with Peter Diamandis', weight: 22, feedUrl: 'https://feeds.megaphone.fm/DVVTS2890392624', pcUuid: '82a3e000-26f8-013b-ef5a-0acc26574db2', ytChannelId: 'UCvJJ_dzjViJCoLf5uKUTwoA' },
  { id: 'rogan', title: 'The Joe Rogan Experience', weight: 14, feedUrl: 'https://feeds.megaphone.fm/GLT1412515089', pcUuid: '873e7420-042d-012e-f9a4-00163e1b201c', ytChannelId: 'UCzQUP1qoWDoEbmsQxvdjxgQ' },
  { id: 'huberman', title: 'Huberman Lab', weight: 14, feedUrl: 'https://feeds.megaphone.fm/hubermanlab', pcUuid: '395bad80-26fe-0139-32ce-0acc26574db2', ytChannelId: 'UC2D2CMWXMOVWx7giW1n3LIg' },
  { id: 'game-designer', title: 'Think Like A Game Designer', weight: 22, feedUrl: 'https://api.substack.com/feed/podcast/1945614/s/82824.rss', pcUuid: '2f915160-018b-0137-f265-1d245fc5f9cf' },
  { id: 'rest-is-science', title: 'The Rest Is Science', weight: 22, feedUrl: 'https://feeds.megaphone.fm/GLT6907573392', pcUuid: '5fd6d830-a697-013e-5600-025671e558a9' },
  { id: 'big-brains', title: 'Big Brains', weight: 20, feedUrl: 'https://feeds.simplecast.com/4FF7CAnQ', pcUuid: '53e97960-1e4d-0136-c266-7d73a919276a' },
  { id: 'hardcore-history', title: "Dan Carlin's Hardcore History", weight: 26, feedUrl: 'https://feeds.feedburner.com/dancarlin/history?format=xml', pcUuid: '3ec78c50-0d62-012e-fb9c-00163e1b201c' },
  { id: 'fall-civ', title: 'Fall of Civilizations Podcast', weight: 26, feedUrl: 'https://anchor.fm/s/101adcf44/podcast/rss', pcUuid: '6b9669b0-ffd3-0136-324e-08b04944ede4' },
  { id: '500-songs', title: 'A History of Rock Music in 500 Songs', weight: 22, feedUrl: 'https://500songs.com/feed/podcast/', pcUuid: 'afe3b050-a3d2-0136-7b93-27f978dac4db' },
  { id: 'doac', title: 'The Diary Of A CEO', weight: 10, feedUrl: 'https://rss2.flightcast.com/xmsftuzjjykcmqwolaqn6mdn', pcUuid: '25cff630-8e89-0135-9038-63f4b61a9224', ytChannelId: 'UCGq-a57w-aPwyi3pW7XLiHw' },
  // Outside singular-mind shows not in Kyle's current Pocket Casts list
  { id: 'tyler-cowen', title: 'Conversations with Tyler', weight: 24, outside: true, feedUrl: 'https://rss.libsyn.com/shows/137081/destinations/850607.xml', pcUuid: '359848b0-c0fe-0132-381c-0b39892d38e0' },
  { id: 'founders', title: 'Founders', weight: 24, outside: true, feedUrl: 'https://feeds.megaphone.fm/DSLLC6297708582', pcUuid: 'ae4a9160-7d9b-0134-9030-3327a14bcdba' },
  { id: 'knowledge-project', title: 'The Knowledge Project', weight: 22, outside: true, feedUrl: 'https://feeds.megaphone.fm/FSMI7575968096', pcUuid: '693ab9f0-d0f0-0132-0356-059c869cc4eb' },
  { id: 'mindscape', title: "Sean Carroll's Mindscape", weight: 24, outside: true, feedUrl: 'https://rss.libsyn.com/shows/604590/destinations/5264190.xml', pcUuid: 'effb1f10-6067-0136-4e65-69745d675bc7' },
  // Communication & connection feeds (strictly filtered to luminaries / Connect lane)
  { id: 'a-bit-of-optimism', title: 'A Bit of Optimism', weight: 22, connectOnly: true, feedUrl: 'https://rss2.flightcast.com/mbqbwjr8ssv2vt5jgwcv3w20.xml', pcUuid: 'f384cdb0-81cb-0138-ee1c-0acc26574db2' },
  { id: 'jefferson-fisher', title: 'The Jefferson Fisher Podcast', weight: 26, connectOnly: true, maxPerShow: 1, feedUrl: 'https://feeds.megaphone.fm/jeffersonfisher', pcUuid: '059e2aa0-1845-013d-5dec-0acc26574db2' },
  { id: 'modern-wisdom', title: 'Modern Wisdom', weight: 20, connectOnly: true, feedUrl: 'https://feeds.megaphone.fm/modernwisdom', pcUuid: '98d691a0-f31c-0135-c25e-7d73a919276a' },
];

// Hard blocklist: NO generic self-help/habits/optimization, NO doomer clickbait, NO ancient-world Rogan,
// NO inconsequential drama/sports/MMA, NO NYT/Ezra Klein/partisan news
const BLOCK_RE = /\b(rewire your subconscious|small habits|how to be happy|morning routine|self-improvement|self-help|life coach|manifest|optimize your|productivity|how to get unstuck|dry january|plant-based nutrition|guide to|q&a with tim|essentials:|bitesize|most replayed moment|trailer|preview|bonus clip|world.{0,12}end|end of the world|collapse|meltdown|crash is coming|apocalypse|extinction|doomsday|ww3|world war|terrifying warning|deadly crisis|we are doomed|ancient (world|civilization|egypt|aliens|apocalypse)|atlantis|graham hancock|younger dryas|gobekli|pyramids? mystery|tyson fury|mma show|ufc|fight companion|boxing|gossip|feud|celebrity drama|ezra klein|new york times|the daily|deportations|schumer|democrats|republicans|trump vs|election|dating|love life|your 20s)\b/i;

// Tip-of-the-spear signal: singular minds, creators, breakthroughs, frontier science, wild real stories
const SPEAR_RE = /\b(breakthrough|single-day treatment|eliminated my anxiety|superintelligence|post-encryption|quantum|physics|cosmos|consciousness|jhana|power of now|case against reality|psychedelic|ibogaine|game design|magic: the gathering|video game|novelist|author|writer|filmmaker|director|musician|composer|architect|artist|inventor|fighter jet|695 mph|civilization|subjugation|world-building|originality|eckhart tolle|henry shukman|alain de botton|jon batiste|kegan gill|jonathan downar|donald hoffman|ken burns|sebastian junger|rick rubin|craig mod|pierce brown|dave friedberg|dario amodei|jason fried|charles duhigg|supercommunicators?|chris voss|tactical empathy|hostage negotiator|chase hughes|vanessa van edwards|jefferson fisher|terry real|arthur brooks|robert cialdini|esther perel|brene brown|hard conversations|social scripts|body language|human behavior)\b/i;

const LANE_PATTERNS = {
  connect: /\b(charles duhigg|supercommunicators?|chris voss|tactical empathy|hostage negotiator|chase hughes|vanessa van edwards|jefferson fisher|terry real|arthur brooks|robert cialdini|esther perel|brene brown|alain de botton|hard conversations|deep connection|relational|human behavior|persuasion|social scripts|body language|negotiation)\b/i,
  frontier: /\b(breakthrough|single-day treatment|quantum|physics|cosmos|consciousness|jhana|power of now|reality|psychedelic|ibogaine|superintelligence|post-encryption|neuroscience|brain|science|ai|encryption|uap|ufo|eckhart tolle|henry shukman|jonathan downar|dario amodei|dave friedberg)\b/i,
  craft: /\b(game design|video game|writer|author|novelist|filmmaker|director|musician|composer|song|rock music|cinema|architect|artist|originality|world-building|gliding|planning|jason fried|jon batiste|alain de botton|pierce brown|rick rubin|tetragrammaton)\b/i,
};

function classifyLane(text) {
  if (LANE_PATTERNS.connect.test(text)) return 'connect';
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

function normAudio(url = '') {
  return String(url)
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('?')[0]
    .toLowerCase();
}

function normTitle(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/[\u2010-\u2015-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchPocketCastsShow(show) {
  let pcUuid = show.pcUuid || '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    if (!pcUuid && show.feedUrl) {
      const addRes = await fetch('https://refresh.pocketcasts.com/author/add_feed_url', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
        body: JSON.stringify({ url: show.feedUrl, public_option: 'yes' }),
      });
      if (addRes.ok) {
        const addData = await addRes.json();
        pcUuid = addData?.result?.podcast?.uuid || '';
      }
    }
    if (!pcUuid) return { pcUuid: '', episodes: [] };

    const res = await fetch(`https://podcast-api.pocketcasts.com/podcast/full/${pcUuid}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!res.ok) return { pcUuid, episodes: [] };
    const data = await res.json();
    return { pcUuid, episodes: data?.podcast?.episodes || [] };
  } catch {
    return { pcUuid, episodes: [] };
  } finally {
    clearTimeout(timer);
  }
}

function matchPocketCastsEpisode(ep, pcEpisodes = []) {
  if (!pcEpisodes.length) return null;

  // 1. Exact audio URL match (ignoring http/https and query params)
  const targetAudio = normAudio(ep.audioUrl);
  if (targetAudio) {
    const byAudio = pcEpisodes.find((pe) => normAudio(pe.url) === targetAudio);
    if (byAudio) return byAudio;
  }

  // 2. Exact normalized title match
  const targetTitle = normTitle(ep.title);
  if (targetTitle) {
    const byTitle = pcEpisodes.find((pe) => normTitle(pe.title) === targetTitle);
    if (byTitle) return byTitle;
  }

  // 3. Strong token overlap (>=0.65 within 5 days, or >=0.80 anytime)
  const epToks = cleanTokens(ep.title);
  if (!epToks.length) return null;
  const epTokSet = new Set(epToks);
  const epTime = ep.pubDate ? Date.parse(ep.pubDate) : NaN;
  const FIVE_DAYS_MS = 5 * 86400 * 1000;

  let best = null;
  let bestScore = 0;
  for (const pe of pcEpisodes) {
    const peToks = cleanTokens(pe.title || '');
    if (!peToks.length) continue;
    let overlap = 0;
    for (const t of peToks) {
      if (epTokSet.has(t)) overlap++;
    }
    const minLen = Math.min(epTokSet.size, new Set(peToks).size);
    if (!minLen) continue;
    const ratio = overlap / minLen;

    const peTime = pe.published ? Date.parse(pe.published) : NaN;
    const nearDate = Number.isFinite(epTime) && Number.isFinite(peTime) && Math.abs(epTime - peTime) <= FIVE_DAYS_MS;

    if ((ratio >= 0.65 && nearDate) || ratio >= 0.8) {
      if (ratio > bestScore) {
        bestScore = ratio;
        best = pe;
      }
    }
  }
  return best;
}

// Curated Tip-of-the-Spear All-Timers & Science/Craft Award Winners (zero self-help, zero drama)
const CURATED_STANDOUTS = [
  {
    id: 'curated-sam-alain',
    showTitle: 'Making Sense with Sam Harris',
    title: '#483: The Knots We Tie Ourselves Into (with Alain de Botton)',
    lane: 'craft',
    badge: 'Word-of-Mouth Rave',
    why: 'Philosopher and writer Alain de Botton looking at modern secular life from a totally different angle: why beauty, architecture, and ritual matter to existence.',
    durationMin: 74,
    pubDate: '2025-10-15T12:00:00.000Z',
    source: 'buzz',
    score: 96,
    pocketCastsUrl: 'https://pca.st/episode/74faf5fc-a278-434f-a1f4-71617385aecc',
    pocketCastsScope: 'episode',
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
    pocketCastsUrl: 'https://pca.st/episode/97484a91-4f41-44e5-b64a-43bcae1d15bf',
    pocketCastsScope: 'episode',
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
    pocketCastsUrl: 'https://pca.st/podcast/f5b97290-0422-012e-f9a0-00163e1b201c',
    pocketCastsScope: 'podcast',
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
    pocketCastsUrl: 'https://pca.st/podcast/7a6865f0-6909-0137-f267-1d245fc5f9cf',
    pocketCastsScope: 'podcast',
    pocketCastsQuery: 'Overheard at National Geographic',
    image: '',
  },
  {
    id: 'curated-modernwisdom-duhigg',
    showTitle: 'Modern Wisdom',
    title: '#909: The Secret Habits Of Supercommunicators (Charles Duhigg)',
    lane: 'connect',
    badge: 'Connect & Communicate',
    why: 'Author of Supercommunicators breaks down the 3 hidden conversation modes (Practical, Emotional, Social) and why matching mode unlocks instant trust.',
    durationMin: 73,
    pubDate: '2025-03-01T12:00:00.000Z',
    source: 'connect',
    score: 97,
    youtubeUrl: 'https://www.youtube.com/watch?v=lg48Bi9DA54',
    bangCardUrl: 'https://kyle-universe.netlify.app',
    pocketCastsUrl: 'https://pca.st/episode/e0c6c318-534a-4862-bcbe-880db8c11690',
    pocketCastsScope: 'episode',
    pocketCastsQuery: 'Modern Wisdom Charles Duhigg Supercommunicators 909',
    image: 'https://megaphone-images.spotifycdn.com/podcasts/a62f84c0-f8b6-11ed-a4fc-fb9e7841d45b/image/76ed638554a4be965517200d1cd5f30d.jpg?max-w=3000&max-h=3000&fit=crop&auto=format,compress',
  },
  {
    id: 'curated-doac-chris-voss',
    showTitle: 'The Diary Of A CEO',
    title: 'FBI Top Hostage Negotiator: The Art Of Negotiating To Get Whatever You Want (Chris Voss)',
    lane: 'connect',
    badge: 'Connect & Communicate',
    why: 'Former FBI lead hostage negotiator teaches tactical empathy, labeling emotions, and calibrated questions that make people feel deeply heard while solving the problem with you.',
    durationMin: 64,
    pubDate: '2022-05-30T12:00:00.000Z',
    source: 'connect',
    score: 96,
    youtubeUrl: 'https://www.youtube.com/watch?v=8bUGVETockI',
    pocketCastsUrl: 'https://pca.st/episode/b8f0ac2d-8a86-455b-97d6-757a0c38cb54',
    pocketCastsScope: 'episode',
    pocketCastsQuery: 'Diary of a CEO Chris Voss Hostage Negotiator',
    image: 'https://assets.flightcast.com/workspaces/edpmsc3wdznn1aa2txug5e3p/podcasts/xmsftuzjjykcmqwolaqn6mdn/cs9v0tiwz4lv6yfo3vt6q6dx.png',
  },
  {
    id: 'curated-optimism-jefferson-fisher',
    showTitle: 'A Bit of Optimism',
    title: 'The Real Reason We Put Off Hard Conversations (with Jefferson Fisher)',
    lane: 'connect',
    badge: 'Connect & Communicate',
    why: 'Trial lawyer Jefferson Fisher shares plain-English tools for staying calm, framing tough conversations cleanly, and speaking with quiet confidence.',
    durationMin: 55,
    pubDate: '2026-11-24T12:00:00.000Z',
    source: 'connect',
    score: 95,
    youtubeUrl: '',
    pocketCastsUrl: 'https://pca.st/episode/9bec2fc1-82a3-47ba-85cf-bc8d4afaec5b',
    pocketCastsScope: 'episode',
    pocketCastsQuery: 'A Bit of Optimism Jefferson Fisher Hard Conversations',
    image: 'https://assets.flightcast.com/workspaces/gxavkp4kbsom11bp1pra70vk/podcasts/mbqbwjr8ssv2vt5jgwcv3w20/bgdd7jlmzziaa8gcye63086m.jpg',
  },
  {
    id: 'curated-doac-vanessa-van-edwards',
    showTitle: 'The Diary Of A CEO',
    title: 'Vanessa Van Edwards: The Conversation Habit That Makes Smart People Unlikable',
    lane: 'connect',
    badge: 'Connect & Communicate',
    why: 'Behavioral investigator breaks down the exact warmth and competence cues that make people instantly comfortable and drawn to you in live rooms.',
    durationMin: 147,
    pubDate: '2026-09-10T12:00:00.000Z',
    source: 'connect',
    score: 94,
    youtubeUrl: 'https://www.youtube.com/watch?v=VHUrdELKjDw',
    pocketCastsUrl: 'https://pca.st/episode/9759315e-1a5e-47b9-8f33-ab3b2242ca24',
    pocketCastsScope: 'episode',
    pocketCastsQuery: 'Diary of a CEO Vanessa Van Edwards Conversation Habit',
    image: 'https://assets.flightcast.com/workspaces/edpmsc3wdznn1aa2txug5e3p/podcasts/xmsftuzjjykcmqwolaqn6mdn/cs9v0tiwz4lv6yfo3vt6q6dx.png',
  },
];

async function run() {
  console.log('Scouting tip-of-the-spear RSS feeds + YouTube outliers + Pocket Casts UUIDs...');
  const [feedResults, ytResults, pcResults] = await Promise.all([
    Promise.all(CORE_FEEDS.map((s) => fetchFeed(s, 15000).then((r) => ({ show: s, res: r })))),
    Promise.all(CORE_FEEDS.map((s) => fetchYouTubeOutliers(s.ytChannelId).then((vids) => [s.id, vids]))),
    Promise.all(CORE_FEEDS.map((s) => fetchPocketCastsShow(s).then((pc) => [s.id, pc]))),
  ]);

  const ytByShow = new Map(ytResults);
  const pcByShow = new Map(pcResults);
  const picks = [...CURATED_STANDOUTS];
  const now = Date.now();
  const DAY_MS = 86400 * 1000;

  for (const { show, res } of feedResults) {
    if (!res.ok) {
      console.log(`  [skip] ${show.title}: ${res.error || res.status}`);
      continue;
    }
    const ytVids = ytByShow.get(show.id) || [];
    const pcInfo = pcByShow.get(show.id) || { pcUuid: show.pcUuid || '', episodes: [] };
    console.log(`  [ok] ${show.title}: ${res.episodes.length} eps, ${ytVids.length} YT, ${pcInfo.episodes.length} PC`);

    for (const ep of res.episodes) {
      const blob = `${ep.title} ${ep.description || ''}`;
      if (BLOCK_RE.test(blob)) continue;

      const isConnectFeed = show.id === 'jefferson-fisher';
      const isConnectMatch = isConnectFeed || LANE_PATTERNS.connect.test(blob);
      if (show.connectOnly && !isConnectMatch) continue;

      const minDurSec = isConnectMatch ? 600 : 1500;
      if (ep.durationSec && ep.durationSec < minDurSec) continue; // skip <10m connect / <25m others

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
      const isSpear = isConnectFeed || SPEAR_RE.test(blob) || isRareDropShow || Boolean(show.outside);
      if (!isOutlier && !isSpear) continue;

      const lane = isConnectFeed ? 'connect' : classifyLane(blob);
      let score = 52 + show.weight;
      let badge =
        lane === 'connect'
          ? 'Connect & Communicate'
          : show.outside
            ? 'Outside Gem'
            : isRareDropShow
              ? 'Master of Craft'
              : 'Tip of the Spear';
      const whyParts = [];

      if (isOutlier) {
        score += Math.min(24, Math.round(matchedYt.multiplier * 6));
        badge = `${matchedYt.multiplier}x Outlier (${formatViews(matchedYt.views)} views)`;
        whyParts.push(`${matchedYt.multiplier}x this show's normal YouTube views (${formatViews(matchedYt.views)}).`);
      }

      if (isConnectFeed || SPEAR_RE.test(blob)) score += 10;
      if (ageDays <= 14) score += 3;
      if (ep.durationSec && ep.durationSec >= 5400) score += 3;

      const summary = ep.description ? ep.description.slice(0, 170).trim() : '';
      const why = whyParts.length ? `${whyParts[0]} ${summary}` : summary;

      const matchedPc = matchPocketCastsEpisode(ep, pcInfo.episodes);
      const pocketCastsUrl = matchedPc
        ? `https://pca.st/episode/${matchedPc.uuid}`
        : pcInfo.pcUuid
          ? `https://pca.st/podcast/${pcInfo.pcUuid}`
          : '';
      const pocketCastsScope = matchedPc ? 'episode' : 'podcast';
      const bangCardUrl = /(charles duhigg|supercommunicators?|chase hughes)/i.test(blob)
        ? 'https://kyle-universe.netlify.app'
        : '';

      picks.push({
        id: ep.id,
        showTitle: show.title,
        title: ep.title,
        lane,
        badge,
        why: why.trim(),
        durationMin: ep.durationSec ? Math.round(ep.durationSec / 60) : null,
        pubDate: ep.pubDate,
        source: isOutlier ? 'outlier' : lane === 'connect' ? 'connect' : 'favorite',
        score: Math.min(99, Math.round(score)),
        audioUrl: ep.audioUrl || '',
        youtubeUrl: matchedYt ? `https://www.youtube.com/watch?v=${matchedYt.videoId}` : '',
        ...(bangCardUrl ? { bangCardUrl } : {}),
        pocketCastsUrl,
        pocketCastsScope,
        pocketCastsQuery: `${show.title} ${ep.title.slice(0, 45)}`,
        image: ep.image || res.channelImage || '',
      });
    }
  }

  // Cap at max 2 episodes per show (1 for high-cadence shows) so one show never crowds out other singular minds
  const perShowCap = new Map();
  for (const s of CORE_FEEDS) {
    if (s.maxPerShow) perShowCap.set(s.title, s.maxPerShow);
  }
  picks.sort((a, b) => b.score - a.score);
  const diverse = [];
  const perShow = new Map();
  for (const p of picks) {
    const c = perShow.get(p.showTitle) || 0;
    const maxForShow = perShowCap.get(p.showTitle) ?? 2;
    if (c >= maxForShow) continue;
    perShow.set(p.showTitle, c + 1);
    diverse.push(p);
    if (diverse.length >= 18) break;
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
