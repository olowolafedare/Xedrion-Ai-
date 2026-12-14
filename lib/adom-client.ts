import "server-only";

import { parseAdomProducts, searchAdomProducts, type AdomSearch } from "@/lib/adom-catalog";
import type { AdomProduct } from "@/lib/adom-types";

/**
 * Reads products from Adom Global Commerce's public products API, the same
 * address its own storefront uses: https://adom-global-commerce.xedruo.com/api/products.
 * No API key and no changes on the Adom side. Never import this from browser code.
 */

const DEFAULT_ORIGIN = "https://adom-global-commerce.xedruo.com";
const TIMEOUT_MS = 10_000;
const UNAVAILABLE = "Adom Global Commerce is temporarily unavailable. Please try again later.";

export type AdomSearchResult = { ok: true; products: AdomProduct[] } | { ok: false; error: string };

/** Where Adom Global Commerce lives. */
export function adomOrigin(): string {
  return (process.env.ADOM_COMMERCE_ORIGIN?.trim() || DEFAULT_ORIGIN).replace(/\/+$/, "");
}

export async function searchAdom(search: AdomSearch): Promise<AdomSearchResult> {
  try {
    const origin = adomOrigin();
    const response = await fetch(origin + "/api/products", {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const payload = await response.json() as { source?: unknown; products?: unknown };
    if (!Array.isArray(payload?.products)) throw new Error("unexpected response");
    // Without its database Adom serves bundled sample products; never show those as real listings.
    if (payload.source === "bundled") throw new Error("Adom is serving sample products");
    return { ok: true, products: searchAdomProducts(parseAdomProducts(payload, origin), search) };
  } catch (error) {
    console.error("Adom Global Commerce products could not be read:", error instanceof Error ? error.message : error);
    return { ok: false, error: UNAVAILABLE };
  }
}
