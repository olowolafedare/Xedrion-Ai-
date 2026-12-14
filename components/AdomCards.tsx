"use client";

import { formatNaira } from "@/lib/adom-catalog";
import type { AdomCards as Cards, AdomProduct } from "@/lib/adom-types";

/**
 * Product cards from the Adom Global Commerce plugin, used under chat answers
 * and in the plugin marketplace card. Each links to the product on Adom, where
 * people buy. Shares the .careers-* card styles with the Xedruo Careers plugin.
 */

export function AdomProductList({ products }: { products: AdomProduct[] }) {
  if (!products.length) return null;
  return <div className="careers-list">
    {products.map((product) => <article className="careers-item" key={product.id}>
      <div className="adom-item">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {product.image && <img src={product.image} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
        <div>
          <div className="careers-item-head">
            <div><strong>{product.name}</strong><span>{product.seller}</span></div>
            <div className="adom-price"><strong>{formatNaira(product.price)}</strong>{product.oldPrice !== null && <s>{formatNaira(product.oldPrice)}</s>}</div>
          </div>
          <small className="careers-meta">{[product.location, product.condition, product.negotiable ? "Negotiable" : ""].filter(Boolean).join(" · ")}</small>
        </div>
      </div>
      {product.summary && <p>{product.summary}</p>}
      <div className="careers-actions">
        <small>{product.inStock ? "Available" : "Out of stock"}</small>
        <div><a href={product.url} target="_blank" rel="noreferrer">View on Adom ↗</a></div>
      </div>
    </article>)}
  </div>;
}

/** Cards shown under a chat answer that came from the Adom Global Commerce plugin. */
export default function AdomChatCards({ cards }: { cards: Cards }) {
  const products = cards.products || [];
  const link = cards.kind === "orders" ? "Open your orders on Adom ↗"
    : cards.kind === "cart" ? "Open your cart on Adom ↗"
    : "Browse Adom Global Commerce ↗";
  return <section className="careers-chat-cards" aria-label="Results from Adom Global Commerce">
    {products.length > 0 && <div className="careers-chat-heading"><strong>From Adom Global Commerce</strong>{typeof cards.total === "number" && <small>{cards.total} matching product{cards.total === 1 ? "" : "s"}</small>}</div>}
    <AdomProductList products={products} />
    <div className="careers-chat-links"><a href={cards.url} target="_blank" rel="noreferrer">{link}</a></div>
  </section>;
}
