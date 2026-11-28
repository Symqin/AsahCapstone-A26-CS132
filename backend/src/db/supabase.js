import { createClient } from '@supabase/supabase-js';
import { ApiError } from '../lib/ApiError.js';

let publicClient;
let adminClient;

function createSupabaseClient(apiKey) {
  return createClient(process.env.SUPABASE_URL, apiKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

export function getSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const apiKey = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !apiKey) {
    throw new ApiError(
      503,
      'SERVICE_UNAVAILABLE',
      'Koneksi database belum dikonfigurasi.',
    );
  }

  if (!publicClient) {
    publicClient = createSupabaseClient(apiKey);
  }

  return publicClient;
}

export function getSupabaseAdminClient() {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new ApiError(
      503,
      'SERVICE_UNAVAILABLE',
      'Koneksi database privat belum dikonfigurasi.',
    );
  }

  if (!adminClient) {
    adminClient = createSupabaseClient(secretKey);
  }

  return adminClient;
}
