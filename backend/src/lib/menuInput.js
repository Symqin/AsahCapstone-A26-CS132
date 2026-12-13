import { ApiError } from './ApiError.js';

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const CATEGORIES = new Set(['box', 'tumpeng', 'liwet', 'bowl', 'lain']);
export const UNITS = new Set(['porsi', 'pcs']);

const CREATE_FIELDS = [
  'slug',
  'name',
  'category',
  'description',
  'price',
  'priceUnit',
  'minimumOrder',
  'imageUrl',
  'available',
  'isPopular',
];

const UPDATE_FIELDS = [
  'name',
  'category',
  'description',
  'price',
  'priceUnit',
  'minimumOrder',
  'imageUrl',
  'available',
  'isPopular',
  'sortOrder',
];

const IMMUTABLE_FIELDS = ['slug'];

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function validationError(details) {
  return new ApiError(422, 'VALIDATION_ERROR', 'Ada isian yang perlu diperbaiki.', details);
}

function checkUnknownFields(body, allowed, details) {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      details.push({
        field: key,
        message: IMMUTABLE_FIELDS.includes(key)
          ? 'Field ini tidak bisa diubah.'
          : 'Field tidak dikenal.',
      });
    }
  }
}

function checkSlug(value, details) {
  const slug = typeof value === 'string' ? value.trim() : '';
  if (!slug) details.push({ field: 'slug', message: 'Slug wajib diisi.' });
  else if (slug.length > 60) details.push({ field: 'slug', message: 'Slug maksimal 60 karakter.' });
  else if (!SLUG_PATTERN.test(slug)) {
    details.push({
      field: 'slug',
      message: 'Slug hanya boleh huruf kecil, angka, dan tanda hubung.',
    });
  }
  return slug;
}

function checkName(value, details) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) details.push({ field: 'name', message: 'Nama menu wajib diisi.' });
  else if (name.length > 60) details.push({ field: 'name', message: 'Nama menu maksimal 60 karakter.' });
  return name;
}

function checkCategory(value, details) {
  if (typeof value !== 'string' || !CATEGORIES.has(value)) {
    details.push({ field: 'category', message: 'Kategori menu tidak dikenal.' });
    return null;
  }
  return value;
}

function checkDescription(value, details) {
  if (typeof value !== 'string') {
    details.push({ field: 'description', message: 'Deskripsi wajib berupa teks.' });
    return '';
  }
  if (value.trim().length === 0) {
    details.push({ field: 'description', message: 'Deskripsi wajib diisi.' });
  }
  if (value.trim().length > 160 || value.length > 160) {
    details.push({ field: 'description', message: 'Deskripsi maksimal 160 karakter.' });
  }
  return value;
}

function checkPrice(value, details) {
  if (!Number.isInteger(value) || value < 1) {
    details.push({ field: 'price', message: 'Harga harus bilangan bulat minimal 1.' });
    return 0;
  }
  return value;
}

function checkUnit(value, details) {
  if (typeof value !== 'string' || !UNITS.has(value)) {
    details.push({ field: 'priceUnit', message: 'Satuan harus porsi atau pcs.' });
    return null;
  }
  return value;
}

function checkMinimumOrder(value, details) {
  if (!Number.isInteger(value) || value < 1) {
    details.push({ field: 'minimumOrder', message: 'Minimal pesan harus bilangan bulat minimal 1.' });
    return 0;
  }
  return value;
}

function checkImageUrl(value, details) {
  if (value === undefined) return null;
  if (value === null) return null;
  if (typeof value !== 'string' || !isHttpUrl(value)) {
    details.push({ field: 'imageUrl', message: 'Foto harus berupa URL http(s) yang valid.' });
    return null;
  }
  return value;
}

function checkBoolean(value, field, fallback, details) {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') {
    details.push({ field, message: `${field} harus true atau false.` });
    return fallback;
  }
  return value;
}

function checkSortOrder(value, details) {
  if (value === undefined) return 0;
  if (!Number.isInteger(value)) {
    details.push({ field: 'sortOrder', message: 'Urutan harus bilangan bulat.' });
    return 0;
  }
  return value;
}

function assertBody(body, allowed) {
  if (!isObject(body)) {
    throw new ApiError(400, 'BAD_REQUEST', 'Body harus berupa objek JSON.');
  }
  const details = [];
  checkUnknownFields(body, allowed, details);
  return details;
}

export function parseCreateMenu(body) {
  const details = assertBody(body, CREATE_FIELDS);

  const menu = {
    slug: checkSlug(body.slug, details),
    name: checkName(body.name, details),
    category: checkCategory(body.category, details),
    description: checkDescription(body.description, details),
    price: checkPrice(body.price, details),
    priceUnit: checkUnit(body.priceUnit, details),
    minimumOrder: checkMinimumOrder(body.minimumOrder, details),
    imageUrl: checkImageUrl(body.imageUrl, details),
    available: checkBoolean(body.available, 'available', true, details),
    isPopular: checkBoolean(body.isPopular, 'isPopular', false, details),
  };

  if (details.length) throw validationError(details);
  return menu;
}

export function parseUpdateMenu(body) {
  const details = assertBody(body, UPDATE_FIELDS);

  const patch = {};
  if ('name' in body) patch.name = checkName(body.name, details);
  if ('category' in body) patch.category = checkCategory(body.category, details);
  if ('description' in body) patch.description = checkDescription(body.description, details);
  if ('price' in body) patch.price = checkPrice(body.price, details);
  if ('priceUnit' in body) patch.priceUnit = checkUnit(body.priceUnit, details);
  if ('minimumOrder' in body) patch.minimumOrder = checkMinimumOrder(body.minimumOrder, details);
  if ('imageUrl' in body) patch.imageUrl = checkImageUrl(body.imageUrl, details);
  if ('available' in body) patch.available = checkBoolean(body.available, 'available', true, details);
  if ('isPopular' in body) patch.isPopular = checkBoolean(body.isPopular, 'isPopular', false, details);
  if ('sortOrder' in body) patch.sortOrder = checkSortOrder(body.sortOrder, details);

  if (Object.keys(patch).length === 0 && details.length === 0) {
    details.push({ field: 'body', message: 'Kirim minimal satu field yang ingin diubah.' });
  }

  if (details.length) throw validationError(details);
  return patch;
}

const COLUMN_BY_FIELD = {
  name: 'name',
  category: 'category',
  description: 'description',
  price: 'price',
  priceUnit: 'unit',
  minimumOrder: 'min_qty',
  imageUrl: 'image_url',
  available: 'is_available',
  isPopular: 'is_popular',
  sortOrder: 'sort_order',
};

export function toMenuRow(menu) {
  const row = {};
  for (const [field, column] of Object.entries(COLUMN_BY_FIELD)) {
    if (menu[field] !== undefined) row[column] = menu[field];
  }
  return row;
}

export function toMenuInsert(menu) {
  return {
    slug: menu.slug,
    name: menu.name,
    category: menu.category,
    ...toMenuRow(menu),
  };
}
