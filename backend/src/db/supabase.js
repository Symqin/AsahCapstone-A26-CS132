import { createClient } from '@supabase/supabase-js';
import { ApiError } from '../lib/ApiError.js';

let client;

export function getSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  // Prefer the publishable key so database Row Level Security remains in force.
  const apiKey = process.env.SUPABASE_PUBLISHABLE_KEY
    ?? process.env.SUPABASE_SECRET_KEY
    ?? process.env.SUPABASE_SERVICE_KEY;

  if (!url || !apiKey) {
    throw new ApiError(
      503,
      'SERVICE_UNAVAILABLE',
      'Koneksi database belum dikonfigurasi.',
    );
  }

  if (!client) {
    client = createClient(url, apiKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
  }

  return client;
}
