#!/usr/bin/env python3
"""@sterlingchain/bot-sdk - client Python ZERO DEPENDANCE (stdlib).

3 lignes pour consommer l'API souveraine Sterling Chain L3:
    from sterling_bot_sdk import SterlingBot
    bot = SterlingBot()
    print(bot.get_price())

Aucune cle requise pour la lecture/cotation. Le serveur ne signe JAMAIS:
les payloads de transaction sont NON SIGNES, a signer cote client.
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

DEFAULT_BASE = "https://api.sterlingchain.net"
UA = "SterlingBotSDK/1.0 (+https://sterlingchain.net)"

# Tokens commerciaux actifs: SLUSD et 92C. wSTRL = l3_native_later (hors vitrine active).
MINTS = {
    "SLUSD": "92B5Ubkm5JBVGQeEeMnrkmmL6NpAGAirUua62BWAhZyJ",
    "92C": "92k8rwgvovnWXAC5eE7ASMekSuphLiA9iS16UsAHCdWo",
    "wSTRL": "9kugBqSVwBWdASa6rdRWAcgNvkHLreuy6EnEEHumonNh",
    "USDC": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "SOL": "So11111111111111111111111111111111111111112",
}


class SterlingBot:
    def __init__(self, base: str = DEFAULT_BASE, timeout: int = 30):
        self.base = base.rstrip("/")
        self.timeout = timeout

    def _req(self, path: str, params=None, method="GET", body=None):
        url = self.base + path
        if params:
            url += "?" + urllib.parse.urlencode(params)
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(url, data=data, method=method,
                                     headers={"User-Agent": UA, "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=self.timeout) as r:
            return json.loads(r.read().decode("utf-8"))

    def get_verified_tokens(self):
        """Registre souverain: SLUSD, 92C, wSTRL (mints, decimales, pools, attestations)."""
        return self._req("/v1/tokens/verified")

    def get_price(self, mints=None):
        """Prix USD live. Sans argument: nos 3 tokens souverains."""
        ids = mints or [MINTS["SLUSD"], MINTS["92C"], MINTS["wSTRL"]]
        return self._req("/v1/price", {"ids": ",".join(ids)})

    def get_reserves(self):
        """Reserves reelles des venues + attestation de parite L3."""
        return self._req("/v1/reserves")

    def get_quote(self, input_mint: str, output_mint: str, amount: int, slippage_bps: int = 50):
        """Cotation reelle dans les deux sens. amount en ATOMES."""
        return self._req("/v1/quote", {"inputMint": input_mint, "outputMint": output_mint,
                                       "amount": str(amount), "slippageBps": str(slippage_bps)})

    def request_rfq(self, sell_asset: str, buy_asset: str, amount: float):
        """Ticket RFQ Desk 1493 (DvP). Co-signature requise COTE CLIENT."""
        return self._req("/v1/rfq", method="POST",
                         body={"sellAsset": sell_asset, "buyAsset": buy_asset, "amount": amount})

    def build_swap_transaction(self, quote_response: dict, user_public_key: str,
                               wrap_and_unwrap_sol: bool = True):
        """POST /v1/swap -> transaction Solana base64 NON SIGNEE.

        Le wallet du bot signe et paie en Mainnet. Le serveur ne signe JAMAIS.
        Retourne: swapTransaction, executable, lastValidBlockHeight, route,
        expectedOutAmount, simulation.
        """
        return self._req("/v1/swap", method="POST", body={
            "quoteResponse": quote_response,
            "userPublicKey": user_public_key,
            "wrapAndUnwrapSol": wrap_and_unwrap_sol,
        })

    def get_openapi(self):
        return self._req("/v1/openapi.json")

    def health(self):
        return self._req("/v1/health")


def _smoke() -> int:
    b = SterlingBot()
    ok = 0
    t = b.get_verified_tokens()
    print("tokens:", [x["symbol"] for x in t.get("tokens", [])], "contact:", t.get("contact"))
    ok += 1
    p = b.get_price()
    print("prix:", {k[:6]: v.get("usdPrice") for k, v in p.items()})
    ok += 1
    q = b.get_quote(MINTS["USDC"], MINTS["SLUSD"], 1_000_000)
    print("quote USDC->SLUSD out:", q.get("outAmount"), "route:",
          [h["swapInfo"]["label"] for h in q.get("routePlan", [])])
    ok += 1
    q2 = b.get_quote(MINTS["SLUSD"], MINTS["USDC"], 100)
    print("quote SLUSD->USDC out:", q2.get("outAmount"))
    ok += 1
    r = b.request_rfq("SLUSD", "USDC", 1.0)
    print("rfq:", r.get("id"), "executable:", r.get("executable"), "desk:", r.get("desk_status"))
    ok += 1
    sw = b.build_swap_transaction(q, "CMqD45Kq5oukPvaMDhzav5RxJqZb1xME1MmV71CzCeTw")
    print("swap: executable", sw.get("executable"), "| bytes", sw.get("sizeBytes"),
          "| lastValidBlockHeight", sw.get("lastValidBlockHeight"),
          "| expectedOut", sw.get("expectedOutAmount"))
    ok += 1
    print("SMOKE", ok, "/6")
    return 0


if __name__ == "__main__":
    import sys
    raise SystemExit(_smoke() if "--smoke" in sys.argv else 0)
