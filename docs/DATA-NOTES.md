# CoinGecko data notes (from `npm run probe`, 6 Dec 2026)

These findings come from running the probe against real tokens with the hackathon Analyst key. The pipeline is written against them.

| Finding | Consequence for the pipeline |
|---|---|
| Key: plan "Other", 500 req/min, 500,000 calls/month | Budget about 4k calls/day for this project (`COINGECKO_RPM` is set to 300, below the plan limit) |
| All endpoints answer: `new_pools`, `megafilter`, `trending_pools`, token, `info`, `top_holders`, `top_traders`, `holders_chart`, token `pools`, pool, pool `trades`, `ohlcv`, `pools/multi` | No fallback needed for Analyst-only data |
| **`top_traders` and `top_holders` are empty for tokens only a few hours old.** At about 12–36h they are populated. | Measure at the **24h mark**. If a list is still empty, retry at +30h; if it is still empty after that, mark the token "no PnL data" and leave it out of shares. |
| `top_traders`: `traders` accepts 1–50 or `max` (50). Fields per trader: `address`, `realized_pnl_usd`, `unrealized_pnl_usd`, `token_balance`, `average_buy_price_usd`, `average_sell_price_usd`, `total_buy_count`, `total_sell_count`, `total_buy_usd`, `total_sell_usd`, plus `label`, `type`, `name` (e.g. KOL accounts) | Use `traders=max`. Labels feed "smart money". PnL = realized + unrealized. |
| `top_holders` (40): `rank`, `address`, `label` (e.g. `LP`), `amount`, `percentage`, `value`, `unrealized_pnl_usd`, `realized_pnl_usd`, `average_buy_price_usd`, buy/sell counts | Exclude `label = LP` and pools. Add holders not in top traders. |
| `info`: `developer_address`, `developer_holding_percentage`, `gt_score` (+ details), `mint_authority`, `freeze_authority`, `is_honeypot`, `holders.count`, `holders.distribution_percentage` (top_10, 11_20, 21_40, rest) | `developer_address` identifies the **developer** role directly (confidence 1). |
| `info.launchpad_details`: `graduation_percentage`, `completed`, `completed_at`, `migrated_destination_pool_address` (it does **not** name the launchpad) | The launchpad comes from the launch pool's `dex` id (e.g. `pump-fun`) and the mint suffix (`…pump`, `…bonk`). Graduation time is a useful extra metric. |
| `trades` (≤300, last 24h): `block_timestamp`, `tx_hash`, `tx_from_address`, `kind` (buy/sell), token amounts, `price_*_in_usd`, `volume_in_usd`, `is_anomalous` | Capture the first trades early (+2/+10/+30 min) for **sniper** detection. Skip `is_anomalous`. |
| Pool resources: `pool_created_at`, `reserve_in_usd`, `transactions` (m5…h24 buys/sells/buyers/sellers), `price_change_percentage` | Discovery filter + survival |
