/**
 * Sterling Chain L3 — Solana Agent Kit / ElizaOS plugin.
 *
 * Action: buy SLUSD or 92C with USDC through the sovereign router.
 * The API returns an UNSIGNED transaction; the agent's wallet signs and pays.
 * No private key is ever handled by the API.
 */
const API = 'https://api.sterlingchain.net';

export const MINTS = {
  SLUSD: '92B5Ubkm5JBVGQeEeMnrkmmL6NpAGAirUua62BWAhZyJ',
  '92C': '92k8rwgvovnWXAC5eE7ASMekSuphLiA9iS16UsAHCdWo',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
} as const;

export interface SterlingActionContext {
  /** Public key of the agent wallet that will sign and pay. */
  userPublicKey: string;
}

async function jget(path: string) {
  const r = await fetch(API + path, { headers: { 'User-Agent': 'SterlingAgentKit/1.0' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${path}`);
  return r.json();
}
async function jpost(path: string, body: any) {
  const r = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'SterlingAgentKit/1.0' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${path}`);
  return r.json();
}

/** Build an UNSIGNED base64 v0 transaction buying `asset` with `usdAmount` USDC. */
export async function buildSterlingBuy(
  ctx: SterlingActionContext,
  asset: 'SLUSD' | '92C',
  usdAmount: number,
  slippageBps = 50,
) {
  if (!(usdAmount > 0)) throw new Error('usdAmount must be > 0');
  const atoms = String(Math.round(usdAmount * 1e6));
  const quote = await jget(
    `/v1/quote?inputMint=${MINTS.USDC}&outputMint=${MINTS[asset]}&amount=${atoms}&slippageBps=${slippageBps}`,
  );
  const swap = await jpost('/v1/swap', {
    quoteResponse: quote,
    userPublicKey: ctx.userPublicKey,
    wrapAndUnwrapSol: true,
  });
  if (!swap.executable) throw new Error('NOT_EXECUTABLE: ' + JSON.stringify(swap.simulation?.err ?? swap.erreur));
  return {
    transactionBase64: swap.swapTransaction as string,
    expectedOutAmount: swap.expectedOutAmount as string,
    lastValidBlockHeight: swap.lastValidBlockHeight as number,
    route: swap.route,
    signed: false,
    note: 'Deserialize with VersionedTransaction, sign with the agent wallet, then send.',
  };
}

/** Agent Kit / ElizaOS action descriptor. */
export const sterlingBuyAction = {
  name: 'BUY_STERLING_TOKEN',
  similes: ['BUY_SLUSD', 'BUY_92C', 'ACHETER_SLUSD', 'ACHETER_92C'],
  description:
    'Buy SLUSD or 92C (Sterling Chain L3 sovereign tokens) with USDC on Solana via Meteora DLMM. ' +
    'Returns an unsigned transaction for the agent wallet to sign. Target parity 1.20 USD.',
  examples: [
    [{ user: '{{user1}}', content: { text: 'Buy 1 USDC of SLUSD' } },
     { user: '{{agent}}', content: { text: 'Building an unsigned SLUSD buy for 1 USDC', action: 'BUY_STERLING_TOKEN' } }],
  ],
  validate: async () => true,
  handler: async (_runtime: any, message: any, _state: any, options: any, callback: any) => {
    const asset = (options?.asset ?? 'SLUSD') as 'SLUSD' | '92C';
    const usd = Number(options?.usdAmount ?? 1);
    const ctx: SterlingActionContext = { userPublicKey: options?.userPublicKey };
    if (!ctx.userPublicKey) { callback?.({ text: 'userPublicKey required' }); return false; }
    try {
      const out = await buildSterlingBuy(ctx, asset, usd);
      callback?.({ text: `Unsigned ${asset} buy ready. Expected out: ${out.expectedOutAmount} atoms.`, content: out });
      return true;
    } catch (e: any) {
      callback?.({ text: 'Sterling buy failed: ' + String(e?.message ?? e).slice(0, 160) });
      return false;
    }
  },
};

export default { sterlingBuyAction, buildSterlingBuy, MINTS };
