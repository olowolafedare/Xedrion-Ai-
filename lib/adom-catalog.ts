import type { AdomProduct } from "@/lib/adom-types";

/**
 * Reads and searches the public Adom Global Commerce catalogue
 * (GET https://adom-global-commerce.xedruo.com/api/products). That API returns
 * every product on sale and has no search filters, so Xedrion filters the list
 * here, the same way Adom's own storefront does in the browser.
 * Pure functions with no server imports so they can be unit tested.
 */

export type AdomSearch = {
  q?: string;
  location?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  sort?: "low" | "high" | null;
};

/** Words people use for a whole Adom category (category ids come from the API). */
const CATEGORY_WORDS: Record<string, string[]> = {
  electronics: ["electronics", "gadgets"],
  fashion: ["fashion", "clothes", "clothing", "wears"],
  home: ["home", "furniture", "homeware"],
  food: ["food", "meals"],
  groceries: ["groceries", "supermarket", "foodstuff"],
  beauty: ["beauty", "cosmetics", "makeup", "skincare"],
  vehicles: ["vehicles", "cars"],
  services: ["services"],
};

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function amount(value: unknown): number | null {
  const number = typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
  return Number.isFinite(number) && number > 0 ? number : null;
}

/** Sellers can paste any photo address, so only show photos served from Adom or another xedruo.com host. */
function productImage(value: unknown, origin: string): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const address = value.trim();
    // Adom also stores photos as a bare file key and serves those from /api/media, as its own storefront does.
    // const url = new URL(value.trim(), origin);
    const url = new URL(/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(address) ? address : "/api/media/" + address, origin);
    const trusted = url.origin === new URL(origin).origin || (url.protocol === "https:" && url.hostname.endsWith(".xedruo.com"));
    return trusted ? url.toString() : null;
  } catch {
    return null;
  }
}

export function parseAdomProducts(payload: unknown, origin: string): AdomProduct[] {
  const items = (payload as { products?: unknown } | null)?.products;
  if (!Array.isArray(items)) return [];
  const products: AdomProduct[] = [];
  for (const raw of items) {
    const item = (raw || {}) as Record<string, unknown>;
    const id = text(item.id, 200);
    const name = text(item.name, 160);
    const price = amount(item.price);
    if (!id || !name || price === null) continue;
    const oldPrice = amount(item.oldPrice);
    products.push({
      id,
      name,
      category: text(item.category, 60),
      seller: text(item.seller, 120),
      location: text(item.location, 120),
      country: text(item.country, 80),
      brand: text(item.brand, 80),
      model: text(item.model, 80),
      condition: text(item.condition, 40),
      negotiable: item.priceType === "negotiable",
      price,
      oldPrice: oldPrice !== null && oldPrice > price ? oldPrice : null,
      inStock: Number(item.stock) > 0,
      image: productImage(item.image, origin),
      summary: text(item.blurb, 220),
      specs: Array.isArray(item.specs) ? item.specs.map((spec) => text(spec, 60)).filter(Boolean).slice(0, 6) : [],
      url: origin + "/product/" + encodeURIComponent(id),
    });
  }
  return products;
}

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && /(?:ch|sh|ss|x)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function words(value: string): string[] {
  return (value.toLowerCase().match(/[a-z0-9]+/g) || []).map(stem);
}

/** "phone" should find "Smartphone Pro" and "phon" should find "phones", but "car" must not find "card". */
function wordMatches(word: string, token: string): boolean {
  return word === token || (token.length >= 4 && word.startsWith(token)) || (token === "phone" && word === "smartphone");
}

function score(product: AdomProduct, tokens: string[]): number | null {
  const main = words([product.name, product.brand, product.model].join(" "));
  const detail = words([product.summary, product.specs.join(" "), product.seller, product.condition].join(" "));
  const category = words([product.category, ...(CATEGORY_WORDS[product.category.toLowerCase()] || [])].join(" "));
  let points = 0;
  for (const token of tokens) {
    if (main.some((word) => wordMatches(word, token))) points += 5;
    else if (detail.some((word) => wordMatches(word, token))) points += 2;
    else if (category.includes(token)) points += 1;
    else return null;
  }
  return points;
}

/** Products matching every keyword and filter, best match first (or by price when asked). */
export function searchAdomProducts(products: AdomProduct[], search: AdomSearch): AdomProduct[] {
  const tokens = words((search.q || "").slice(0, 200));
  const place = (search.location || "").trim().toLowerCase();
  const matches = products.flatMap((product) => {
    if (search.minPrice != null && product.price < search.minPrice) return [];
    if (search.maxPrice != null && product.price > search.maxPrice) return [];
    if (place && !(product.location + " " + product.country).toLowerCase().includes(place)) return [];
    const points = score(product, tokens);
    return points === null ? [] : [{ product, points: points + (product.inStock ? 0.5 : 0) }];
  });
  matches.sort((a, b) =>
    search.sort === "low" ? a.product.price - b.product.price
      : search.sort === "high" ? b.product.price - a.product.price
        : b.points - a.points);
  return matches.map((match) => match.product);
}

export function formatNaira(value: number): string {
  return "₦" + value.toLocaleString("en-NG", { maximumFractionDigits: 2 });
}
