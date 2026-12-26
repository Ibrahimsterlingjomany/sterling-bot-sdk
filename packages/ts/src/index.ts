/**
 * @sterlingchain/bot-sdk — client TypeScript ZERO DEPENDANCE (fetch natif Node >= 18).
 *
 * 3 lignes pour consommer l'API souveraine Sterling Chain L3:
 *   import { SterlingBot } from '@sterlingchain/bot-sdk';
 *   const bot = new SterlingBot();
 *   console.log(await bot.getPrice());
 *
 * Aucune cle requise en lecture/cotation. Le serveur ne signe JAMAIS et ne diffuse JAMAIS:
 * tout payload de transaction est NON SIGNE, a signer cote client.
 */
export const DEFAULT_BASE = 'https://api.sterlingchain.net';

export const MINTS = {
  SLUSD: '92B5Ubkm5JBVGQeEeMnrkmmL6NpAGAirUua62BWAhZyJ',
  '92C': '92k8rwgvovnWXAC5eE7ASMekSuphLiA9iS16UsAHCdWo',
  wSTRL: '9kugBqSVwBWdASa6rdRWAcgNvkHLreuy6EnEEHumonNh',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  SOL: 'So11111111111111111111111111111111111111112',
} as const;

export interface VerifiedToken {
  symbol: string; mint: string; decimals: number; name: string;
  logoURI: string; verified: boolean; verified_by: string; chain: string;
  metadata_uri: string;
  pools: Array<{ id: string; kind: string; address: string; program: string }> | null;
}
export interface QuoteResponse {
  inputMint: string; inAmount: string; outputMint: string; outAmount: string;
  otherAmountThreshold: string; slippageBps: number; priceImpactPct: string;
  routePlan: Array<{ swapInfo: { ammKey: string; label: string; inputMint: string; outputMint: string; inAmount: string; outAmount: string } }>;
  provenance: string; note?: string;
}

/** Drop-in Jupiter: reglage de la priorite Solana par le bot (directive 26/12/2026). */
export interface SwapPriority {
  /** Frais MAX de priorite en lamports (entier) ou 'auto' (p75 des frais recents). */
  prioritizationFeeLamports?: number | 'auto';
  /** Prix explicite par compute-unit en micro-lamports (prioritaire si fourni). */
  computeUnitPriceMicroLamports?: number;
  /** CU limit explicite (sinon derive de la simulation Mainnet, marge 20%). */
  computeUnitLimit?: number;
}
export interface SwapResponse {
  swapTransaction: string; executable: boolean; lastValidBlockHeight: number;
  recentBlockhash: string; route: any[]; expectedOutAmount: string; outAmount: string;
  priceImpactPct: string; sizeBytes: number; ixCount: number; simulation: any;
  priorityApplied: { mode: string; computeUnitLimit: number; computeUnitPriceMicroLamports: number; prioritizationFeeLamports: number | null; source: string } | null;
  broadcast: false; signature_serveur: false;
}
/** Snapshot pousse par GET /v1/stream/prices (SSE, toutes les 5 s). */
export interface PriceSnapshot {
  ts: string; parity_target_usd: number;
  prices: Record<string, { usd: number | null; provenance: string }>;
  venues: Record<string, any>; spread_bps_6aKy: number | null; provenance: string;
}

export class SterlingBot {
  constructor(private base: string = DEFAULT_BASE, private timeoutMs = 30000) {
    this.base = base.replace(/\/+$/, '');
  }

  private async req<T>(path: string, params?: Record<string, string>, init?: RequestInit): Promise<T> {
    const url = this.base + path + (params ? '?' + new URLSearchParams(params).toString() : '');
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const r = await fetch(url, {
        ...init,
        signal: ctl.signal,
        headers: { 'User-Agent': 'SterlingBotSDK/1.0 (+https://sterlingchain.net)', 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status} sur ${path}`);
      return (await r.json()) as T;
    } finally { clearTimeout(t); }
  }

  /** Registre souverain: SLUSD, 92C, wSTRL + pools + attestations + qualification SCS. */
  getVerifiedTokens() {
    return this.req<{ schema: string; issuer: string; contact: string; parity_target_usd: number; tokens: VerifiedToken[]; count: number }>('/v1/tokens/verified');
  }
  /** Prix USD live (oracle L3 prioritaire). Sans argument: nos 3 tokens souverains. */
  getPrice(mints?: string[]) {
    const ids = (mints ?? [MINTS.SLUSD, MINTS['92C'], MINTS.wSTRL]).join(',');
    return this.req<Record<string, { usdPrice: number | null; provenance: string }>>('/v1/price', { ids });
  }
  /** Reserves reelles des venues + attestation de parite L3. */
  getReserves() { return this.req<any>('/v1/reserves'); }
  /** Cotation reelle dans les DEUX sens. amount en ATOMES (SLUSD/92C: x100, USDC: x1e6). */
  getQuote(inputMint: string, outputMint: string, amount: number | string, slippageBps = 50) {
    return this.req<QuoteResponse>('/v1/quote', { inputMint, outputMint, amount: String(amount), slippageBps: String(slippageBps) });
  }
  /** Ticket RFQ Desk 1493 (DvP). Co-signature requise COTE CLIENT. */
  requestRfq(sellAsset: 'SLUSD' | '92C', buyAsset: 'USDC' | 'SOL', amount: number) {
    return this.req<any>('/v1/rfq', undefined, { method: 'POST', body: JSON.stringify({ sellAsset, buyAsset, amount }) });
  }
  /** POST /v1/swap -> tx Solana base64 NON SIGNEE. Le wallet du bot signe et paie.
   *  Drop-in Jupiter: `priority` regle prioritizationFeeLamports (entier|'auto') /
   *  computeUnitPriceMicroLamports. Retourne swapTransaction, lastValidBlockHeight,
   *  outAmount, priceImpactPct, priorityApplied. */
  buildSwapTransaction(quoteResponse: QuoteResponse | any, userPublicKey: string, wrapAndUnwrapSol = true, priority?: SwapPriority) {
    const body: any = { quoteResponse, userPublicKey, wrapAndUnwrapSol };
    if (priority?.prioritizationFeeLamports !== undefined) body.prioritizationFeeLamports = priority.prioritizationFeeLamports;
    if (priority?.computeUnitPriceMicroLamports !== undefined) body.computeUnitPriceMicroLamports = priority.computeUnitPriceMicroLamports;
    if (priority?.computeUnitLimit !== undefined) body.computeUnitLimit = priority.computeUnitLimit;
    return this.req<SwapResponse>('/v1/swap', undefined, { method: 'POST', body: JSON.stringify(body) });
  }
  /** GET /v1/stream/prices (SSE). Pousse un snapshot toutes les 5 s.
   *  Retourne { close } pour arreter proprement (zero fuite). Node >= 18 (fetch natif). */
  streamPrices(onPrice: (snap: PriceSnapshot) => void, opts?: { signal?: AbortSignal; onError?: (e: Error) => void }): { close: () => void } {
    const ctl = new AbortController();
    if (opts?.signal) opts.signal.addEventListener('abort', () => ctl.abort());
    (async () => {
      try {
        const r = await fetch(this.base + '/v1/stream/prices', { headers: { Accept: 'text/event-stream', 'User-Agent': 'SterlingBotSDK/1.2 (+https://sterlingchain.net)' }, signal: ctl.signal });
        if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
        const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let idx: number;
          while ((idx = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
            const dataLine = chunk.split('\n').find(l => l.startsWith('data: '));
            if (dataLine) { try { onPrice(JSON.parse(dataLine.slice(6)) as PriceSnapshot); } catch { /* ligne non-JSON */ } }
          }
        }
      } catch (e: any) { if (!ctl.signal.aborted) opts?.onError?.(e instanceof Error ? e : new Error(String(e))); }
    })();
    return { close: () => ctl.abort() };
  }
  getOpenApi() { return this.req<any>('/v1/openapi.json'); }
  health() { return this.req<any>('/v1/health'); }
}

export default SterlingBot;

// Smoke: tsx index.ts --smoke
if (typeof process !== 'undefined' && process.argv?.includes('--smoke')) {
  (async () => {
    const b = new SterlingBot();
    const t = await b.getVerifiedTokens();
    console.log('tokens:', t.tokens.map(x => x.symbol).join(','), '| contact:', t.contact);
    const p = await b.getPrice();
    console.log('prix:', Object.entries(p).map(([k, v]) => k.slice(0, 6) + '=' + v.usdPrice).join(' '));
    const q = await b.getQuote(MINTS.USDC, MINTS.SLUSD, 1_000_000);
    console.log('USDC->SLUSD out:', q.outAmount, 'route:', q.routePlan.map(h => h.swapInfo.label).join('>'));
    const q2 = await b.getQuote(MINTS.SLUSD, MINTS.USDC, 100);
    console.log('SLUSD->USDC out:', q2.outAmount);
    const r = await b.requestRfq('SLUSD', 'USDC', 1.0);
    console.log('rfq:', r.id, 'executable:', r.executable, 'desk:', r.desk_status);
    const sw = await b.buildSwapTransaction(q, 'CMqD45Kq5oukPvaMDhzav5RxJqZb1xME1MmV71CzCeTw');
    console.log('swap: executable', sw.executable, '| bytes', sw.sizeBytes, '| lastValidBlockHeight', sw.lastValidBlockHeight, '| expectedOut', sw.expectedOutAmount);
    const swp = await b.buildSwapTransaction(q, '4vUFufp4Smj71HafZcxwmMWdN8LLmwp1LDdemT1EY8Ei', true, { prioritizationFeeLamports: 100000 });
    console.log('swap+priorite: mode', swp.priorityApplied?.mode, '| cuPrice', swp.priorityApplied?.computeUnitPriceMicroLamports, '| priceImpactPct', swp.priceImpactPct, '| sim', swp.simulation?.ok);
    await new Promise<void>((resolve) => {
      let n = 0;
      const h = b.streamPrices((snap) => { n++; console.log('SSE prix SLUSD:', snap.prices?.SLUSD?.usd, '| venues:', Object.keys(snap.venues || {}).join(',')); if (n >= 1) { h.close(); resolve(); } }, { onError: () => resolve() });
      setTimeout(() => { h.close(); resolve(); }, 12000);
    });
    console.log('SMOKE 8/8');
  })().catch(e => { console.error('SMOKE_ECHEC', String(e).slice(0, 200)); process.exit(1); });
}
