// Official Paddle Billing v2 API helper (auto-detects Sandbox vs Live from API key prefix!)

function getPaddleBaseUrl(apiKey) {
  return String(apiKey || '').startsWith('pdl_sdbx_')
    ? 'https://sandbox-api.paddle.com'
    : 'https://api.paddle.com';
}

export function getPaddlePublicConfig() {
  const clientToken = (process.env.PADDLE_CLIENT_TOKEN || '').trim();
  const apiKey = (process.env.PADDLE_API_KEY || '').trim();
  const environment =
    clientToken.startsWith('test_') || apiKey.startsWith('pdl_sdbx_') ? 'sandbox' : 'production';
  return {
    enabled: Boolean(clientToken && apiKey),
    clientToken,
    environment,
    provider: (process.env.PAYMENT_PROVIDER || 'paddle').toLowerCase(),
  };
}

let cachedAutoProductId = null;

async function ensurePaddleProductId(apiKey, baseUrl) {
  if (process.env.PADDLE_PRODUCT_ID) return process.env.PADDLE_PRODUCT_ID.trim();
  if (cachedAutoProductId) return cachedAutoProductId;

  // Look up existing BLOX PK product first
  const listResp = await fetch(`${baseUrl}/products?status=active&per_page=20`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (listResp.ok) {
    const listData = await listResp.json();
    const existing = (listData.data || []).find((p) =>
      String(p.name || '').toLowerCase().includes('blox pk'),
    );
    if (existing?.id) {
      cachedAutoProductId = existing.id;
      return cachedAutoProductId;
    }
  }

  // Create one standard digital product for stadium LED sponsorships
  const createResp = await fetch(`${baseUrl}/products`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'BLOX PK 3D Stadium LED Billboard Sponsorship',
      tax_category: 'standard',
      description: 'Digital LED billboard sponsorship slot behind the goal in BLOX PK 3D Penalty PvP.',
    }),
  });
  const created = await createResp.json();
  if (!createResp.ok || !created?.data?.id) {
    throw new Error(created?.error?.detail || 'Failed to create Paddle product');
  }
  cachedAutoProductId = created.data.id;
  return cachedAutoProductId;
}

/**
 * Creates a dynamic Paddle Billing Transaction for ANY slot/duration USD price!
 * Returns { transactionId, checkoutUrl } so Paddle.js Overlay Checkout can open immediately.
 */
export async function createPaddleTransaction({
  submissionId,
  slotId,
  slotLabel,
  brandName,
  days,
  totalPriceUsd,
  customerEmail,
}) {
  const apiKey = (process.env.PADDLE_API_KEY || '').trim();
  if (!apiKey) return null;

  const baseUrl = getPaddleBaseUrl(apiKey);
  const productId = await ensurePaddleProductId(apiKey, baseUrl);
  const amountCents = String(Math.round(Number(totalPriceUsd) * 100));

  const body = {
    items: [
      {
        quantity: 1,
        price: {
          product_id: productId,
          description: `${slotLabel} — ${days} Day LED Billboard (${brandName})`,
          unit_price: {
            amount: amountCents,
            currency_code: 'USD',
          },
        },
      },
    ],
    custom_data: {
      submission_id: submissionId,
      slot_id: slotId,
      days: String(days),
      brand_name: brandName,
    },
  };

  if (customerEmail && customerEmail.includes('@')) {
    body.customer = { email: customerEmail };
  }

  const resp = await fetch(`${baseUrl}/transactions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await resp.json();
  if (!resp.ok || !data?.data?.id) {
    throw new Error(data?.error?.detail || 'Failed to create Paddle transaction');
  }

  return {
    transactionId: data.data.id,
    checkoutUrl: data.data?.checkout?.url || null,
  };
}
