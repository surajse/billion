/**
 * Hostinger MySQL / MariaDB Storage Adapter (Stub)
 * Import sql/schema.sql in phpMyAdmin and set MYSQL_URL (or MYSQL_HOST/USER/PASSWORD/DATABASE).
 * Install `mysql2` only when you are ready to switch off the default JSON file store.
 */
export function createMysqlStore() {
  const configured = Boolean(process.env.MYSQL_URL || (process.env.MYSQL_HOST && process.env.MYSQL_DATABASE));
  const message = configured
    ? 'MySQL env vars detected, but the zero-dep core does not bundle mysql2. Run `npm install mysql2` and implement query calls in src/server/adapters/mysql.mjs, or keep STORAGE_DRIVER=json.'
    : 'STORAGE_DRIVER=mysql requires MYSQL_URL (or MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE). Import sql/schema.sql via Hostinger phpMyAdmin first.';

  const fail = async () => {
    throw new Error(message);
  };

  return {
    driver: 'mysql',
    configured,
    recordEvent: fail,
    recordScan: fail,
    hasProcessedWebhook: fail,
    markWebhookProcessed: fail,
    getDashboardSummary: fail,
    getLatestScoreByHost: fail
  };
}
