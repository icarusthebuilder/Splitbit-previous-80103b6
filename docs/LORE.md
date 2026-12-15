# SPLITBIT: The Lore

*Brand story, voice and visual identity of Splitbit.*

## The question

Every day, thousands of tokens launch on Solana. Each one comes with the same promise: get in early and you win.

Someone does win. Money leaves every launch, and it goes to someone. But nobody keeps the books. Charts show price. Leaderboards show the loudest wallets. Nobody shows, plainly and every day, **who actually got paid, and who paid them.**

Splitbit exists to answer that one question, every day, with receipts. The name says how: it splits the profit of every launch, bit by bit, between the wallets that took it.

## The floor

Think of a launch as a trading floor that opens without warning and runs hottest in its first minute.

We watch that floor from the opening bell:

- We find new launches on pump.fun, PumpSwap, Meteora DBC, Bonk/LaunchLab, Bags and Moonshot.
- We record the trades at two, ten and thirty minutes.
- We come back 24 hours later to see where the money ended up.

We sample about 150 launches a day and follow up to 50 top traders and the top holders of each, so most wallets in a launch are outside the sample.

## The cast

Everyone on the floor plays one of four roles. Each role has a colour, and the colour never changes.

**The Developer** · violet `#6A4CE2`
Made the token. Holds supply before anyone else can buy. Sometimes builds, often sells. When a launch pays out, look here first.

**The Sniper** · red `#EC4647`
Buys in the opening seconds, at a price nobody else will see. A small group that takes a large share. Buying after the first minute often means buying from them.

**Smart Money** · blue `#257DE0`
Wallets with a record of winning across launches, at least $10 at a time. Not insiders, just good at the game, and worth watching.

**Retail** · green `#008A17`
Everyone else. The people the launch was marketed to. The ones most often underwater 24 hours later.

The Developer and the Sniper together are the **Insiders**. The question behind every report is how much of the profit the Insiders took.

## The Ledger

Every morning, after the previous day's launches have been measured for a full 24 hours, the Ledger is published: a daily report with one headline, written only from that day's numbers.

What the Ledger always says:

- **Who got the profit**: the share of cashed-out money taken by each role.
- **Retail underwater**: how many ordinary wallets are in the red after 24h.
- **Survived 24h**: how many launches still have liquidity and are still traded a day later.
- **What this means**: a few plain sentences, each built from numbers in that report.

What the Ledger refuses to do:

- **Paper gains are not paid.** Only realized profit counts. A wallet "up" on tokens it cannot sell has not been paid.
- **One giant does not speak for everyone.** When one or two launches make most of the profit, the headline says so and gives the typical launch alongside it.

On the first report this mattered: two launches made 70% of all profit, and in the typical launch Insiders took 5%, not 70%.

## The Seal

A ledger that can be quietly edited is not a ledger.

Every published report is final. Its fingerprint (a SHA-256 hash) is written to **Solana mainnet** with the Memo program, signed by the project's own wallet. Anyone can take the report, hash it, and compare the result with the memo on Solscan. If they match, the report has not changed since the day it was sealed.

We publish, we seal, and we never rewrite.

## The League

Launchpads are not equal. Some leave room for ordinary buyers; some are built for the first minute.

The **Launchpad Fairness Score** ranks them from 0 to 100, higher meaning fairer to retail. It is based on:

- how much of the profit Insiders took;
- how many retail wallets ended underwater;
- how many launches survived the day.

A launchpad with too few launches is marked and sent to the bottom of the table. A small sample does not get to look like a winner.

## The Mirror

The Ledger describes the floor. **"Where do I stand?"** turns it toward you.

Paste a wallet, or connect one (read-only: nothing is signed, nothing is paid). If that wallet traded a launch we sampled, you see:

- the role you actually played;
- what you made or lost;
- how early or late you bought compared with other retail wallets.

Most people discover they were Retail. Some discover they were the Sniper.

## The Creed

1. **Follow the money, not the hype.** Price is a story; cashed-out profit is a fact.
2. **Every number comes from the data.** Nothing is typed by hand, estimated for effect or rounded for drama.
3. **Say what is uncertain.** Small samples are flagged. Limitations are published on the Methodology page.
4. **Show the typical case, not just the loud one.**
5. **Publish once, seal it, never edit it.**
6. **Credit the source.** On-chain data comes from the CoinGecko API and GeckoTerminal, and every page says so.

## Voice

Splitbit writes like a newspaper's data desk: calm, exact and a little dry. The numbers carry the drama, so the words don't have to.

**Do:**

- Lead with the number. "Insiders cashed out 70% of the profit."
- Use plain words and short sentences.
- Name the launch, the launchpad, the date.
- Admit the limits of the sample.

**Don't:**

- Hype words. The full banned list lives in `packages/core/src/voice.ts`.
- Exclamation marks, hashtags, rocket emoji, all-caps alerts.
- Moralise. We show who got paid; readers draw their own conclusions.
- Promise outcomes. This is accounting, not advice.

A test enforces these rules on every generated sentence.

## Look

The Ledger is printed on paper, not glowing on a trading terminal.

| Element | Value |
|---|---|
| Paper (background) | `#F5F1E8` |
| Card | `#FBF9F4` |
| Ink (text) | `#141414` |
| Muted text | `#5F5F5F` |
| Rule lines | `#D9D3C5` |
| Developer | `#6A4CE2` |
| Sniper | `#EC4647` |
| Smart money | `#257DE0` |
| Retail | `#008A17` |
| Headlines | Source Serif 4, bold |
| Body and numbers | Inter |

- **Dark mode** is the same newspaper read at night, using ink `#EFEFEF` on `#191919`.
- **The share card** (1200 × 630) has a masthead, one serif headline, one bar split into the four role colours, and a footer with the source and the link.
- **Rules:**
  - one headline per card;
  - colour is used only to identify a role, never for decoration;
  - thin black rules separate sections.

## Taglines

- **Splitbit.** Follow the money out of every Solana launch.
- Who got paid? Splitbit knows.
- Every launch pays someone. We show who.
- The daily ledger of Solana launches.
- Profit, by role. Every day. Sealed on-chain.
- Not who pumped it. Who got paid.

## Boilerplate

**One line**

Splitbit is a daily, on-chain ledger of Solana token launches that shows who cashed out the profit: developers, snipers, smart money or retail.

**Short (about 50 words)**

Splitbit tracks about 150 new Solana launches a day and measures every observed wallet 24 hours later. Each morning it publishes a report on which roles cashed out the profit, ranks launchpads by fairness to retail, and seals the report on Solana mainnet. Built on the CoinGecko API.

**Long (about 100 words)**

Thousands of tokens launch on Solana every day, and each promises that early buyers win. Splitbit checks who actually does. It watches launches across pump.fun, PumpSwap, Meteora DBC, Bonk, Bags and Moonshot, captures the first trades, and measures realized profit and loss 24 hours later. Wallets are sorted into four roles: developers, snipers, smart money and retail. A daily report shows who took the profit, a Fairness Score ranks the launchpads, and "Where do I stand?" lets anyone check their own wallet. Every report is final and its hash is sealed on Solana mainnet. Data: CoinGecko API and GeckoTerminal.

## What we are not

- **Not a trading signal.** We report what happened; we don't tell anyone what to buy.
- **Not a call-out account.** Roles describe behaviour in one launch, not character.
- **Not a data reseller.** Reports are summaries; raw CoinGecko data is never exported or sold.
