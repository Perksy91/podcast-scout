import fs from 'node:fs';
import crypto from 'node:crypto';

export function decodeXmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function guessCategory(title = '') {
  const t = title.toLowerCase();
  if (/(kids|story pirates|sleep with me)/.test(t)) return 'Kids & Sleep';
  if (/(history|civilizations|martyr made|slow burn|500 songs|english podcast|take over the world|myths and legends|blindspot)/.test(t)) return 'History & Narrative';
  if (/(buddhis|ram dass|alan watts|kornfield|philosoph|stoic|10% happier|wisdom|sacred|mckenna|awakening|living clarity|wonder and awe|naval|non-dual|gathering room|bewildered|pulling the thread|road home|arthur brooks|happiness spells)/.test(t)) return 'Mindfulness & Philosophy';
  if (/(huberman|attia|foundmyfitness|science|physics|math|relatively prime|big brains|human upgrade|body of wonder|all in the mind|moonshots|stuff to blow|invisibilia|feel better|feel good|rich roll|hamilton morris)/.test(t)) return 'Science & Health';
  if (/(telepathy|why files|blurry|astonishing|alchemy|danny jones|lore|third eye|duncan trussell|man in the window|dr\. death|shrink next door|dropout|serial|sammy the bull|moe factz)/.test(t)) return 'Mystery, Fringe & True Crime';
  if (/(rogan|theo von|bad friends|kill tony|mom's house|smartless|poehler|neal brennan|how neal|tim dillon|pete holmes|whitney cummings|adam carolla|you be trippin)/.test(t)) return 'Comedy & Hangouts';
  if (/(real estate|realtor|broker|mrea|play bigger|build with rob|tim ferriss|diary of a ceo|modern wisdom|school of greatness|impact theory|tony robbins|greg mckeown|guy kawasaki|planet money|supercommunicators|breaking points|triggernometry|tucker carlson|the daily|the lead|ted radio|3 books|future of education|game designer|foundation|suave)/.test(t)) return 'Ideas, Business & News';
  if (/(cinema|dissect|baseball|tetragrammaton|selected shorts|fireside)/.test(t)) return 'Culture, Music & Sports';
  return 'General';
}

export function parseOpml(opmlPath) {
  const xml = fs.readFileSync(opmlPath, 'utf8');
  const shows = [];
  const outlineRegex = /<outline\b([^>]+?)\/?>(?:<\/outline>)?/gi;
  let match;
  while ((match = outlineRegex.exec(xml)) !== null) {
    const attrs = match[1];
    const urlMatch = attrs.match(/xmlUrl="([^"]+)"/i);
    if (!urlMatch) continue;
    const textMatch = attrs.match(/text="([^"]*)"/i) || attrs.match(/title="([^"]*)"/i);
    const feedUrl = decodeXmlEntities(urlMatch[1]).trim();
    const rawTitle = textMatch ? decodeXmlEntities(textMatch[1]).trim() : '';
    const id = crypto.createHash('sha1').update(feedUrl.toLowerCase()).digest('hex').slice(0, 12);
    shows.push({
      id,
      title: rawTitle || '(Untitled Feed)',
      needsTitle: !rawTitle,
      feedUrl,
      category: guessCategory(rawTitle),
      source: 'opml',
    });
  }
  return shows;
}
