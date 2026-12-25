"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SterlingBot = exports.MINTS = exports.DEFAULT_BASE = void 0;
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
exports.DEFAULT_BASE = 'https://api.sterlingchain.net';
exports.MINTS = {
    SLUSD: '92B5Ubkm5JBVGQeEeMnrkmmL6NpAGAirUua62BWAhZyJ',
    '92C': '92k8rwgvovnWXAC5eE7ASMekSuphLiA9iS16UsAHCdWo',
    wSTRL: '9kugBqSVwBWdASa6rdRWAcgNvkHLreuy6EnEEHumonNh',
    USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    SOL: 'So11111111111111111111111111111111111111112',
};
class SterlingBot {
    constructor(base = exports.DEFAULT_BASE, timeoutMs = 30000) {
        this.base = base;
        this.timeoutMs = timeoutMs;
        this.base = base.replace(/\/+$/, '');
    }
    async req(path, params, init) {
        const url = this.base + path + (params ? '?' + new URLSearchParams(params).toString() : '');
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), this.timeoutMs);
        try {
            const r = await fetch(url, {
                ...init,
                signal: ctl.signal,
                headers: { 'User-Agent': 'SterlingBotSDK/1.0 (+https://sterlingchain.net)', 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
            });
            if (!r.ok)
                throw new Error(`HTTP ${r.status} sur ${path}`);
            return (await r.json());
        }
        finally {
            clearTimeout(t);
        }
    }
    /** Registre souverain: SLUSD, 92C, wSTRL + pools + attestations + qualification SCS. */
    getVerifiedTokens() {
        return this.req('/v1/tokens/verified');
    }
    /** Prix USD live (oracle L3 prioritaire). Sans argument: nos 3 tokens souverains. */
    getPrice(mints) {
        const ids = (mints ?? [exports.MINTS.SLUSD, exports.MINTS['92C'], exports.MINTS.wSTRL]).join(',');
        return this.req('/v1/price', { ids });
    }
    /** Reserves reelles des venues + attestation de parite L3. */
    getReserves() { return this.req('/v1/reserves'); }
    /** Cotation reelle dans les DEUX sens. amount en ATOMES (SLUSD/92C: x100, USDC: x1e6). */
    getQuote(inputMint, outputMint, amount, slippageBps = 50) {
        return this.req('/v1/quote', { inputMint, outputMint, amount: String(amount), slippageBps: String(slippageBps) });
    }
    /** Ticket RFQ Desk 1493 (DvP). Co-signature requise COTE CLIENT. */
    requestRfq(sellAsset, buyAsset, amount) {
        return this.req('/v1/rfq', undefined, { method: 'POST', body: JSON.stringify({ sellAsset, buyAsset, amount }) });
    }
    /** POST /v1/swap -> tx Solana base64 NON SIGNEE. Le wallet du bot signe et paie. */
    buildSwapTransaction(quoteResponse, userPublicKey, wrapAndUnwrapSol = true) {
        return this.req('/v1/swap', undefined, { method: 'POST', body: JSON.stringify({ quoteResponse, userPublicKey, wrapAndUnwrapSol }) });
    }
    getOpenApi() { return this.req('/v1/openapi.json'); }
    health() { return this.req('/v1/health'); }
}
exports.SterlingBot = SterlingBot;
exports.default = SterlingBot;
// Smoke: tsx index.ts --smoke
if (typeof process !== 'undefined' && process.argv?.includes('--smoke')) {
    (async () => {
        const b = new SterlingBot();
        const t = await b.getVerifiedTokens();
        console.log('tokens:', t.tokens.map(x => x.symbol).join(','), '| contact:', t.contact);
        const p = await b.getPrice();
        console.log('prix:', Object.entries(p).map(([k, v]) => k.slice(0, 6) + '=' + v.usdPrice).join(' '));
        const q = await b.getQuote(exports.MINTS.USDC, exports.MINTS.SLUSD, 1000000);
        console.log('USDC->SLUSD out:', q.outAmount, 'route:', q.routePlan.map(h => h.swapInfo.label).join('>'));
        const q2 = await b.getQuote(exports.MINTS.SLUSD, exports.MINTS.USDC, 100);
        console.log('SLUSD->USDC out:', q2.outAmount);
        const r = await b.requestRfq('SLUSD', 'USDC', 1.0);
        console.log('rfq:', r.id, 'executable:', r.executable, 'desk:', r.desk_status);
        const sw = await b.buildSwapTransaction(q, 'CMqD45Kq5oukPvaMDhzav5RxJqZb1xME1MmV71CzCeTw');
        console.log('swap: executable', sw.executable, '| bytes', sw.sizeBytes, '| lastValidBlockHeight', sw.lastValidBlockHeight, '| expectedOut', sw.expectedOutAmount);
        console.log('SMOKE 6/6');
    })().catch(e => { console.error('SMOKE_ECHEC', String(e).slice(0, 200)); process.exit(1); });
}
