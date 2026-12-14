/**
 * Detects chat messages the Adom Global Commerce plugin can answer: shopping
 * for products, and the person's own Adom orders or cart. Pure functions with
 * no server imports so they can be unit tested.
 *
 * `explicit` is true when the message names Adom. Otherwise it only sounds like
 * shopping ("buy a laptop under 300k"), and chat uses Adom only if it really
 * sells a match; if not, the normal Xedrion answer runs.
 */

export type AdomIntent =
  | { kind: "orders" }
  | { kind: "cart" }
  | {
      kind: "search";
      explicit: boolean;
      q: string;
      location: string | null;
      minPrice: number | null;
      maxPrice: number | null;
      sort: "low" | "high" | null;
    };

/** "Adom" is also a Ghanaian media brand (Adom FM, Adom TV) and a Twi word, so the name alone isn't enough. */
const OTHER_ADOM = /\badom\s*(?:fm|tv|radio|news|online|kasa)\b/i;
const ADOM = /\badom\b/i;
const ADOM_STORE = /\b(?:on|from|at|in|via|through)\s+adom\b|\badom\s+(?:global\b|commerce\b|market(?:place)?\b|store\b|shop\b|products?\b|prices?\b|catalogue?\b|orders?\b|cart\b)|\bmy\s+adom\b/i;
const SHOPPING = /\b(?:buy|buying|purchase|shop|shopping|find|search|show|list|see|browse|get|any|available|sells?|selling|sale|prices?|cost|cheap(?:est|er)?|products?|items?|deals?|under|below|want|need|looking for|how much|what(?:'s| is| are)?|have|has|got)\b/i;

const ORDERS = /\bmy\b[^.?!]{0,25}\borders?\b|\btrack\b[^.?!]{0,20}\borders?\b|\border (?:status|history)\b|\bi(?:'ve| have)? ordered\b|\bdid i order\b/i;
const CART = /\bmy\b[^.?!]{0,15}\b(?:cart|basket)\b/i;

/** Questions about selling on Adom or its policies: the product list can't answer these. */
const NOT_PRODUCTS = /\b(?:how (?:to|do|does|can)|why|essay|write|explain|history|(?:to|i|we|can i) sell|sellers?|deliver(?:y|s)?|shipping|refunds?|returns?|register|sign ?up|account|password|contact|customer (?:care|service))\b/i;

/** Clear wish to buy something, without naming Adom. */
const BUY = /\b(?:(?:want|like|need|looking|trying|ready|where (?:can|do|could) (?:i|we)|help me|can i|i(?:'ll| will)) (?:to )?(?:buy|purchase|order)|where to (?:buy|get)|shop(?:ping)? for|for sale)\b|^\s*(?:please\s+)?(?:buy|purchase)\b/i;
/** Research, advice, money and job questions that mention buying but aren't shopping for a product. */
const NOT_SHOPPING = /\b(?:how (?:to|does|do)|why|should i|is it (?:worth|wise|good|safe)|worth it|best|review|compare|comparison|versus|vs|stocks?|shares?|bonds?|crypto|bitcoin|forex|dollars?|invest(?:ing|ment)?|mortgage|jobs?|vacanc(?:y|ies)|essay|write|explain|email|letter|meaning|history of|business)\b/i;

const STOP_WORDS = new Set([
  "adom", "global", "commerce", "marketplace", "market", "store", "shop", "shopping", "buy", "buying", "purchase", "order", "find", "search",
  "show", "list", "see", "browse", "get", "any", "available", "sell", "sells", "selling", "sale", "price", "prices", "priced", "cost", "costs",
  "cheap", "cheapest", "cheaper", "affordable", "expensive", "product", "products", "item", "items", "deal", "deals", "want", "need", "looking", "look",
  "trying", "ready", "how", "much", "what", "whats", "which", "where", "who", "is", "are", "there", "do", "does", "have", "has", "got", "can", "could",
  "will", "would", "like", "please", "help", "me", "my", "i", "ill", "im", "you", "we", "us", "they", "it", "its", "the", "a", "an", "some", "one", "for", "to", "of",
  "on", "in", "at", "from", "via", "through", "near", "around", "and", "or", "with", "that", "this", "these", "those", "under", "below", "above", "over",
  "less", "more", "than", "between", "within", "budget", "naira", "ngn", "max", "maximum", "min", "minimum", "now", "today", "new", "latest", "good", "nice", "xedrion", "all", "everything", "right", "currently", "about",
]);

const MONEY = String.raw`(?:₦|ngn|n)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|thousand|million)?\b(?:\s*(?:naira|ngn))?`;
const MAX_PRICE = new RegExp(String.raw`\b(?:under|below|less than|not more than|no more than|at most|up to|max(?:imum)?(?: of)?|budget (?:of|is))\s*${MONEY}`, "i");
const MIN_PRICE = new RegExp(String.raw`\b(?:above|over|more than|at least|min(?:imum)?(?: of)?|starting (?:from|at))\s*${MONEY}`, "i");
const RANGE = new RegExp(String.raw`\b(?:between|from)\s*${MONEY}\s*(?:and|to|-|–)\s*${MONEY}`, "i");

function money(digits: string, unit: string | undefined): number {
  const value = Number(digits.replace(/,/g, ""));
  return /^(?:k|thousand)$/i.test(unit || "") ? value * 1_000 : /^(?:m|million)$/i.test(unit || "") ? value * 1_000_000 : value;
}

function detectPrices(text: string): { minPrice: number | null; maxPrice: number | null; rest: string } {
  const range = RANGE.exec(text);
  if (range) {
    const high = money(range[3], range[4]);
    let low = money(range[1], range[2] || undefined);
    if (!range[2] && range[4] && low < 1_000) low = money(range[1], range[4]); // "between 100 and 300k"
    return { minPrice: Math.min(low, high), maxPrice: Math.max(low, high), rest: text.replace(range[0], " ") };
  }
  let rest = text;
  const limit = (pattern: RegExp): number | null => {
    const match = pattern.exec(rest);
    const value = match ? money(match[1], match[2]) : 0;
    if (!match || value < 100) return null; // Not a naira price: "over 40 inch", "under 5 people".
    rest = rest.replace(match[0], " ");
    return value;
  };
  const maxPrice = limit(MAX_PRICE);
  const minPrice = limit(MIN_PRICE);
  return { minPrice, maxPrice, rest };
}

function detectLocation(text: string): { location: string | null; rest: string } {
  const match = /\b(?:in|near|around)\s+(?!adom\b|stock\b|the\b|my\b|good\b|size\b|bulk\b|black\b|white\b|red\b|blue\b|green\b)([a-z][a-z'-]{2,}(?: [a-z][a-z'-]{2,})?)(?=\s+(?:on|from|for|with|that|under|below|above|over|between|less|please|at|and|or|now|today)\b|\s*[?.!,;]|\s*$)/i.exec(text);
  if (!match) return { location: null, rest: text };
  return { location: match[1].trim(), rest: text.replace(match[0], " ") };
}

function keywords(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((word) => word && !STOP_WORDS.has(word) && (word.length >= 2 || /\d/.test(word)))
    .slice(0, 6)
    .join(" ");
}

export function detectAdomIntent(rawQuery: string): AdomIntent | null {
  const query = rawQuery.trim();
  // Long messages are documents or briefs, not a shopping question.
  if (!query || query.length > 400) return null;

  const explicit = ADOM.test(query) && ADOM_STORE.test(query) && !OTHER_ADOM.test(query);
  if (explicit) {
    if (CART.test(query)) return { kind: "cart" };
    if (ORDERS.test(query)) return { kind: "orders" };
    if (!SHOPPING.test(query) || NOT_PRODUCTS.test(query)) return null;
  } else if (ADOM.test(query) || !BUY.test(query) || NOT_SHOPPING.test(query)) {
    return null;
  }

  const withoutName = query.replace(/\b(?:on|from|at|in|via|through)?\s*adom(?: global)?(?: commerce| marketplace| market| store)?(?:'s)?\b/gi, " ");
  const prices = detectPrices(withoutName);
  const place = detectLocation(prices.rest);
  const q = keywords(place.rest);
  // "What is Adom Global Commerce?" names the store but doesn't ask for products.
  const asksForProducts = /\b(?:products?|items?|deals?|sells?|selling|sale|buy|shop|shopping|browse|available|prices?|cheap(?:est)?)\b/i.test(query);
  const hasFilter = prices.minPrice !== null || prices.maxPrice !== null || place.location !== null;
  if (!q && !(explicit && (asksForProducts || hasFilter))) return null;

  return {
    kind: "search",
    explicit,
    q,
    location: place.location,
    minPrice: prices.minPrice,
    maxPrice: prices.maxPrice,
    sort: /\b(?:cheap(?:est|er)?|lowest price|low price|affordable)\b/i.test(query) ? "low" : /\b(?:most expensive|highest price)\b/i.test(query) ? "high" : null,
  };
}
