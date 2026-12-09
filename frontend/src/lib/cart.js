// Aturan keranjang (docs/CLAUDE.md §7.3), terpisah dari React supaya bisa dites.

/** Kelipatan stepper: 5 untuk menu minimum >= 20, 1 untuk menu satuan (docs/CLAUDE.md §7.3). */
export function stepOf(menu) {
  return menu.minimumOrder >= 20 ? 5 : 1;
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
        // Turun di bawah minimum berarti item dihapus, bukan disimpan di bawah minimum.
        return next < action.menu.minimumOrder ? [] : [{ ...item, quantity: next }];
      });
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
