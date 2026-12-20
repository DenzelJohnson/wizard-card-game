import { createClient } from '@supabase/supabase-js';

import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';

// Playwright can use a disposable stack. Release builds always use the game backend.
const testUrl = import.meta.env.DEV && import.meta.env.VITE_TEST_SUPABASE_URL;
const testKey = import.meta.env.DEV && import.meta.env.VITE_TEST_SUPABASE_KEY;

export const supabase = createClient(testUrl || SUPABASE_URL, testKey || SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
