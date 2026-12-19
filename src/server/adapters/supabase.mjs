/**
 * Supabase Postgres Storage Adapter (Stub)
 * Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment variables.
 * Uses native fetch against Supabase PostgREST when you wire your tables.
 */
export function createSupabaseStore() {
  const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  const message = configured
    ? 'Supabase env vars detected, but table bindings in src/server/adapters/supabase.mjs are not wired yet. Keep STORAGE_DRIVER=json until P2-S2 migrations are enabled.'
    : 'STORAGE_DRIVER=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment variables.';

  const fail = async () => {
    throw new Error(message);
  };

  return {
    driver: 'supabase',
    configured,
    recordEvent: fail,
    recordScan: fail,
    hasProcessedWebhook: fail,
    markWebhookProcessed: fail,
    getDashboardSummary: fail,
    getLatestScoreByHost: fail
  };
}
