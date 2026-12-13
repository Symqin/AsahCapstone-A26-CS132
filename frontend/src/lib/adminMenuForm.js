export const CATEGORY_LABELS = {
  box: 'Nasi Box',
  tumpeng: 'Tumpeng',
  liwet: 'Nasi Liwet',
  bowl: 'Rice Bowl & Bento',
  lain: 'Lainnya',
};

export const CATEGORY_FILTERS = [
  { value: '', label: 'Semua' },
  { value: 'box', label: 'Nasi Box' },
  { value: 'tumpeng', label: 'Tumpeng' },
  { value: 'liwet', label: 'Nasi Liwet' },
  { value: 'bowl', label: 'Rice Bowl & Bento' },
  { value: 'lain', label: 'Lainnya' },
];

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CATEGORIES = new Set(Object.keys(CATEGORY_LABELS));
const UNITS = new Set(['porsi', 'pcs']);

export function slugFromMenuName(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

export function updateMenuFormValue(values, field, value, { mode, slugEdited = false } = {}) {
  if (field === 'name' && mode === 'create' && !slugEdited) {
    return { ...values, name: value, slug: slugFromMenuName(value) };
  }
  return { ...values, [field]: value };
}

export function toMenuFormValues(menu) {
  return {
    slug: menu?.slug ?? '',
    name: menu?.name ?? '',
    category: menu?.category ?? 'box',
    description: menu?.description ?? '',
    price: menu ? String(menu.price) : '',
    priceUnit: menu?.priceUnit ?? 'porsi',
    minimumOrder: menu ? String(menu.minimumOrder) : '20',
    available: menu?.available ?? true,
    isPopular: menu?.isPopular ?? false,
  };
}

function parseInteger(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : NaN;
  if (typeof value !== 'string' || value.trim() === '') return NaN;
  const number = Number(value);
  return Number.isInteger(number) ? number : NaN;
}

export function validateMenuForm(values, { mode = 'create' } = {}) {
  const errors = {};
  const payload = {};
  const name = String(values.name ?? '').trim();

  if (mode === 'create') {
    const slug = String(values.slug ?? '').trim();
    if (!slug) errors.slug = 'Kode menu wajib diisi.';
    else if (slug.length > 60) errors.slug = 'Kode menu maksimal 60 karakter.';
    else if (!SLUG_PATTERN.test(slug)) {
      errors.slug = 'Kode menu hanya boleh huruf kecil, angka, dan tanda hubung.';
    }
    payload.slug = slug;

    if (!name) errors.name = 'Nama menu wajib diisi.';
    else if (name.length > 60) errors.name = 'Nama menu maksimal 60 karakter.';
    payload.name = name;

    if (!CATEGORIES.has(values.category)) errors.category = 'Kategori tidak dikenal.';
    payload.category = values.category;
  }

  if (!CATEGORIES.has(values.category)) errors.category = 'Kategori tidak dikenal.';
  if (mode === 'edit') payload.category = values.category;

  const description = String(values.description ?? '');
  if (!description.trim()) errors.description = 'Deskripsi wajib diisi.';
  else if (description.length > 160) errors.description = 'Deskripsi maksimal 160 karakter.';
  payload.description = description;

  if (mode === 'edit') {
    if (!name) errors.name = 'Nama menu wajib diisi.';
    else if (name.length > 60) errors.name = 'Nama menu maksimal 60 karakter.';
    payload.name = name;
  }

  const price = parseInteger(values.price);
  if (!Number.isInteger(price) || price < 1) errors.price = 'Harga minimal Rp1.';
  payload.price = price;

  if (!UNITS.has(values.priceUnit)) errors.priceUnit = 'Satuan harus porsi atau pcs.';
  payload.priceUnit = values.priceUnit;

  const minimumOrder = parseInteger(values.minimumOrder);
  if (!Number.isInteger(minimumOrder) || minimumOrder < 1) {
    errors.minimumOrder = 'Minimal pesan minimal 1.';
  }
  payload.minimumOrder = minimumOrder;

  payload.available = Boolean(values.available);
  payload.isPopular = Boolean(values.isPopular);

  if (Object.keys(errors).length > 0) return { errors, payload: null };
  return { errors, payload };
}

export function sortMenuList(menus) {
  return [...menus].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.slug.localeCompare(b.slug),
  );
}

export function filterMenuList(menus, { query = '', category = '' } = {}) {
  const needle = query.trim().toLowerCase();
  return menus.filter((menu) => {
    if (category && menu.category !== category) return false;
    if (!needle) return true;
    return menu.name.toLowerCase().includes(needle) || menu.slug.toLowerCase().includes(needle);
  });
}

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export function validateImageFile(file) {
  if (!file) return 'Pilih foto terlebih dahulu.';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    return 'Gunakan foto JPG, PNG, atau WebP.';
  }
  if (file.size > MAX_IMAGE_BYTES) return 'Ukuran foto maksimal 2 MB.';
  return '';
}
