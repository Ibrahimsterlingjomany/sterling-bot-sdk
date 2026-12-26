#!/usr/bin/env python3
"""Sterling Chain L3 — MCP server (stdio, zero dependency).

Exposes the sovereign Solana router (SLUSD / 92C) to any MCP-compatible agent.
Read + quote only. The server NEVER signs and NEVER broadcasts.
"""
import json
import sys
import urllib.parse
import urllib.request

BASE = "https://api.sterlingchain.net"
UA = {"User-Agent": "SterlingMCP/1.2", "Content-Type": "application/json"}

TOOLS = [
    {"name": "get_verified_tokens", "description": "Sovereign registry: SLUSD and 92C mints, decimals, pools, L3 attestations.",
     "inputSchema": {"type": "object", "properties": {}}},
    {"name": "get_price", "description": "Live USD prices (L3 oracle priority).",
     "inputSchema": {"type": "object", "properties": {"ids": {"type": "string"}}}},
    {"name": "get_reserves", "description": "Real venue reserves + L3 parity attestation.",
     "inputSchema": {"type": "object", "properties": {}}},
    {"name": "get_quote", "description": "Real quote both directions. amount in ATOMS (SLUSD/92C x100, USDC x1e6).",
     "inputSchema": {"type": "object", "required": ["inputMint", "outputMint", "amount"],
                     "properties": {"inputMint": {"type": "string"}, "outputMint": {"type": "string"},
                                    "amount": {"type": "string"}, "slippageBps": {"type": "integer", "default": 50}}}},
    {"name": "build_swap_tx", "description": "POST /v1/swap -> UNSIGNED base64 Solana transaction. The client wallet signs and pays. Drop-in Jupiter: prioritizationFeeLamports (int or 'auto') / computeUnitPriceMicroLamports.",
     "inputSchema": {"type": "object", "required": ["quoteResponse", "userPublicKey"],
                     "properties": {"quoteResponse": {"type": "object"}, "userPublicKey": {"type": "string"},
                                    "wrapAndUnwrapSol": {"type": "boolean", "default": True},
                                    "prioritizationFeeLamports": {"description": "Max priority fee in lamports (int) or 'auto'"},
                                    "computeUnitPriceMicroLamports": {"type": "integer", "minimum": 0},
                                    "computeUnitLimit": {"type": "integer", "minimum": 1}}}},
]


def http(path, params=None, body=None):
    url = BASE + path
    if params:
        url += "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers=UA, method="POST" if data else "GET")
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read().decode())


def call(name, args):
    if name == "get_verified_tokens":
        return http("/v1/tokens/verified")
    if name == "get_price":
        return http("/v1/price", {"ids": args.get("ids")})
    if name == "get_reserves":
        return http("/v1/reserves")
    if name == "get_quote":
        return http("/v1/quote", {"inputMint": args["inputMint"], "outputMint": args["outputMint"],
                                  "amount": str(args["amount"]), "slippageBps": args.get("slippageBps", 50)})
    if name == "build_swap_tx":
        body = {"quoteResponse": args["quoteResponse"],
                "userPublicKey": args["userPublicKey"],
                "wrapAndUnwrapSol": args.get("wrapAndUnwrapSol", True)}
        for k in ("prioritizationFeeLamports", "computeUnitPriceMicroLamports", "computeUnitLimit"):
            if args.get(k) is not None:
                body[k] = args[k]
        return http("/v1/swap", body=body)
    raise ValueError("outil inconnu: " + name)


def reply(i, result=None, error=None):
    msg = {"jsonrpc": "2.0", "id": i}
    if error is not None:
        msg["error"] = {"code": -32000, "message": str(error)[:300]}
    else:
        msg["result"] = result
    sys.stdout.write(json.dumps(msg) + "\n")
    sys.stdout.flush()


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            continue
        i, m, p = req.get("id"), req.get("method"), req.get("params") or {}
        if m == "initialize":
            reply(i, {"protocolVersion": "2024-11-05", "capabilities": {"tools": {}},
                      "serverInfo": {"name": "sterlingchain", "version": "1.2.0"}})
        elif m == "notifications/initialized":
            continue
        elif m == "tools/list":
            reply(i, {"tools": TOOLS})
        elif m == "tools/call":
            try:
                out = call(p.get("name"), p.get("arguments") or {})
                reply(i, {"content": [{"type": "text", "text": json.dumps(out, ensure_ascii=False)}]})
            except Exception as e:
                reply(i, error=e)
        elif i is not None:
            reply(i, error="methode non supportee: " + str(m))


if __name__ == "__main__":
    main()
