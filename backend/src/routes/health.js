import { Router } from 'express';
import { checkMlHealth } from '../chat/mlClient.js';
import { getSupabaseClient } from '../db/supabase.js';

const router = Router();

function jakartaTimestamp() {
  const localTime = new Date(Date.now() + 7 * 60 * 60 * 1000)
    .toISOString()
    .replace('Z', '');

  return `${localTime}+07:00`;
}

router.get('/', async (_req, res) => {
  let db = 'down';

  try {
    const { error } = await getSupabaseClient()
      .from('menus')
      .select('slug')
      .limit(1);

    if (!error) db = 'ok';
  } catch {
    db = 'down';
  }

  const ml = await checkMlHealth();

  res.json({
    status: 'ok',
    db,
    ml,
    time: jakartaTimestamp(),
  });
});

export default router;
