import { Router } from 'express';
import { getSupabaseAdminClient, getSupabaseClient } from '../db/supabase.js';
import { ApiError } from '../lib/ApiError.js';
import { parseCreateMenu, parseUpdateMenu, toMenuInsert, toMenuRow } from '../lib/menuInput.js';
import { removeMenuImage } from '../lib/menuImage.js';
import { requireAdmin } from '../middleware/auth.js';

const categories = new Set(['box', 'tumpeng', 'liwet', 'bowl', 'lain']);
const menuColumns = [
  'slug',
  'name',
  'category',
  'description',
  'price',
  'unit',
  'min_qty',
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
    imageUrl: row.image_url ?? null,
    available: row.is_available,
    isPopular: row.is_popular,
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
  };
}

function isSlugTaken(error) {
  return error?.code === '23505' || /duplicate key/i.test(error?.message ?? '');
}

export async function nextSortOrder(client) {
  const { data, error } = await client
    .from('menus')
    .select('sort_order')
    .order('sort_order', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Urutan menu belum dapat ditentukan.');
  }

  return data ? Number(data.sort_order) - 1 : 0;
}

export function createMenusRouter({
  getClient = getSupabaseClient,
  getAdminClient = getSupabaseAdminClient,
  getNextSortOrder: getNextOrder = nextSortOrder,
  cleanupImage = removeMenuImage,
} = {}) {
  const router = Router();

  async function cleanupOldImage(client, imageUrl) {
    if (!imageUrl) return;
    try {
      await cleanupImage(client, imageUrl);
    } catch (error) {
      console.error('[menu-image] pembersihan foto gagal:', error.message);
    }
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

      let query = getClient().from('menus').select(menuColumns);

      if (category !== undefined) query = query.eq('category', category);
      if (available === 'true') query = query.eq('is_available', true);

      const { data, error } = await query
        .order('sort_order', { ascending: true })
        .order('slug', { ascending: true });

      if (error) {
        throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Data menu belum dapat diakses.');
      }

      const menus = data.map(toApiMenu);
      const cacheControl = req.get('authorization') ? 'private, no-store' : 'public, max-age=60';
      res.set('Cache-Control', cacheControl);
      return res.json({ data: menus, meta: { count: menus.length } });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/:slug', async (req, res, next) => {
    try {
      const { data, error } = await getClient()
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

  router.post('/', requireAdmin, async (req, res, next) => {
    try {
      const menu = parseCreateMenu(req.body);
      const adminClient = getAdminClient();
      const sortOrder = await getNextOrder(adminClient);
      const { data, error } = await adminClient
        .from('menus')
        .insert(toMenuInsert({ ...menu, sortOrder }))
        .select(menuColumns)
        .maybeSingle();

      if (error) {
        if (isSlugTaken(error)) {
          throw new ApiError(409, 'SLUG_TAKEN', 'Slug menu sudah dipakai menu lain.');
        }
        throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Menu belum dapat disimpan.');
      }

      return res.status(201).json({ data: toApiMenu(data) });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/:slug', requireAdmin, async (req, res, next) => {
    try {
      const patch = parseUpdateMenu(req.body);
      const adminClient = getAdminClient();
      let previousImage = null;
      if ('imageUrl' in patch) {
        const { data: current } = await adminClient
          .from('menus')
          .select('image_url')
          .eq('slug', req.params.slug)
          .maybeSingle();
        previousImage = current?.image_url ?? null;
      }

      const { data, error } = await adminClient
        .from('menus')
        .update(toMenuRow(patch))
        .eq('slug', req.params.slug)
        .select(menuColumns)
        .maybeSingle();

      if (error) {
        throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Perubahan menu belum dapat disimpan.');
      }

      if (!data) {
        throw new ApiError(404, 'MENU_NOT_FOUND', 'Menu tidak ditemukan.');
      }

      if (previousImage && previousImage !== data.image_url) {
        await cleanupOldImage(adminClient, previousImage);
      }

      return res.json({ data: toApiMenu(data) });
    } catch (error) {
      return next(error);
    }
  });

  router.delete('/:slug', requireAdmin, async (req, res, next) => {
    try {
      const adminClient = getAdminClient();
      const { data, error } = await adminClient
        .from('menus')
        .delete()
        .eq('slug', req.params.slug)
        .select('slug, image_url');

      if (error) {
        throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Menu belum dapat dihapus.');
      }

      if (!data || data.length === 0) {
        throw new ApiError(404, 'MENU_NOT_FOUND', 'Menu tidak ditemukan.');
      }

      await cleanupOldImage(adminClient, data[0].image_url);
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export default createMenusRouter();
