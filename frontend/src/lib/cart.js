// Jumlah bebas asal >= minimum. Step hanya jalan pintas tombol +/−.
export function stepOf(menu) {
  return menu.minimumOrder >= 20 ? 5 : 1;
}

export function normalizeQty(quantity, menu) {
  const qty = Math.floor(Number(quantity));
  return Number.isFinite(qty) && qty > menu.minimumOrder ? qty : menu.minimumOrder;
}

// Tombol +/− meloncat ke kelipatan step berikutnya dari minimum (23 → 25 atau 20).
export function nextUp(quantity, menu) {
  const min = menu.minimumOrder;
  const step = stepOf(menu);
  if (quantity < min) return min;
  return min + (Math.floor((quantity - min) / step) + 1) * step;
}

export function nextDown(quantity, menu) {
  const min = menu.minimumOrder;
  const step = stepOf(menu);
  const sisa = (quantity - min) % step;
  return sisa > 0 ? quantity - sisa : quantity - step;
}

export function reducer(items, action) {
  switch (action.type) {
    case 'add': {
      if (items.some((item) => item.slug === action.menu.slug)) return items;
      return [...items, { slug: action.menu.slug, quantity: action.menu.minimumOrder }];
    }
    case 'inc':
      return items.map((item) =>
        item.slug === action.menu.slug ? { ...item, quantity: nextUp(item.quantity, action.menu) } : item,
      );
    case 'dec':
      return items.flatMap((item) => {
        if (item.slug !== action.menu.slug) return [item];
        const next = nextDown(item.quantity, action.menu);
        return next < action.menu.minimumOrder ? [] : [{ ...item, quantity: next }];
      });
    case 'set':
      return items.map((item) =>
        item.slug === action.menu.slug ? { ...item, quantity: normalizeQty(action.quantity, action.menu) } : item,
      );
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
