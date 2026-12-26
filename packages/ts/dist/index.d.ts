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
export declare const DEFAULT_BASE = "https://api.sterlingchain.net";
export declare const MINTS: {
    readonly SLUSD: "92B5Ubkm5JBVGQeEeMnrkmmL6NpAGAirUua62BWAhZyJ";
    readonly '92C': "92k8rwgvovnWXAC5eE7ASMekSuphLiA9iS16UsAHCdWo";
    readonly wSTRL: "9kugBqSVwBWdASa6rdRWAcgNvkHLreuy6EnEEHumonNh";
    readonly USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
    readonly SOL: "So11111111111111111111111111111111111111112";
};
export interface VerifiedToken {
    symbol: string;
    mint: string;
    decimals: number;
    name: string;
    logoURI: string;
    verified: boolean;
    verified_by: string;
    chain: string;
    metadata_uri: string;
    pools: Array<{
        id: string;
        kind: string;
        address: string;
        program: string;
    }> | null;
}
export interface QuoteResponse {
    inputMint: string;
    inAmount: string;
    outputMint: string;
    outAmount: string;
    otherAmountThreshold: string;
    slippageBps: number;
    priceImpactPct: string;
    routePlan: Array<{
        swapInfo: {
            ammKey: string;
            label: string;
            inputMint: string;
            outputMint: string;
            inAmount: string;
            outAmount: string;
        };
    }>;
    provenance: string;
    note?: string;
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
    swapTransaction: string;
    executable: boolean;
    lastValidBlockHeight: number;
    recentBlockhash: string;
    route: any[];
    expectedOutAmount: string;
    outAmount: string;
    priceImpactPct: string;
    sizeBytes: number;
    ixCount: number;
    simulation: any;
    priorityApplied: {
        mode: string;
        computeUnitLimit: number;
        computeUnitPriceMicroLamports: number;
        prioritizationFeeLamports: number | null;
        source: string;
    } | null;
    broadcast: false;
    signature_serveur: false;
}
/** Snapshot pousse par GET /v1/stream/prices (SSE, toutes les 5 s). */
export interface PriceSnapshot {
    ts: string;
    parity_target_usd: number;
    prices: Record<string, {
        usd: number | null;
        provenance: string;
    }>;
    venues: Record<string, any>;
    spread_bps_6aKy: number | null;
    provenance: string;
}
export declare class SterlingBot {
    private base;
    private timeoutMs;
    constructor(base?: string, timeoutMs?: number);
    private req;
    /** Registre souverain: SLUSD, 92C, wSTRL + pools + attestations + qualification SCS. */
    getVerifiedTokens(): Promise<{
        schema: string;
        issuer: string;
        contact: string;
        parity_target_usd: number;
        tokens: VerifiedToken[];
        count: number;
    }>;
    /** Prix USD live (oracle L3 prioritaire). Sans argument: nos 3 tokens souverains. */
    getPrice(mints?: string[]): Promise<Record<string, {
        usdPrice: number | null;
        provenance: string;
    }>>;
    /** Reserves reelles des venues + attestation de parite L3. */
    getReserves(): Promise<any>;
    /** Cotation reelle dans les DEUX sens. amount en ATOMES (SLUSD/92C: x100, USDC: x1e6). */
    getQuote(inputMint: string, outputMint: string, amount: number | string, slippageBps?: number): Promise<QuoteResponse>;
    /** Ticket RFQ Desk 1493 (DvP). Co-signature requise COTE CLIENT. */
    requestRfq(sellAsset: 'SLUSD' | '92C', buyAsset: 'USDC' | 'SOL', amount: number): Promise<any>;
    /** POST /v1/swap -> tx Solana base64 NON SIGNEE. Le wallet du bot signe et paie.
     *  Drop-in Jupiter: `priority` regle prioritizationFeeLamports (entier|'auto') /
     *  computeUnitPriceMicroLamports. Retourne swapTransaction, lastValidBlockHeight,
     *  outAmount, priceImpactPct, priorityApplied. */
    buildSwapTransaction(quoteResponse: QuoteResponse | any, userPublicKey: string, wrapAndUnwrapSol?: boolean, priority?: SwapPriority): Promise<SwapResponse>;
    /** GET /v1/stream/prices (SSE). Pousse un snapshot toutes les 5 s.
     *  Retourne { close } pour arreter proprement (zero fuite). Node >= 18 (fetch natif). */
    streamPrices(onPrice: (snap: PriceSnapshot) => void, opts?: {
        signal?: AbortSignal;
        onError?: (e: Error) => void;
    }): {
        close: () => void;
    };
    getOpenApi(): Promise<any>;
    health(): Promise<any>;
}
export default SterlingBot;
