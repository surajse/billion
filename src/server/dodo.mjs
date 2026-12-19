import crypto from 'node:crypto';

const PLAN_ENV_MAP = {
  pro: 'DODO_PRODUCT_PRO_MONTHLY',
  agency: 'DODO_PRODUCT_AGENCY_MONTHLY',
  credits: 'DODO_PRODUCT_SCAN_CREDITS'
};

export function getDodoBaseUrl() {
  return process.env.DODO_PAYMENTS_MODE === 'live_mode'
    ? 'https://live.dodopayments.com'
    : 'https://test.dodopayments.com';
}

export function isDodoConfigured() {
  return Boolean(process.env.DODO_PAYMENTS_API_KEY);
}

/**
 * Creates a Dodo Payments Checkout Session for a SaaS subscription or credit pack.
 */
export async function createCheckoutSession({ plan, customerEmail, returnUrl }) {
  const envKey = PLAN_ENV_MAP[plan];
  if (!envKey) {
    throw new Error(`Unknown plan "${plan}". Expected one of: pro, agency, credits.`);
  }

  const productId = process.env[envKey];
  if (!process.env.DODO_PAYMENTS_API_KEY || !productId) {
    return {
      configured: false,
      message: `Dodo Payments is in preview mode. Set DODO_PAYMENTS_API_KEY and ${envKey} in your Hostinger environment variables to activate live MRR checkout.`
    };
  }

  const payload = {
    product_cart: [{ product_id: productId, quantity: 1 }],
    return_url: returnUrl || `${process.env.APP_URL || 'https://aitrafficgravity.com'}/?checkout=success`,
    ...(customerEmail ? { customer: { email: customerEmail } } : {})
  };

  const res = await fetch(`${getDodoBaseUrl()}/checkouts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.DODO_PAYMENTS_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Dodo checkout creation failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  return {
    configured: true,
    checkoutUrl: data.checkout_url,
    sessionId: data.session_id
  };
}

/**
 * Verifies Standard Webhooks / Dodo Payments HMAC-SHA256 webhook signatures.
 * Uses constant-time comparison to prevent timing attacks.
 */
export function verifyDodoWebhookSignature({ rawBody, headers, secret }) {
  if (!secret) return false;
  const webhookId = headers['webhook-id'];
  const webhookTimestamp = headers['webhook-timestamp'];
  const webhookSignature = headers['webhook-signature'];

  if (!webhookId || !webhookTimestamp || !webhookSignature) return false;

  const normalizedSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  let secretBytes;
  try {
    secretBytes = Buffer.from(normalizedSecret, 'base64');
  } catch {
    return false;
  }

  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const expected = crypto.createHmac('sha256', secretBytes).update(signedContent).digest('base64');
  const expectedBuf = Buffer.from(expected, 'utf8');

  const candidates = String(webhookSignature)
    .split(/\s+/)
    .map((part) => (part.startsWith('v1,') ? part.slice(3) : part));

  return candidates.some((sig) => {
    const sigBuf = Buffer.from(sig, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expectedBuf);
  });
}

/**
 * Validates a Dodo Payments license key for Agency / self-hosted Pro installs.
 */
export async function validateLicenseKey({ licenseKey, instanceName }) {
  const key = String(licenseKey || '').trim();
  if (!key) {
    throw new Error('Please provide a licenseKey.');
  }

  if (!process.env.DODO_PAYMENTS_API_KEY) {
    return {
      configured: false,
      valid: false,
      message: 'Dodo Payments is in preview mode. Set DODO_PAYMENTS_API_KEY to enable live license key validation.'
    };
  }

  const res = await fetch(`${getDodoBaseUrl()}/licenses/validate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.DODO_PAYMENTS_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      license_key: key,
      ...(instanceName ? { instance_name: String(instanceName).slice(0, 120) } : {})
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    return {
      configured: true,
      valid: false,
      status: res.status,
      error: errText.slice(0, 200)
    };
  }

  const data = await res.json();
  return {
    configured: true,
    valid: Boolean(data.valid),
    data
  };
}

/**
 * Reports a metered usage event to Dodo Payments for usage-based billing.
 * Gracefully returns preview state when DODO_PAYMENTS_API_KEY is unset.
 */
export async function reportDodoUsageEvent({ customerId, eventName = 'gravity_scan', metadata = {} }) {
  if (!process.env.DODO_PAYMENTS_API_KEY || !customerId) {
    return {
      configured: false,
      reported: false,
      message: 'Dodo usage metering is in preview mode (set DODO_PAYMENTS_API_KEY and customerId to enable).'
    };
  }

  const payload = {
    events: [
      {
        event_id: crypto.randomUUID(),
        customer_id: String(customerId),
        event_name: String(eventName),
        timestamp: new Date().toISOString(),
        metadata
      }
    ]
  };

  const res = await fetch(`${getDodoBaseUrl()}/events/ingest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.DODO_PAYMENTS_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  return {
    configured: true,
    reported: res.ok,
    status: res.status
  };
}


