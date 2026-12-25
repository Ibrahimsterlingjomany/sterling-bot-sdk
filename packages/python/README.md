# @sterlingchain/bot-sdk

SDK souverain **Sterling Chain L3** pour bots externes, market makers et agents IA.
Consomme directement `SLUSD`, `92C` et `wSTRL` via **Meteora DLMM / OpenBook v2 / Desk 1493**.

- API : `https://api.sterlingchain.net`
- Site : `https://sterlingchain.net` · Contact : `contact@sterlingchain.net`
- **Aucune clé requise** pour la lecture et la cotation.
- **Le serveur ne signe jamais et ne diffuse jamais.** Tout payload est NON SIGNÉ, à signer côté client.

## Tokens souverains

| Symbole | Mint | Décimales |
|---|---|---|
| SLUSD | `92B5Ubkm5JBVGQeEeMnrkmmL6NpAGAirUua62BWAhZyJ` | 2 |
| 92C | `92k8rwgvovnWXAC5eE7ASMekSuphLiA9iS16UsAHCdWo` | 2 |
| wSTRL | `9kugBqSVwBWdASa6rdRWAcgNvkHLreuy6EnEEHumonNh` | 9 |

⚠️ **Unités** : `amount` est en **ATOMES**. SLUSD/92C ×100 · USDC ×1e6 · SOL ×1e9.
Diviser du SLUSD par 1e6 le sous-évalue ×10 000.

## Python — 3 lignes (zéro dépendance)

```python
from sterling_bot_sdk import SterlingBot, MINTS
bot = SterlingBot()
print(bot.get_price())
```

### Achat puis revente (SLUSD)

```python
# 1. cotation aller : 1 USDC -> SLUSD
q = bot.get_quote(MINTS["USDC"], MINTS["SLUSD"], 1_000_000, slippage_bps=50)
print(q["outAmount"], [h["swapInfo"]["label"] for h in q["routePlan"]])

# 2. cotation retour : 1 SLUSD -> USDC (prix d'exécution RÉEL, profondeur bornée)
q2 = bot.get_quote(MINTS["SLUSD"], MINTS["USDC"], 100, slippage_bps=50)
print(q2["outAmount"], q2["otherAmountThreshold"])

# 3. règlement RFQ Desk 1493 (DvP atomique, co-signature côté client)
r = bot.request_rfq("SLUSD", "USDC", 1.0)
print(r["id"], r["ticket"], r["desk_status"])
```

## TypeScript — 3 lignes (fetch natif, Node >= 18)

```ts
import { SterlingBot, MINTS } from '@sterlingchain/bot-sdk';
const bot = new SterlingBot();
console.log(await bot.getPrice());
```

```ts
const q = await bot.getQuote(MINTS.USDC, MINTS['92C'], 1_000_000, 50);
const r = await bot.requestRfq('92C', 'USDC', 1.0);
```

## Swap exécutable — `buildSwapTransaction()`

Le serveur construit une **vraie transaction Solana v0 sérialisée en base64, NON SIGNÉE**.
**C'est le wallet du bot qui signe et paie en Mainnet.** Le serveur ne signe jamais, ne diffuse jamais.

```python
q  = bot.get_quote(MINTS["USDC"], MINTS["SLUSD"], 1_000_000)   # 1 USDC
sw = bot.build_swap_transaction(q, "<ADRESSE_SOLANA_DU_BOT>", wrap_and_unwrap_sol=True)
print(sw["executable"], sw["lastValidBlockHeight"], sw["expectedOutAmount"], sw["sizeBytes"])
# sw["swapTransaction"] = base64 v0 NON SIGNEE -> a signer cote client
```

```ts
const q  = await bot.getQuote(MINTS.USDC, MINTS.SLUSD, 1_000_000);
const sw = await bot.buildSwapTransaction(q, '<ADRESSE_SOLANA_DU_BOT>');
// sw.swapTransaction (base64) -> VersionedTransaction.deserialize -> sign -> send
```

Champs retournés : `swapTransaction`, `executable`, `lastValidBlockHeight`, `recentBlockhash`,
`route`, `expectedOutAmount`, `sizeBytes`, `ixCount`, `simulation`, `broadcast: false`, `signature_serveur: false`.

⚠️ Si `executable: false`, la simulation a échoué : **ne pas signer**. Le motif est dans `simulation.err`.
⚠️ `lastValidBlockHeight` dépassé ⇒ re-demander une cotation (blockhash périmé).

## Tokens commerciaux actifs

**`SLUSD` et `92C` uniquement.** `wSTRL` est marqué **`status: "l3_native_later"`** : il reste
documenté dans le registre mais **hors vitrine commerciale active et hors quotes prioritaires**.

## Endpoints

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/v1/tokens/verified` | registre souverain + pools + attestations + qualification SCS |
| GET | `/v1/price?ids=` | prix USD live, provenance `SOUVERAIN_L3` |
| GET | `/v1/reserves` | réserves réelles des venues + attestation de parité L3 |
| GET | `/v1/quote` | cotation réelle **dans les deux sens** |
| POST | `/v1/rfq` | ticket RFQ Desk 1493 prêt à co-signer |
| POST | `/v1/swap` | **transaction base64 NON SIGNÉE** prête à signer par le bot |
| GET | `/v1/openapi.json` | OpenAPI 3.1 pour découverte automatique |
| GET | `/v1/health` | vivacité + état du moteur |

## Agents IA / MCP

`mcp_manifest.json` déclare 6 outils consommables par Solana Agent Kit, Claude,
Qwen ou tout runtime OpenAI-compatible. Transport HTTP, sans authentification en lecture.

## Garde-fous (opposables)

- `executable: false` sur les tickets RFQ : **aucune sortie automatique** sans contrepartie financée co-signante.
- Le prix de **sortie** reflète la profondeur réelle : il peut être **inférieur** à la cible commerciale 1,20 $.
  Le SDK ne maquille jamais une cotation.
- Qualification obligatoire : **« Garanti par l'Asset de Staking L3 (SCS) »**, nature **POSITION DÉCLARÉE**,
  `montant_verifie_independamment: false`. Ne jamais diffuser le libellé nu.
- Sanctuaires en lecture seule : `pool_1`, `pool_3`, `pool_6`, `2o5D`. Aucune écriture pool côté serveur.

## Smoke

```bash
python3 sterling_bot_sdk.py --smoke
npx tsx index.ts --smoke
```
