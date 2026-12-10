export const MAX_CART_ITEMS = 6;
const ROUTES = new Set(['llm', 'template', 'rule', 'fallback']);

export function toMenuContext(rows) {
  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    price: row.price,
    price_unit: row.unit,
    minimum_order: row.min_qty,
    description: row.description ?? null,
    available: row.is_available,
    category: row.category ?? null,
  }));
}

export function toPublicAction(ml, availableSlugs) {
  if (ml.action === 'contact_owner') return { type: 'contact_owner' };
  if (ml.action !== 'add_to_cart' || !Array.isArray(ml.cartSuggestions)) return null;

  const seen = new Set();
  const items = [];
  for (const suggestion of ml.cartSuggestions) {
    const slug = suggestion?.slug;
    const quantity = Number(suggestion?.qty ?? suggestion?.quantity);
    if (typeof slug !== 'string' || !availableSlugs.has(slug) || seen.has(slug)) continue;
    if (!Number.isInteger(quantity) || quantity < 1) continue;
    seen.add(slug);
    items.push({ slug, quantity });
    if (items.length === MAX_CART_ITEMS) break;
  }
  return items.length ? { type: 'add_to_cart', items } : null;
}

export function toPublicRecommendation(recommendation) {
  if (!recommendation || !Array.isArray(recommendation.items)) return null;
  return {
    guests: Number.isInteger(recommendation.guests) ? recommendation.guests : null,
    budget: Number.isInteger(recommendation.budget) ? recommendation.budget : null,
    currency: 'IDR',
    estimatedTotal: Number(recommendation.estimatedTotal) || 0,
    items: recommendation.items.map((item) => ({
      slug: item.slug,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.subtotal,
    })),
  };
}

export function toAssistantRecord(ml, availableSlugs) {
  const confidence = Number(ml.confidence);
  return {
    content: ml.reply.trim().slice(0, 500),
    intent: ml.intent,
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : null,
    route: ROUTES.has(ml.route) ? ml.route : null,
    action: toPublicAction(ml, availableSlugs),
    recommendation: toPublicRecommendation(ml.recommendation),
    degraded: ml.degraded === true,
  };
}

export function toHistoryMessage(row) {
  const base = {
    messageId: row.id,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
  };
  if (row.role !== 'assistant') return base;
  return {
    ...base,
    intent: row.intent ?? null,
    confidence: row.confidence === null || row.confidence === undefined ? null : Number(row.confidence),
    route: row.route ?? null,
    action: row.action ?? null,
    recommendation: row.recommendation ?? null,
    degraded: row.degraded === true,
  };
}
