const BUCKET = 'menu-images';
const PUBLIC_PREFIX = `/storage/v1/object/public/${BUCKET}/`;
const ADMIN_FOLDER = 'menus/';

export function adminImagePath(imageUrl, supabaseUrl = process.env.SUPABASE_URL) {
  if (typeof imageUrl !== 'string' || !imageUrl || !supabaseUrl) return null;
  try {
    const url = new URL(imageUrl);
    if (url.origin !== new URL(supabaseUrl).origin || !url.pathname.startsWith(PUBLIC_PREFIX)) return null;
    const path = decodeURIComponent(url.pathname.slice(PUBLIC_PREFIX.length));
    if (!path.startsWith(ADMIN_FOLDER) || path.includes('..') || path.length === ADMIN_FOLDER.length) return null;
    return path;
  } catch {
    return null;
  }
}

export async function removeMenuImage(client, imageUrl) {
  const path = adminImagePath(imageUrl);
  if (!path) return false;

  const { count, error } = await client
    .from('menus')
    .select('slug', { count: 'exact', head: true })
    .eq('image_url', imageUrl);
  if (error || count > 0) return false;

  const { error: removeError } = await client.storage.from(BUCKET).remove([path]);
  if (removeError) {
    console.error('[menu-image] foto lama gagal dihapus:', removeError.message);
    return false;
  }
  return true;
}
