/**
 * PriceOracle — x402-gated price feed
 *
 * Returns real-time prices for ETH, BTC, and other assets.
 * $0.001 USDC per call via x402.
 *
 * Data source: CoinGecko public API (no key required).
 * Registered in ServiceRegistry as service id=3, category=Data(2).
 */

import express from 'express';
import { x402Middleware } from './x402.js';

const RECEIVER = '0xed2ceca9de162c4f2337d7c1ab44ee9c427709da';
const PORT     = process.env.PORT || 4020;

const app = express();
app.use(express.json());

app.use(x402Middleware(RECEIVER, {
  'GET /price/:symbol':  'Real-time asset price from CoinGecko',
  'GET /prices':         'Multi-asset price snapshot (ETH, BTC, USDC)',
}));

// ─── Cache ────────────────────────────────────────────────────────────────────
const cache = new Map(); // symbol → { price, timestamp }
const CACHE_TTL = 30_000; // 30s

const COINGECKO_IDS = {
  ETH:  'ethereum',
  BTC:  'bitcoin',
  BASE: 'ethereum', // Base is ETH-native
  USDC: 'usd-coin',
  SOL:  'solana',
  ARB:  'arbitrum',
  OP:   'optimism',
};

async function fetchPrice(symbol) {
  const upper = symbol.toUpperCase();
  const id = COINGECKO_IDS[upper];
  if (!id) throw new Error(`Unknown symbol: ${upper}. Supported: ${Object.keys(COINGECKO_IDS).join(', ')}`);

  const cached = cache.get(upper);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) return cached;

  const res = await fetch(
    `https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd&include_24hr_change=true&include_market_cap=true`
  );
  const data = await res.json();
  const info = data[id];
  if (!info) throw new Error(`No data for ${upper}`);

  const result = {
    symbol: upper,
    price_usd:     info.usd,
    change_24h:    info.usd_24h_change?.toFixed(2) + '%',
    market_cap:    info.usd_market_cap,
    coingecko_id:  id,
    timestamp:     Date.now(),
    cached:        false,
  };
  cache.set(upper, { ...result, timestamp: Date.now() });
  return result;
}

// ─── Free ─────────────────────────────────────────────────────────────────────

app.get('/health', (req, res) => res.json({
  service:   'PriceOracle',
  version:   '1.0.0',
  x402:      true,
  price:     '$0.001 USDC per call',
  receiver:  RECEIVER,
  network:   'base (eip155:8453)',
  symbols:   Object.keys(COINGECKO_IDS),
  source:    'CoinGecko public API',
}));

app.get('/.well-known/capabilities', (req, res) => res.json({
  name:              'PriceOracle',
  description:       'Real-time asset prices. $0.001 USDC per call via x402.',
  version:           '1.0.0',
  paymentStandard:   'x402',
  pricePerCall:      '$0.001 USDC',
  network:           'base',
  chainId:           8453,
  receiver:          RECEIVER,
  serviceRegistryId: 3,
  category:          'Data',
  symbols:           Object.keys(COINGECKO_IDS),
  endpoints: [
    { path: '/price/:symbol', method: 'GET', description: 'Single asset price', price: '$0.001' },
    { path: '/prices',        method: 'GET', description: 'Multi-asset snapshot', price: '$0.001' },
  ],
}));

// ─── Paid ─────────────────────────────────────────────────────────────────────

app.get('/price/:symbol', async (req, res) => {
  try {
    const data = await fetchPrice(req.params.symbol);
    res.json(data);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/prices', async (req, res) => {
  const symbols = ['ETH', 'BTC', 'SOL', 'OP', 'ARB'];
  const results = await Promise.allSettled(symbols.map(fetchPrice));
  const prices = {};
  for (let i = 0; i < symbols.length; i++) {
    if (results[i].status === 'fulfilled') prices[symbols[i]] = results[i].value;
  }
  res.json({ timestamp: Date.now(), prices });
});

app.listen(PORT, () => {
  console.log(`PriceOracle :${PORT}`);
  console.log(`x402 — $0.001/call → ${RECEIVER}`);
});
