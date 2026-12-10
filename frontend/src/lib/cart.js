
export function stepOf(menu) {
  return menu.minimumOrder >= 20 ? 5 : 1;
}

export function normalizeQty(quantity, menu) {
  const min = menu.minimumOrder;
  if (quantity <= min) return min;
  const step = stepOf(menu);
  return min + Math.ceil((quantity - min) / step) * step;
}

export function reducer(items, action) {
  switch (action.type) {
    case 'add': {
      if (items.some((item) => item.slug === action.menu.slug)) return items;
      return [...items, { slug: action.menu.slug, quantity: action.menu.minimumOrder }];
    }
    case 'inc':
      return items.map((item) =>
        item.slug === action.menu.slug ? { ...item, quantity: item.quantity + stepOf(action.menu) } : item,
      );
    case 'dec':
      return items.flatMap((item) => {
        if (item.slug !== action.menu.slug) return [item];
        const next = item.quantity - stepOf(action.menu);
        return next < action.menu.minimumOrder ? [] : [{ ...item, quantity: next }];
      });
    case 'addMany': {
      const next = [...items];
      for (const { menu, quantity } of action.entries) {
        if (!menu || menu.available === false) continue;
        const qty = normalizeQty(quantity, menu);
        const index = next.findIndex((item) => item.slug === menu.slug);
        if (index === -1) next.push({ slug: menu.slug, quantity: qty });
        else next[index] = { ...next[index], quantity: qty };
      }
      return next;
    }
    case 'remove':
      return items.filter((item) => item.slug !== action.slug);
    case 'replace':
      return action.items;
    case 'clear':
      return [];
    default:
      return items;
  }
}
