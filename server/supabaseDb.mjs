// Lightweight zero-dependency Supabase REST persistence client (uses Node 22+ native fetch)
// Persists rankings, player patterns, 12 paid LED ad slots, and ad submissions across Render restarts/deploys!

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = (process.env.SUPABASE_KEY || '').trim();
const SUPABASE_WRITE_SECRET = (process.env.SUPABASE_WRITE_SECRET || '').trim();

const pendingTimers = new Map();
let lastSyncAt = null;
let lastError = null;

export function isSupabaseReadEnabled() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export function isSupabaseWriteEnabled() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY && SUPABASE_WRITE_SECRET);
}

export function getSupabaseStatus() {
  return {
    readEnabled: isSupabaseReadEnabled(),
    writeEnabled: isSupabaseWriteEnabled(),
    lastSyncAt,
    lastError,
  };
}

function getHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
  };
}

export async function loadSupabaseState(key) {
  if (!isSupabaseReadEnabled()) return null;
  try {
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/blox_kv_state?key=eq.${encodeURIComponent(key)}&select=data,updated_at`,
      { headers: getHeaders() },
    );
    if (!resp.ok) {
      lastError = `read ${key} HTTP ${resp.status}`;
      return null;
    }
    const rows = await resp.json();
    if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
      lastSyncAt = rows[0].updated_at || new Date().toISOString();
      lastError = null;
      return rows[0].data;
    }
    return null;
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
    return null;
  }
}

export async function saveSupabaseStateNow(key, data) {
  if (!isSupabaseWriteEnabled()) return false;
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/write_blox_state`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        p_key: key,
        p_data: data,
        p_secret: SUPABASE_WRITE_SECRET,
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      lastError = `write ${key} HTTP ${resp.status}: ${txt.slice(0, 120)}`;
      console.error('[supabase]', lastError);
      return false;
    }
    lastSyncAt = new Date().toISOString();
    lastError = null;
    return true;
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
    console.error('[supabase] write error:', lastError);
    return false;
  }
}

// Debounced write so high-frequency events (impressions / turns) batch cleanly
export function scheduleSupabaseSave(key, getDataFn, delayMs = 450) {
  if (!isSupabaseWriteEnabled()) return;
  if (pendingTimers.has(key)) {
    clearTimeout(pendingTimers.get(key));
  }
  const timer = setTimeout(() => {
    pendingTimers.delete(key);
    saveSupabaseStateNow(key, getDataFn()).catch(() => {});
  }, delayMs);
  pendingTimers.set(key, timer);
}

// Lightweight ping called by /api/health to prevent Supabase Free tier 7-day auto-pause!
export async function pingSupabase() {
  if (!isSupabaseReadEnabled()) return false;
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/blox_kv_state?select=key&limit=1`, {
      headers: getHeaders(),
    });
    return resp.ok;
  } catch {
    return false;
  }
}
