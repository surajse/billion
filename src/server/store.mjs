import crypto from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMysqlStore } from './adapters/mysql.mjs';
import { createSupabaseStore } from './adapters/supabase.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DEFAULT_STORE_PATH = join(__dirname, '..', '..', 'data', 'store.json');

const MAX_EVENTS = 5000;
const MAX_SCANS = 500;
const MAX_WEBHOOKS = 1000;

function emptyState() {
  return {
    events: [],
    scans: [],
    sites: [],
    users: [],
    processedWebhooks: {}
  };
}

/**
 * Lightweight zero-dependency persistence layer (JSON file backed).
 * Works out of the box on localhost & Hostinger Business with zero DB setup.
 * Swap with MySQL (see sql/schema.sql) or Supabase Postgres as you scale.
 */
export function createStore(filePath = process.env.STORE_PATH || DEFAULT_STORE_PATH) {
  const driver = String(process.env.STORAGE_DRIVER || 'json').trim().toLowerCase();
  if (driver === 'mysql') return createMysqlStore();
  if (driver === 'supabase') return createSupabaseStore();

  let cache = null;

  async function load() {
    if (cache) return cache;
    try {
      const raw = await readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      cache = {
        events: Array.isArray(parsed.events) ? parsed.events : [],
        scans: Array.isArray(parsed.scans) ? parsed.scans : [],
        sites: Array.isArray(parsed.sites) ? parsed.sites : [],
        users: Array.isArray(parsed.users) ? parsed.users : [],
        processedWebhooks: parsed.processedWebhooks && typeof parsed.processedWebhooks === 'object'
          ? parsed.processedWebhooks
          : {}
      };
    } catch {
      cache = emptyState();
    }
    return cache;
  }

  async function save() {
    if (!cache) return;
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(cache, null, 2), 'utf8');
  }

  return {
    driver: 'json',
    async recordEvent(evt) {
      const state = await load();
      const entry = {
        engine: String(evt.e || evt.engine || 'unknown').slice(0, 40),
        sourceType: evt.t === 'ai_referral' || evt.sourceType === 'ai_referral'
          ? 'ai_referral'
          : 'possible_dark_ai',
        path: String(evt.p || evt.path || '/').slice(0, 255),
        referrer: String(evt.r || evt.referrer || '').slice(0, 255),
        siteKey: String(evt.k || evt.siteKey || 'default').slice(0, 64),
        ts: Number(evt.ts) || Date.now()
      };
      state.events.push(entry);
      if (state.events.length > MAX_EVENTS) {
        state.events.splice(0, state.events.length - MAX_EVENTS);
      }
      await save();
      return entry;
    },

    async recordScan(report) {
      const state = await load();
      const entry = {
        url: String(report.url || '').slice(0, 512),
        hostname: String(report.hostname || '').slice(0, 255),
        score: Number(report.score || 0),
        grade: String(report.grade || 'F').slice(0, 1),
        scannedAt: report.scannedAt || new Date().toISOString()
      };
      state.scans.unshift(entry);
      if (state.scans.length > MAX_SCANS) {
        state.scans.length = MAX_SCANS;
      }
      await save();
      return entry;
    },

    async hasProcessedWebhook(webhookId) {
      if (!webhookId) return false;
      const state = await load();
      return Boolean(state.processedWebhooks[webhookId]);
    },

    async markWebhookProcessed(webhookId, eventType = 'unknown') {
      if (!webhookId) return;
      const state = await load();
      state.processedWebhooks[webhookId] = {
        eventType: String(eventType).slice(0, 80),
        processedAt: new Date().toISOString()
      };
      const keys = Object.keys(state.processedWebhooks);
      if (keys.length > MAX_WEBHOOKS) {
        for (const k of keys.slice(0, keys.length - MAX_WEBHOOKS)) {
          delete state.processedWebhooks[k];
        }
      }
      await save();
    },

    async registerSite(hostname) {
      const host = String(hostname || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
      if (!host) throw new Error('Please provide a valid hostname.');
      const state = await load();
      const existing = state.sites.find((s) => s.hostname === host);
      if (existing) return existing;
      const site = {
        hostname: host,
        siteKey: crypto.randomBytes(12).toString('hex'),
        createdAt: new Date().toISOString()
      };
      state.sites.push(site);
      await save();
      return site;
    },

    async getDashboardSummary({ siteKey = 'default' } = {}) {
      const scopedKey = String(siteKey || 'default').trim().slice(0, 64) || 'default';
      const state = await load();
      const engines = {};
      const paths = {};
      let aiReferrals = 0;
      let darkAi = 0;

      const filteredEvents = state.events.filter((ev) => (ev.siteKey || 'default') === scopedKey);

      for (const ev of filteredEvents) {
        if (ev.sourceType === 'ai_referral') {
          aiReferrals += 1;
        } else {
          darkAi += 1;
        }
        engines[ev.engine] = (engines[ev.engine] || 0) + 1;
        paths[ev.path] = (paths[ev.path] || 0) + 1;
      }

      const topPaths = Object.entries(paths)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([path, count]) => ({ path, count }));

      return {
        siteKey: scopedKey,
        totals: {
          totalEvents: filteredEvents.length,
          aiReferrals,
          possibleDarkAi: darkAi,
          totalScans: state.scans.length
        },
        engines,
        topPaths,
        recentScans: state.scans.slice(0, 20)
      };
    },

    async getLatestScoreByHost(hostname) {
      const target = String(hostname || '').trim().toLowerCase();
      if (!target) return null;
      const state = await load();
      return state.scans.find((s) => s.hostname.toLowerCase() === target) || null;
    },

    async getUserByEmail(email) {
      const target = String(email || '').trim().toLowerCase();
      if (!target) return null;
      const state = await load();
      return state.users.find((u) => u.email === target) || null;
    },

    async upsertUserPlanFromWebhook(event) {
      const eventType = String(event?.type || '').toLowerCase();
      const data = event?.data || {};
      const email = String(data.customer?.email || data.email || '').trim().toLowerCase();
      if (!email) return null;

      const state = await load();
      let user = state.users.find((u) => u.email === email);
      if (!user) {
        user = {
          email,
          plan: 'free',
          subscriptionStatus: 'none',
          creditsBalance: 100,
          updatedAt: new Date().toISOString()
        };
        state.users.push(user);
      }

      const productId = String(data.product_id || data.metadata?.plan || '').trim();
      const resolvedPlan =
        (process.env.DODO_PRODUCT_AGENCY_MONTHLY && productId === process.env.DODO_PRODUCT_AGENCY_MONTHLY) || productId === 'agency'
          ? 'agency'
          : (process.env.DODO_PRODUCT_PRO_MONTHLY && productId === process.env.DODO_PRODUCT_PRO_MONTHLY) || productId === 'pro'
            ? 'pro'
            : user.plan === 'free' ? 'pro' : user.plan;

      if (eventType === 'subscription.active' || eventType === 'subscription.renewed' || eventType === 'payment.succeeded') {
        user.plan = resolvedPlan;
        user.subscriptionStatus = 'active';
        if (eventType !== 'payment.succeeded' || user.creditsBalance < 500) {
          user.creditsBalance = resolvedPlan === 'agency' ? 2000 : 500;
        }
      } else if (eventType === 'subscription.cancelled' || eventType === 'subscription.on_hold') {
        user.plan = 'free';
        user.subscriptionStatus = eventType === 'subscription.cancelled' ? 'cancelled' : 'on_hold';
      }

      user.updatedAt = new Date().toISOString();
      await save();
      return user;
    },

    async consumeCredits(email, amount = 1) {
      const target = String(email || '').trim().toLowerCase();
      const cost = Math.max(1, Number(amount) || 1);
      if (!target) {
        return { allowed: true, remaining: null, overage: false, plan: 'anonymous' };
      }

      const state = await load();
      let user = state.users.find((u) => u.email === target);
      if (!user) {
        user = {
          email: target,
          plan: 'free',
          subscriptionStatus: 'none',
          creditsBalance: 100,
          updatedAt: new Date().toISOString()
        };
        state.users.push(user);
      }

      if (user.creditsBalance >= cost) {
        user.creditsBalance -= cost;
        user.updatedAt = new Date().toISOString();
        await save();
        return { allowed: true, remaining: user.creditsBalance, overage: false, plan: user.plan };
      }

      return { allowed: false, remaining: user.creditsBalance, overage: true, plan: user.plan };
    }
  };
}
