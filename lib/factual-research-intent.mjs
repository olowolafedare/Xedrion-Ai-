const factualQuestion = /^(who|what|when|where|which|whose|whom|why|how many|how much|how old|how long|how|is|are|was|were|does|do|did)\\b/i;
const researchExplanation = /^(explain|define|compare|contrast|review|summarize|summarise|analyse|analyze|evaluate|what are the (causes|effects|benefits|risks|advantages|disadvantages)|tell me about)\\b/i;
const creativeRequest = /^(?:please\\s+)?(?:write|draft|compose|create|generate|make|design|draw|imagine|brainstorm|roleplay)\\b|^(?:please\\s+)?(?:can|could|would)\\s+you\\s+(?:write|draft|compose|create|generate|make|design|draw|imagine|brainstorm|roleplay)\\b/i;

/** Route direct factual and research questions through retrieval, not creative requests. */
export function shouldAutoSearchForQuery(query) {
  const q = String(query ?? "").trim();
  if (!q || creativeRequest.test(q)) return false;
  return factualQuestion.test(q) || researchExplanation.test(q);
}
