import test from "node:test";
import assert from "node:assert/strict";
import { parseAdomProducts, searchAdomProducts } from "../lib/adom-catalog.ts";
import { detectAdomIntent } from "../lib/adom-intent.ts";

const ORIGIN = "https://adom-global-commerce.xedruo.com";
const item = (over) => ({
  id: "x", name: "Thing", category: "electronics", seller: "Seller", location: "Lagos", country: "Nigeria", condition: null, brand: null,
  model: null, priceType: "fixed", price: 1000, oldPrice: null, image: null, stock: 1, blurb: "", specs: [], ...over,
});
const PAYLOAD = {
  source: "database",
  products: [
    item({ id: "smartphone-pro", name: "Smartphone Pro 256GB", price: 485000, oldPrice: 529000, brand: "Orbit", specs: ["Dual SIM"] }),
    item({ id: "headphones", name: "Studio Headphones", price: 60000, location: "Abuja", image: "/api/media/a.jpg" }),
    item({ id: "sneakers", name: "Premium Sneakers", category: "fashion", price: 45000, stock: 0, image: "https://tracker.example/a.jpg", priceType: "negotiable" }),
    item({ id: "card-holder", name: "Card Holder", category: "fashion", price: 5000 }),
    item({ id: "corolla", name: "Toyota Corolla 2015", category: "vehicles", price: 7500000 }),
    item({ id: "broken", name: "No price", price: 0 }),
    null,
  ],
};
const products = parseAdomProducts(PAYLOAD, ORIGIN);
const ids = (search) => searchAdomProducts(products, search).map((product) => product.id);

test("reads products from the public API and skips unusable ones", () => {
  assert.deepEqual(products.map((product) => product.id), ["smartphone-pro", "headphones", "sneakers", "card-holder", "corolla"]);
  assert.equal(products[0].url, ORIGIN + "/product/smartphone-pro");
  assert.equal(products[0].oldPrice, 529000);
  assert.equal(products[2].inStock, false);
  assert.equal(products[2].negotiable, true);
  assert.deepEqual(parseAdomProducts({ error: "nope" }, ORIGIN), []);
  assert.deepEqual(parseAdomProducts(null, ORIGIN), []);
});

test("only shows photos hosted by Adom", () => {
  assert.equal(products[1].image, ORIGIN + "/api/media/a.jpg");
  assert.equal(products[2].image, null);
  const image = (value) => parseAdomProducts({ products: [item({ image: value })] }, ORIGIN)[0].image;
  assert.equal(image("seller-product-media/7/photo.jpg"), ORIGIN + "/api/media/seller-product-media/7/photo.jpg");
  assert.equal(image(ORIGIN + "/api/media/b.png"), ORIGIN + "/api/media/b.png");
  assert.equal(image("//tracker.example/a.jpg"), null);
  assert.equal(image("javascript:alert(1)"), null);
});

test("filters by keyword, place and price", () => {
  assert.deepEqual(ids({ q: "phones" }), ["smartphone-pro"]);
  assert.deepEqual(ids({ q: "sneaker" }), ["sneakers"]);
  assert.deepEqual(ids({ q: "car" }), ["corolla"]);
  assert.deepEqual(ids({ q: "fashion", sort: "low" }), ["card-holder", "sneakers"]);
  assert.deepEqual(ids({ q: "orbit smartphone" }), ["smartphone-pro"]);
  assert.deepEqual(ids({ q: "orbit sneakers" }), []);
  assert.deepEqual(ids({ location: "abuja" }), ["headphones"]);
  assert.deepEqual(ids({ minPrice: 40000, maxPrice: 60000, sort: "high" }), ["headphones", "sneakers"]);
  assert.equal(ids({}).length, 5);
});

const search = (over) => ({ kind: "search", explicit: true, q: "", location: null, minPrice: null, maxPrice: null, sort: null, ...over });

test("understands shopping questions that name Adom", () => {
  assert.deepEqual(detectAdomIntent("Show me phones on Adom"), search({ q: "phones" }));
  assert.deepEqual(detectAdomIntent("find sneakers under 50k in Lagos on Adom"), search({ q: "sneakers", location: "Lagos", maxPrice: 50000 }));
  assert.deepEqual(detectAdomIntent("cheapest laptop on adom global commerce between ₦100,000 and 1.2m"), search({ q: "laptop", minPrice: 100000, maxPrice: 1200000, sort: "low" }));
  assert.deepEqual(detectAdomIntent("what products are on Adom?"), search({}));
  assert.deepEqual(detectAdomIntent("I want to order rice from Adom"), search({ q: "rice" }));
  assert.deepEqual(detectAdomIntent("does Adom store sell generators"), search({ q: "generators" }));
  assert.deepEqual(detectAdomIntent("find a tv over 40 inch on adom"), search({ q: "tv 40 inch" }));
});

test("sends orders and cart questions to the person's Adom account", () => {
  assert.deepEqual(detectAdomIntent("where is my order from Adom?"), { kind: "orders" });
  assert.deepEqual(detectAdomIntent("show my adom orders"), { kind: "orders" });
  assert.deepEqual(detectAdomIntent("what's in my Adom cart"), { kind: "cart" });
});

test("recognises a clear wish to buy without naming Adom", () => {
  assert.deepEqual(detectAdomIntent("I want to buy a laptop under 300k"), search({ explicit: false, q: "laptop", maxPrice: 300000 }));
  assert.deepEqual(detectAdomIntent("where can I buy sneakers in Abuja?"), search({ explicit: false, q: "sneakers", location: "Abuja" }));
});

test("leaves ordinary questions alone", () => {
  for (const query of [
    "What is Adom Global Commerce?",
    "latest news on Adom FM",
    "what does adom mean in Twi",
    "how do I sell on Adom",
    "I want to sell my phone on Adom",
    "what is the delivery fee on Adom",
    "should I buy Tesla stock",
    "I want to buy bitcoin",
    "best phones to buy in 2026",
    "track my order",
    "in order to learn python what should I do",
    "Explain the court order in this case",
    "How does buy now pay later work",
    "latest Arsenal result",
    "I want to buy",
    "",
  ]) assert.equal(detectAdomIntent(query), null, query);
});
