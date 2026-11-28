import { Router } from 'express';
import { ApiError } from '../lib/ApiError.js';
import { getSupabaseClient } from '../db/supabase.js';

const router = Router();
const categories = new Set(['box', 'tumpeng', 'liwet', 'bowl', 'lain']);
const menuColumns = [
  'slug',
  'name',
  'category',
  'description',
  'price',
  'unit',
  'min_qty',
  'lead_time_hours',
  'image_url',
  'is_available',
  'is_popular',
  'sort_order',
  'updated_at',
].join(',');

function toApiMenu(row) {
  return {
    slug: row.slug,
    name: row.name,
    category: row.category,
    description: row.description,
    price: row.price,
    priceUnit: row.unit,
    minimumOrder: row.min_qty,
    leadTimeHours: row.lead_time_hours ?? null,
    imageUrl: row.image_url ?? null,
    available: row.is_available,
    isPopular: row.is_popular,
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const unknownParameters = Object.keys(req.query).filter(
      (key) => !['category', 'available'].includes(key),
    );

    if (unknownParameters.length > 0) {
      throw new ApiError(400, 'BAD_REQUEST', 'Query parameter tidak dikenal.');
    }

    const { category } = req.query;
    const available = req.query.available ?? 'true';

    if (category !== undefined && typeof category !== 'string') {
      throw new ApiError(400, 'BAD_REQUEST', 'Query category harus satu nilai.');
    }

    if (category !== undefined && !categories.has(category)) {
      throw new ApiError(400, 'INVALID_CATEGORY', 'Kategori menu tidak dikenal.');
    }

    if (!['true', 'false'].includes(available)) {
      throw new ApiError(400, 'BAD_REQUEST', 'Query available harus true atau false.');
    }

    const supabase = getSupabaseClient();
    let query = supabase.from('menus').select(menuColumns);

    if (category !== undefined) query = query.eq('category', category);
    if (available === 'true') query = query.eq('is_available', true);

    const { data, error } = await query
      .order('sort_order', { ascending: true })
      .order('slug', { ascending: true });

    if (error) {
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Data menu belum dapat diakses.');
    }

    const menus = data.map(toApiMenu);
    res.set('Cache-Control', 'public, max-age=60');
    return res.json({ data: menus, meta: { count: menus.length } });
  } catch (error) {
    return next(error);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const { data, error } = await getSupabaseClient()
      .from('menus')
      .select(menuColumns)
      .eq('slug', req.params.slug)
      .maybeSingle();

    if (error) {
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Data menu belum dapat diakses.');
    }

    if (!data) {
      throw new ApiError(404, 'MENU_NOT_FOUND', 'Menu tidak ditemukan.');
    }

    return res.json({ data: toApiMenu(data) });
  } catch (error) {
    return next(error);
  }
});

export default router;
