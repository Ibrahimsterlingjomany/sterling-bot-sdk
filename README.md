# Sterling Bot SDK — Sovereign Solana Router (SLUSD / 92C)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Repo:** https://github.com/Ibrahimsterlingjomany/sterling-bot-sdk ·
**Swap UI:** https://sterlingchain.net/swap ·
**API:** https://api.sterlingchain.net/v1/swap

## Install (1 line)

```bash
npm i @sterlingchain/bot-sdk        # TypeScript / Node >= 18
pip install sterling-bot-sdk        # Python >= 3.9, zero dependency
```

## Buy SLUSD in 3 lines

```ts
import { SterlingBot, MINTS } from '@sterlingchain/bot-sdk';
const q = await new SterlingBot().getQuote(MINTS.USDC, MINTS.SLUSD, 1_000_000);
const sw = await new SterlingBot().buildSwapTransaction(q, '<YOUR_WALLET>');
```

## Buy 92C in 3 lines (Python)

```python
from sterling_bot_sdk import SterlingBot, MINTS
q = SterlingBot().get_quote(MINTS["USDC"], MINTS["92C"], 1_000_000)
sw = SterlingBot().build_swap_transaction(q, "<YOUR_WALLET>")
```

`sw.swapTransaction` is an **unsigned base64 v0 transaction** — deserialize, sign with your wallet, send.

## Layout

| Path | Content |
|---|---|
| `packages/ts/` | npm `@sterlingchain/bot-sdk` (compiled `dist/` + `.d.ts`) |
| `packages/python/` | PyPI `sterling-bot-sdk` (zero dependency) |
| `mcp-server/` | MCP stdio server, 5 tools (Smithery / Glama / mcp.so ready) |
| `plugins/solana-agent-kit/` | Solana Agent Kit / ElizaOS action |
| `openapi.json` | OpenAPI 3.1.0 live copy |

---


Sovereign **Sterling Chain L3** router SDK for Solana bots, wallets and AI agents.
Buy and sell **SLUSD** and **92C** directly on our Meteora DLMM / OpenBook v2 venues.

**The server never signs and never broadcasts.** Transactions are returned as
**unsigned base64** — your wallet signs and pays.

- API: `https://api.sterlingchain.net`
- Docs: `https://api.sterlingchain.net/public-sdk/README.md`
- OpenAPI 3.1: `https://api.sterlingchain.net/v1/openapi.json`
- Contact: `contact@sterlingchain.net`

## TypeScript — 3 lines

```ts
import { SterlingBot, MINTS } from '@sterlingchain/bot-sdk';
const bot = new SterlingBot();
console.log(await bot.getPrice());
```

### Buy then sign

```ts
const q  = await bot.getQuote(MINTS.USDC, MINTS.SLUSD, 1_000_000); // 1 USDC
const sw = await bot.buildSwapTransaction(q, '<YOUR_SOLANA_ADDRESS>');
// sw.swapTransaction -> VersionedTransaction.deserialize -> sign -> send
```

## Python — 3 lines (zero dependency)

```python
from sterling_bot_sdk import SterlingBot, MINTS
bot = SterlingBot()
print(bot.get_price())
```

## MCP server (AI agents)

```bash
python3 mcp-server/server.py     # stdio, zero dependency
```
Tools: `get_verified_tokens`, `get_price`, `get_reserves`, `get_quote`, `build_swap_tx`.

## Solana Agent Kit / ElizaOS

```ts
import { sterlingBuyAction } from './plugins/solana-agent-kit';
```

## Solana Actions / Blinks

`GET https://api.sterlingchain.net/actions.json` · `GET/POST /v1/actions/swap`
Compatible with Phantom, Solflare, Backpack Blinks.

## Units

`amount` is in **ATOMS**: SLUSD/92C ×100 · USDC ×1e6 · SOL ×1e9.

## Tokens

| Symbol | Mint | Decimals |
|---|---|---|
| SLUSD | `92B5Ubkm5JBVGQeEeMnrkmmL6NpAGAirUua62BWAhZyJ` | 2 |
| 92C | `92k8rwgvovnWXAC5eE7ASMekSuphLiA9iS16UsAHCdWo` | 2 |

## Safety

- Check `executable` before signing. If false, read `simulation.err`.
- Past `lastValidBlockHeight`, request a fresh quote.
- Exit price reflects **real market depth** and may be below the 1.20 USD commercial target.
- Backing label: "Garanti par l'Asset de Staking L3 (SCS)" — declared position, amount not independently verified.

MIT License.
