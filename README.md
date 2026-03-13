# PriceOracle

x402-gated real-time price feed. $0.001 USDC per call. Data from CoinGecko.

```bash
# Returns 402 without payment
curl http://localhost:4020/price/ETH

# With X-Payment header → real price data
curl -H "X-Payment: <signed-usdc>" http://localhost:4020/price/ETH
# {"symbol":"ETH","price_usd":2191.72,"change_24h":"-1.23%",...}
```

Built for The Synthesis hackathon — github.com/deluagent
