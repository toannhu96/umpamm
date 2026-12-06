# Umpamm: a resolver for the Predict pm-AMM

On the [Predict pm-AMM](https://github.com/sparkfun-labs/pm-amm), a market is resolved by one key: whoever created it, by hand, with no oracle, no delay and no way to object. Umpamm is an on-chain program that takes that key away from people.

Anyone can create a pm-AMM market *through* the resolver. The market's authority is then a program address that nobody holds a key for. The market can only be settled by a published set of reporters reaching quorum, after a dispute window, with a council as backstop. Three reporter bots read sports results from three independent feeds and post them on-chain.

Built for the Solana "Perps and Prediction Markets" hackathon (main track and the pm-AMM bounty). **Devnet only.**

- Live page: https://umpamm.vercel.app
- Resolver program: `E62ySUY4nMDN8mvaidbEPj4uoxiMMq4AA6hLfLaZn5qK`
- pm-AMM program: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`

## Status

| Part | State |
|---|---|
| Resolver program, 9 instructions | Built. 26 tests pass locally against the real pm-AMM and Metaplex programs. |
| Reporter bots for ESPN, TheSportsDB, NHL | Built. 24 unit tests pass on recorded responses; all three feeds checked live. |
| Devnet deploy and end-to-end run | Deployed. Both scenarios passed on 2026-12-05, 43 checks. See [Devnet results](#devnet-results). |
| Web page | Live at https://umpamm.vercel.app. An automated test drives the live page from faucet to claim; it passed twice on 2026-12-06. |
| Real games | Three NHL games on Dec 5 were reported by the bots from live feeds and settled on-chain by a bot. See [Real games](#real-games-dec-5). |
| Demo video | Built with Remotion and an ElevenLabs voice. See [Demo video](#demo-video). |

## How a market is settled

```
create_market ──► Open ──report × quorum──► Proposed ──window passes──► finalize ──► pm-AMM resolved
                   │                           │
                   │ quorum impossible,        │ dispute (anyone, bonded)
                   │ or grace period over      ▼
                   └──────────────────────► Disputed ──council_rule × threshold──► Ruled ──► finalize
                                               │
                                               └── council silent past its timeout ──► finalize (fallback)
```

1. **`create_reporter_set`**: anyone registers reporter keys with a quorum, council keys with a threshold, three time windows and a bond. A set can never be changed.
2. **`create_market`**: anyone creates a pm-AMM market by CPI. The resolver records the *rule* (what the market asks) and the reporter set. Neither can change afterwards.
3. **`report`**: after the market's end time, each reporter posts a SOL bond and YES or NO. When a quorum agrees, the outcome is proposed and the dispute window starts.
4. **`dispute`**: anyone can post the same bond inside the window to freeze the proposal and send it to the council.
5. **`council_rule`**: council members vote on a disputed market.
6. **`escalate`**: anyone can send a market to the council if reporters have not reached quorum by the end of the grace period.
7. **`finalize`**: anyone settles the market once the outcome can no longer change. The resolver signs pm-AMM's `resolve_market` by CPI.
8. **`claim_bond`**: each correct party pulls its bond plus an equal share of the bonds lost by wrong parties.
9. **`withdraw_fees`**: anyone can trigger the payout of the creator's half of pm-AMM swap fees. The destination is fixed to the person who created the market.

Trading, liquidity and claiming winnings all go straight to pm-AMM. The resolver is not in that path.

### Stakes

Every report and every challenge locks a stake (the program calls it a bond) in SOL. A wrong report loses its stake to whoever was right, so lying has a price. The demo and live reporter sets use **1 SOL per report or challenge**; the first sets, used for the Dec 5 games, used 0.01 SOL, which was too cheap to deter anyone. The reporter bots claim their stake back on their own once a market they reported correctly is settled.

The stake is fixed per reporter set. It should be worth more than anyone could win by lying, so whoever creates a market has to pick a set whose stake fits the market's size. The program does not check this (see Known limits).

### What happens in the awkward cases

| Case | Result |
|---|---|
| Reporters split so neither side can reach quorum | The market goes to the council straight away. |
| A quorum proposal is disputed and the council overturns it | The wrong reporters' bonds go to the disputer. |
| A quorum proposal is disputed and the council upholds it | The disputer's bond is split among the correct reporters. |
| A proposal is disputed and the council never rules | After the council timeout the proposal stands. The disputer gets the bond back, because nobody judged the dispute. |
| No quorum and the council never rules | After the council timeout the market settles YES only if more reporters said YES than NO; otherwise NO. |
| Nobody who posted a bond was correct | Those bonds stay locked in the resolution account. |

## Rules and feeds

A rule names one game and the team that must win for YES:

```
<league>:<YYYY-MM-DD>:<AWAY>@<HOME>:<PICK>        nhl:2026-12-04:SJ@NYI:SJ
```

The date is the game's start date in US Eastern time. YES only if PICK wins a game the feed marks as final. NO if the other team wins or the game is postponed or cancelled. A bot that cannot find the game in its feed does not report.

| Bot | Feed | Leagues |
|---|---|---|
| `espn` | ESPN public scoreboard | NHL, NBA |
| `thesportsdb` | TheSportsDB, free shared key | NHL, NBA (see limits) |
| `nhl` | The NHL's own web API | NHL |

**These are unofficial, undocumented feeds with no service guarantee. They are fine for devnet and not for real money.**

Only outcomes a trader cannot cheaply move belong here. Sports results qualify. Follower counts, wallet balances and similar numbers do not, and the bots do not support them.

## What you are trusting

The resolver removes the single creator key. It does not remove trust. This is what remains:

- **The reporter set.** A quorum of reporters that lies, with nobody disputing in time, settles the market wrongly. The creator of a market picks its set, and the program cannot tell whether three keys belong to three people. Always look at a market's set before trading. The program does enforce distinct keys, a majority quorum of at least 2, a council threshold of at least 2, and no overlap between reporters and council.
- **The council.** It has the last word on a disputed market.
- **The resolver's upgrade key.** On devnet the program is upgradeable by one key, which could replace the logic.
- **pm-AMM's upgrade key.** pm-AMM is unaudited and upgradeable by one key. The resolver cannot protect against changes there.
- **The feeds**, as above.

## Known limits

- **Market size is not capped.** Trading goes straight to pm-AMM, so the resolver cannot limit how much is at stake. Stakes are fixed per reporter set (1 SOL in the demo sets), so they can be small next to a large market.
- **A market must close before the game starts.** Otherwise traders buy the known result. The program cannot check a game's start time; whoever creates the market must set the end time correctly. (The devnet test deliberately uses a finished game.)
- **pm-AMM has only YES and NO.** There is no "void". A cancelled game resolves NO.
- **A game that is simply late** (not final by the end of the grace period) is not reported by the bots; it goes to the council.
- **TheSportsDB's free key lists only a few games per day.** A game missing there means that bot abstains. For NBA games the NHL bot never reports, so NBA quorum rests on at most two feeds; NHL games have three.
- **Minimum windows are 30 seconds** so demos finish quickly. Real markets need hours.
- **Market ids can be squatted.** Anyone can create a pm-AMM market with a given id first, which makes `create_market` fail for that id. Clients use random ids and retry.
- Known pm-AMM issues that affect users of any pm-AMM market: `deposit_liquidity` can run out of compute on pools far from 50% (pm-AMM issue #12), and a market not funded right after creation mis-prices at first accrual (pm-AMM PR #11). Seed liquidity at 50% straight after creating a market.

## Why pm-AMM

pm-AMM lets a market be created with one transaction and traded immediately with no order book and no market maker to recruit, and its pricing is designed for outcome tokens that expire at a known time. That makes it a good base for many small, short-lived sports markets. What it lacks is a way to settle them that does not depend on one person. Its authority check accepts a program address, so that gap can be filled from outside without changing pm-AMM: this resolver is the missing piece, and other builders can create markets through the same deployed program.

## Run it

Toolchain: Anchor 1.0.1, Solana (Agave) 3.0.14, surfpool 1.6.0, Rust 1.89, Node 20+, pnpm. `source scripts/env.sh` puts side-by-side installs of these first on `PATH`.

```bash
pnpm install
source scripts/env.sh
anchor test          # 26 program tests on surfpool (fetches pm-AMM and Metaplex from devnet)
pnpm test:unit       # 42 bot, rule and web tests
pnpm e2e:devnet      # two scenarios on devnet; needs a funded keys/deployer.json
pnpm e2e:web         # drives the live page (WEB_URL to point elsewhere); about 8 minutes
```

**Deploying needs a newer toolchain.** Devnet only accepts programs built as SBPF v3. Anchor 1.0.1 builds v0, so the deployed binary is built with `cargo-build-sbf` 4.2 or later and platform tools v1.56, and deployed with a Solana CLI 4.2 or later:

```bash
pnpm build:sbf                    # v3 build into target/deploy
anchor test --skip-build          # run the 26 tests against that exact binary
pnpm deploy:devnet                # refuses any cluster other than devnet
```

Run one reporter bot:

```bash
REPORTER_KEYPAIR=keys/reporter-espn.json FEED=espn REPORTER_SET=<set address> pnpm bot
```

All keys live in the gitignored `keys/` folder. The bots and the end-to-end script refuse to run against mainnet.

## The web page

A scoreboard for resolver markets, in `web/` (Vite and React). It reads everything from devnet: each market's price, where it is on the way to being settled, who its reporters and council are and what they have said. A connected wallet can get test dollars, buy YES or NO, settle a market whose result can no longer change, send a market with no quorum to the council, and claim winnings.

```bash
pnpm web:dev                      # http://localhost:5173
pnpm web:build                    # production build into web/dist
pnpm market:create nhl:2026-12-05:TB@OTT:OTT 2026-12-06T00:00:00Z 100
```

- Scores on the page come from ESPN's public scoreboard. They are shown for context and never decide a market.
- The public devnet RPC rate-limits. Set `VITE_RPC_URL` to another devnet endpoint if the board fails to load. That value ends up in the public bundle, so do not put a private key in it.
- `market:create` makes a market that closes at the time you give, which must be the game's start, and seeds it with liquidity at 50%. Markets only settle if the three reporter bots are running after the game.
- `pnpm e2e:web` tests the live page end to end (Playwright). The page finds a Wallet Standard test wallet the way it finds an installed wallet; the wallet's key stays in the test process, which checks each transaction (fee payer, known programs) before signing it. Steps, all through the page's own buttons: get test dollars from the faucet, buy YES for 10 mUSDC, wait for the market to close, two reporter bots read live feeds and report, wait out the challenge window, settle, claim. Token and SOL balances are checked on-chain after each step. The market uses a finished game so the run takes minutes.
- Passed against https://umpamm.vercel.app on 2026-12-06, three times. The last run used the 1 SOL reporter set: bought 19.011 YES for 10 mUSDC (the page quoted 19.01), claimed 19.011 mUSDC (`3FCo9pnYhdQ3fyxVMX1JG4umgMUi3KVZksAGMWrwcSGCbjACbAchC5RHN42kzT8M3FQGk1xckr3wfpZ5pjN5FSgW`), and both reporter bots then claimed their 1 SOL stakes back on their own, which the test also checks.
- ESPN's CDN refuses headless browsers, so in a headless run the page shows "No score from ESPN". Scores only decorate the page; real visitors see them. `--headed` runs show them. ESPN also fails now and then; the page now keeps the last score it had instead of going blank.
- Not checked: a real browser wallet extension, the "send to the council" button, Firefox and Safari, and automated accessibility or performance tools.

### Hosting the page

The page is a static site: `pnpm web:build` writes it to `web/dist`, and any static host can serve that folder. It is deployed on Vercel at https://umpamm.vercel.app, rebuilt on every push to `main`.

- `vercel.json` sets the build command, the output folder and security headers for Vercel. Checked on the live page: it loads the devnet markets, serves those headers and reports no blocked requests, and the end-to-end test above trades on it.
- The build adds a Content Security Policy to the page itself, so it applies on any host. It allows connections only to the devnet RPC, ESPN's scoreboard and the mUSDC faucet. If you build with `VITE_RPC_URL`, that endpoint is allowed instead of the public one.
- `pnpm web:preview` serves the built page at http://localhost:4173. Checked there on 2026-12-05: markets, scores, fonts and quotes load with nothing blocked by the policy.
- A visitor needs a Solana wallet extension set to devnet and a little devnet SOL for fees.

## Real games (Dec 5)

Four markets were created before puck drop on real NHL games with reporter set `6T9eSD2xzB6K8gbfqivPNKoJhEMUKMXDY4xPeXbsLCKL` (10-minute challenge window). After the games the three bots ran on their own; nobody picked a result.

| Game (final) | Market | Reports | Settled | Settle transaction (sent by) |
|---|---|---|---|---|
| Ottawa 4, Tampa Bay 0 | OTT win? | ESPN YES, NHL YES | YES | `2R2NAthbya3Njpa1d9oQJXSbAkHVahZuM7dAXqWTZWrexQ84TDv5mouraeR9CKtRqKEug6VjGhfQzen2CB2CeoeT` (TheSportsDB bot) |
| Colorado 4, NY Rangers 3 (OT) | NYR win? | ESPN NO, NHL NO | NO | `4hLwGG1G5FcexXv29T3FZ4qBwTj2MVrP4FDioHNpg3kSsV48Rwn7oicy54rmWQDZuhQDvxwVrLzrcLLypmRzsCjV` (TheSportsDB bot) |
| Carolina 4, Toronto 3 (OT) | TOR win? | ESPN NO, NHL NO | NO | `3useJV7GVkPWYd8pfi9eytFXmYtxHoxHcAwtaEoEQ9k4GV4j6SGZuawopexGTrLfg6odBkQGz2nVT9s5ioJeYFnQ` (ESPN bot) |

- TheSportsDB's free feed did not list these games, so its bot did not report. Settling needs no feed, so it still sent two of the settle transactions.
- The bots were down for part of the night because the machine running them was stopped; they reported about 35 minutes after the games ended, when restarted at 03:08 UTC, and settled at 03:18 UTC.
- Read back on-chain afterwards: each market finalized with the result above and pm-AMM shows the same winning side.
- The fourth market, San Jose at Pittsburgh on Dec 6, was still open at the time of writing.

## Demo video

`video/` holds a Remotion project that renders the demo video (about 2 minutes 7 seconds, 1920×1080):

- **Script:** `video/script.md`. It was scored by a separate reviewer model on ten criteria (hook, clarity, proof, honesty and so on) and revised until it scored 9.1 out of 10.
- **Voice:** the builder's own cloned voice, generated with ElevenLabs (eleven_v4) in one continuous take. `pnpm video:voice` adds breathing room at sentence and scene breaks and aligns the script to Whisper word timings; captions and every animation are cued to those words.
- **Footage:** screenshots from the passing `pnpm e2e:web --headed` run against the live page with the 1 SOL reporter set. Every number on screen comes from a real run. The "finished game" push-in uses the frame from that run where ESPN's score had loaded.
- **Music:** an instrumental bed generated with ElevenLabs music, kept well under the voice.
- The voice and music files are not committed, because the voice is a personal voice clone.

```bash
pnpm video:studio    # preview and edit
pnpm video:render    # writes video/out/umpamm-demo.mp4
```

## Devnet results

### With 1 SOL stakes (2026-12-06)

`pnpm e2e:devnet` again, with a new reporter set (`73CBaqU7abFK3nhtnP5gGDhMYcVKkYF6QjvkcpKFQtGb`) staking 1 SOL per report or challenge. Exit code 0, 43 checks passed. In the dispute path the two wrong reporters lost 1 SOL each and the challenger collected 3 SOL (its own stake plus both lost stakes); in the happy path both correct reporters got their 1 SOL back. Between the two scenarios the test refills the two reporters from the challenger's winnings, because all these wallets are ours and devnet SOL is limited. Full log: [docs/devnet-run-2026-12-06-1sol.txt](docs/devnet-run-2026-12-06-1sol.txt).

### First run, 0.01 SOL stakes (2026-12-05)

Run on 2026-12-05 with `pnpm e2e:devnet` against the deployed program. Exit code 0, 43 checks passed, nothing skipped.

- Deploy transaction: `4hcT3LezYT7T6DCsQraTL7Koq7r2r7Euoqyw8XU3Dit8sqK7Q6tTjpYRtJGE2Gr1h44Sto5xGsA6H2GrDeGKpZLc`
- Market A (happy path): `HEt8EtpPHqDvMc4hyHjx7mHrZEQpPfGyoA9wBAhGV3B`, resolved YES
- Market B (dispute path): `t85U1UamypbMC2PG7BzNMUCzgA4nxdqudYHe6YfRk8h`, resolved NO
- Reporter set: `AY1CtejhafiowKP858k4VPmnecgkdfEdicYkpLzaSETH`

After the run, both markets were read back from devnet separately from the test: `resolved = true`, the expected winning side, `authority` equal to the resolver address for that market, and that address holding 0 SOL.

Things to know when reading the output:

- In scenario A the ESPN and TheSportsDB bots reached the 2-of-3 quorum, so the NHL bot did not need to report. It sent the `finalize` transaction instead.
- In scenario B the two wrong reports are sent by the test on purpose, using two reporter keys. The council votes are also sent by the test, after checking the NHL feed's answer.
- Creating a market cost 0.0291 SOL on devnet. The local test measured 0.0447 SOL; the difference is not investigated yet.
- The public devnet RPC answered "429 Too Many Requests" 40 times and the client retried. Those lines and three Node start-up warnings are removed below. The complete log is in [docs/devnet-run-2026-12-05.txt](docs/devnet-run-2026-12-05.txt).

```
== Setup (devnet, resolver E62ySUY4nMDN8mvaidbEPj4uoxiMMq4AA6hLfLaZn5qK)
  payer GvbnxEQ4KRqrkHVDus27iaCZ6fNYCybxUBVTGrLSGYFS has 4.307305225 SOL
  tx  fund 9 test wallets with SOL
      2544fLSkDpsYAWUj9hqErsMMoQzTxGQ4pbmRqbcYrpz7YBT9ZAETESNNm1Vq3AVg6XZecHVsVn2dzfPaog8fMzVE
  faucet: requesting mUSDC for 9avn2Nq1KSzSuM7nWPtxkbTwnNLmV9687SeYHE4nhSmq
  faucet: requesting mUSDC for 2gg11pYMK8rsRgKi2tAnBXq5hDWNV4jVFLmc94gmEhP3
  tx  create the creator's mUSDC account if missing
      3X8B91hNTegWnV4Fhd94af2Pvih2RCACw6DDCMfnot9aVJLy23zde868i3Wfe3erm34e8bDNRgkzqb5rYM6wShRD
  tx  create reporter set #1 (2 of 3 reporters, 2 of 3 council)
      26Dktysd63VDVu9hYpmteAVWYRC5jbnUtbedhJsRw9Gg3ncr9kS1Tgz7SrjfuVtDiJ9LDqVPTUQsYwsLJXgFKCwp
  reporter set AY1CtejhafiowKP858k4VPmnecgkdfEdicYkpLzaSETH

== Create markets, add liquidity, trade
  tx  [A] create_market by CPI, rule "nhl:2026-12-04:SJ@NYI:SJ"
      2sHUkbMJusE3Y4cTBJZ8dvcXXvX8kCQo2F1yrj7SmCSTPNsyRE8qsxseaH3omF9wP8woq65PRktkfVhBnYqDGFCv
    ok  [A] pm-AMM market.authority is the resolver PDA = 4EyUqwjAQ2YCFPaG1CCNQYa5MSrveFoBGwoTy9KbrVV1
    ok  [A] authority PDA holds no SOL after creation = 0
    ok  [A] fee account starts empty = 0
    ok  [A] stored rule = nhl:2026-12-04:SJ@NYI:SJ
    market HEt8EtpPHqDvMc4hyHjx7mHrZEQpPfGyoA9wBAhGV3B cost 0.029133375 SOL
  tx  [B] create_market by CPI, rule "nhl:2026-12-04:SJ@NYI:NYI"
      3FgHyNpZ76mj3LQR22MBCJF1UxgBYJfv5gGaygUTxJdHQXuRb9vznVg7BTMrWoCA28ysTian9yvb13MELmwLhFFz
    ok  [B] pm-AMM market.authority is the resolver PDA = FNeQ4C2MNsPXGZmoexJUxEH7hkrSsTRq7weBxMsor4Cf
    ok  [B] authority PDA holds no SOL after creation = 0
    ok  [B] fee account starts empty = 0
    ok  [B] stored rule = nhl:2026-12-04:SJ@NYI:NYI
    market t85U1UamypbMC2PG7BzNMUCzgA4nxdqudYHe6YfRk8h cost 0.029133375 SOL
  tx  [A] LP deposits 200 mUSDC
      17ccz32TSYsm65ZEsAXN1sYxGX3js8fbUE56f2RUURWwneUGrj8bbnk8V15DKk7MAQwiCo8mRTev92BegDiN9ZN
    ok  [A] LP mUSDC change = -200000000
  tx  [A] trader swaps 20 mUSDC for YES
      Qug5PsLtchQ5Czm9YcrL9pBr99Sckszo9zxnsxFTKPdWvHBJQBFKWKLkXhfdHFyojV21Bq7pfGmV3yvPBzLYGyE
    ok  [A] trader mUSDC change = -20000000
    ok  [A] trader received outcome tokens = true
    ok  [A] creator fee accrued = 200000
  tx  [B] LP deposits 100 mUSDC
      5E3j2WNk146MAz31ccEj767guVNS3iCF2SrwD1c5XB3euAkgmmwVp2kPo8L3WEMN1DxEFogL6XogaDnXSdEZdVg6
    ok  [B] LP mUSDC change = -100000000
  tx  [B] trader swaps 10 mUSDC for NO
      2WR93h1o7TaN1R6s3EmMCEsTSe91HWShNd4ZiS1qXjpTJ4Do8BXnyCX1hSLKFXBnfy99DzUpnLztkx7D6xz6HK4h
    ok  [B] trader mUSDC change = -10000000
    ok  [B] trader received outcome tokens = true
    ok  [B] creator fee accrued = 100000
    ok  [A] a report before the market ends is rejected with MarketNotEnded

== Waiting for the markets to end (330 s)
  314 s left
  284 s left
  253 s left
  223 s left
  193 s left
  163 s left
  132 s left
  102 s left
  72 s left
  42 s left
  12 s left

== B. Dispute path: reporters propose the wrong result
  tx  [B] reporter BW2J5TLv wrongly reports YES
      4jJVeqsguyewmWhmdnVQKHDUKBDqVtCLBNKLqV2titvrw7mzLPEvGRrtrbXZwcqK4YCYAeQ9zxSQiaQcdowHm5ZV
  tx  [B] reporter 7BwPfQMu wrongly reports YES
      54LmkatT1y4Xvo4NtQp6iWVViYTbtnR8Ny1TuAeFWYiujoW1TA2axwJZvi6QeqWuy4xZmH28nigmE1McMczJ9pb6
    ok  [B] state after two matching reports = proposed
    ok  [B] two bonds held = 20000000
    ok  [B] finalize inside the dispute window is rejected with TooEarly
  tx  [B] a third party disputes and posts a bond
      37WtQDy4ChoqpBYjGNpRphUydxus8JQv9dwA2BotUdpY3YvcFRXnf9YSR55xzGb9NmWYLTJ4vpHcmfDbsPtp9Dfs
    ok  [B] disputer SOL change = -10000000
    ok  [B] state after dispute = disputed
    feeds say (1 yes, 2 no): {"espn":2,"thesportsdb":2,"nhl":2}
    ok  [B] the NHL feed's answer for the rule (0 = no answer) = 2
  tx  [B] council member 81soLhTE rules NO
      2KMZfWXRpV1XaxR8YYKT6Cqkq3NUJ3M6zpcZGF69ST7cBRXHMK33AxTwC1tbkwWKQzpzoMthhEQNStb7b81Rc2Af
  tx  [B] council member 2Kr65Cf5 rules NO
      4nYbPq16GKntSmGsgfU4TtqX8dME96d48hea4GVatTZ7k5fUfVHECb4KEim9cYwjuNoHLPi85mm1DNJ2HH5UoMkY
    ok  [B] state after council threshold = ruled
  tx  [B] finalize: resolver PDA resolves the pm-AMM market by CPI
      T27FivQ2SpzF4fHYd3Bekrvk63QKcrQZUHTesJzvaD4BpBNbULRzb1WM4pCzvEdFR2Y86FV14vKGE9gTAdJKP6k
    ok  [B] pm-AMM market resolved = true
    ok  [B] pm-AMM winning side (2 = NO) = 2
  tx  [B] disputer claims own bond plus both wrong reporters' bonds
      4sAm2EeyQ3W9iDBzXWd9DQqSJ1yH8gZtVrmfuJFcNSZ9EP2FqECobn5F4YLHBqwQmhafSoJssLuuwmUddKeH8PFF
    ok  [B] disputer SOL change on claim = 30000000
    ok  [B] wrong reporter BW2J5TLv claiming a bond is rejected with NothingToClaim
    ok  [B] wrong reporter 7BwPfQMu claiming a bond is rejected with NothingToClaim
  tx  [B] trader claims winnings for NO tokens
      4wK18DVvUhmGWhjHttsbHUHpEfmevBrwAaSUvFrjKyq7vyKnuF6Wrbs4ygQ5BrUWw5VE6PGQGpMMvyZiCHSaw8ww
    ok  [B] trader mUSDC change on claim = 19019986

== A. Happy path: reporter bots read their feeds
    bot espn: nhl:2026-12-04:SJ@NYI:SJ is {"status":"final","winner":"away"}
    bot espn: report HEt8EtpPHqDvMc4hyHjx7mHrZEQpPfGyoA9wBAhGV3B 44nRMwbUikwd4fGCr6teto1xryQe9yHsynwpwP62jv7Z38rgjxys9Ytum2f9Yc9S5v8o8dQiugpkgWARCoQBrDb4
  tx  [A] espn bot report (outcome 1)
      44nRMwbUikwd4fGCr6teto1xryQe9yHsynwpwP62jv7Z38rgjxys9Ytum2f9Yc9S5v8o8dQiugpkgWARCoQBrDb4
    bot thesportsdb: nhl:2026-12-04:SJ@NYI:SJ is {"status":"final","winner":"away"}
    bot thesportsdb: report HEt8EtpPHqDvMc4hyHjx7mHrZEQpPfGyoA9wBAhGV3B 5yCVTw4BFJ93G4FdH16eTjgHtdmoz1vrecdB9gbpxugAyTeVMYkNsouHpG4TdyNsaiFwqe1EZEEuc96qVUPo2gXu
  tx  [A] thesportsdb bot report (outcome 1)
      5yCVTw4BFJ93G4FdH16eTjgHtdmoz1vrecdB9gbpxugAyTeVMYkNsouHpG4TdyNsaiFwqe1EZEEuc96qVUPo2gXu
    reports per reporter (espn, thesportsdb, nhl): [1,1,0]
    ok  [A] state after the bots ran = proposed
    ok  [A] proposed outcome (1 = YES) = 1
    ok  [A] reporters that posted a bond = 2
    ok  [A] bonds held = 20000000

== Waiting out the dispute window (60 s)
    ok  [A] a dispute after the window is rejected with DisputeWindowClosed
    bot nhl: finalize HEt8EtpPHqDvMc4hyHjx7mHrZEQpPfGyoA9wBAhGV3B 3oT9vvmcipCPcGD3KdTKksrKRnZfgNvjWFGMZbUP9MUJLLXEXLQT1ixJJ9DLkNPXK1ZRDy91HDM1N5sH6tF8MVoP
    ok  [A] a bot finalized the market = 1
  tx  [A] finalize: resolver PDA resolves the pm-AMM market by CPI
      3oT9vvmcipCPcGD3KdTKksrKRnZfgNvjWFGMZbUP9MUJLLXEXLQT1ixJJ9DLkNPXK1ZRDy91HDM1N5sH6tF8MVoP
    ok  [A] pm-AMM market resolved = true
    ok  [A] pm-AMM winning side (1 = YES) = 1
  tx  [A] trader claims winnings for YES tokens
      4D4hJhgcR5ULvFte66J3hxBbjL2Uvj1Ss8zt293xYzp8stcDquCWGYqRPcKi3KAuaUVGtt3Dm8wUkuJMEnkXS7ND
    ok  [A] trader mUSDC change on claim = 38046855
  tx  [A] espn reporter claims its bond
      srH5Wb7i6V4UktEeDgReSpZRevFW1dyphapxonMXbcbyXncp5wnrgzaRwS3EJywix6gjx8chLNfrCWhhbQxxt9W
    ok  [A] espn reporter SOL change on claim = 10000000
  tx  [A] thesportsdb reporter claims its bond
      hQ9CTMLwk52A9YWc1Je7e1bd6B6CbCgDMw5vxBadJYnKkZSXbmEBL2VbV4MZiLP76bd1gMvdKdbbYN1sjZyMA8L
    ok  [A] thesportsdb reporter SOL change on claim = 10000000

== Creator fees
  tx  [A] withdraw_fees to the market creator
      5U9fKU7VQnKJxwRiDfC3q3eNuAw3EUUgrTxPXkXKeMBycEcD4hDcrmAzVX2MqLxSvPYR1mGLiA3HkoxbgeGgkJx
    ok  [A] creator mUSDC change = 200000
  tx  [B] withdraw_fees to the market creator
      2u4vJsWeBUuhCyXUH7uoug9Tmm3pLoWJnDfmRj5Wxr6uq37YwAEZqgeAWSw9o86sXcCFS1RbEYmLh7VwD31dwCrt
    ok  [B] creator mUSDC change = 100000

PASS: both scenarios completed, 43 checks.
  A HEt8EtpPHqDvMc4hyHjx7mHrZEQpPfGyoA9wBAhGV3B
  B t85U1UamypbMC2PG7BzNMUCzgA4nxdqudYHe6YfRk8h
```

## Built during the hackathon

Everything in this repository: the resolver program, the TypeScript client, the three reporter bots and the tests. `idl/pm_amm.json` is copied from pm-AMM at commit `d5b407b`. pm-AMM itself and Metaplex are used as deployed.

## Left for later

- Permissionless reporters with stake, instead of a fixed set per market.
- A real oracle network or signed official data instead of public scoreboards.
- A security audit before any real money. One independent review was done during the hackathon; it is not an audit.
- Making the resolver immutable or moving its upgrade key to a multisig.
- Bonds that scale with the size of the market.
- More leagues (Utah is missing from the NHL team table), creating markets from the page, and hosting the page.

## Layout

```
programs/resolver/   the Anchor program
client/src/          addresses, instruction builders, account readers
bots/src/            rule format, feed parsers, reporter loop
tests/               program tests (surfpool)
bots/test/           bot unit tests and recorded feed responses
e2e/devnet.ts        the devnet end-to-end run
web/                 the scoreboard page
e2e/web/             the live-page end-to-end test (Playwright)
video/               the demo video (Remotion)
scripts/             build, deploy and market-creation scripts
idl/                 pm-AMM IDL (vendored) and the resolver IDL
```

MIT licence.
