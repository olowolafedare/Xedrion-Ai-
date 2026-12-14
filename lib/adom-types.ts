/**
 * Adom Global Commerce data shapes shared by the server (lib/adom-*.ts) and the
 * browser (components/Adom*.tsx). No server imports.
 */

/** One product on sale, from the public Adom Global Commerce products API. */
export type AdomProduct = {
  id: string;
  name: string;
  category: string;
  seller: string;
  location: string;
  country: string;
  brand: string;
  model: string;
  condition: string;
  negotiable: boolean;
  /** Naira. */
  price: number;
  oldPrice: number | null;
  inStock: boolean;
  image: string | null;
  summary: string;
  specs: string[];
  url: string;
};

/** What the browser shows under the answer: product cards and a link to Adom. */
export type AdomCards = {
  kind: "search" | "orders" | "cart";
  products?: AdomProduct[];
  total?: number;
  url: string;
};
