# Umpamm: a resolver for the Predict pm-AMM

On the [Predict pm-AMM](https://github.com/sparkfun-labs/pm-amm), a market is resolved by one key: whoever created it, by hand, with no oracle, no delay and no way to object. Umpamm is an on-chain program that takes that key away from people.

Anyone can create a pm-AMM market *through* the resolver. The market's authority is then a program address that nobody holds a key for. The market can only be settled by a published set of reporters reaching quorum, after a dispute window, with a council as backstop. Three reporter bots read sports results from three independent feeds and post them on-chain.

Built for the Solana "Perps and Prediction Markets" hackathon (main track and the pm-AMM bounty). **Devnet only.**

- Resolver program: `E62ySUY4nMDN8mvaidbEPj4uoxiMMq4AA6hLfLaZn5qK`
- pm-AMM program: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`

## Status

| Part | State |
|---|---|
| Resolver program, 9 instructions | Built. 26 tests pass locally against the real pm-AMM and Metaplex programs. |
| Reporter bots for ESPN, TheSportsDB, NHL | Built. 24 unit tests pass on recorded responses; all three feeds checked live. |
| Devnet deploy and end-to-end run | **Not run yet.** See [Devnet results](#devnet-results). |
| Web page | Not started. |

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

- **Market size is not capped.** Trading goes straight to pm-AMM, so the resolver cannot limit how much is at stake. Bonds are fixed per reporter set, so they can be small next to a large market.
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
pnpm test:unit       # 24 bot and rule tests
pnpm e2e:devnet      # two scenarios on devnet; needs a funded keys/deployer.json
```

Run one reporter bot:

```bash
REPORTER_KEYPAIR=keys/reporter-espn.json FEED=espn REPORTER_SET=<set address> pnpm bot
```

All keys live in the gitignored `keys/` folder. The bots and the end-to-end script refuse to run against mainnet.

## Devnet results

Not run yet. This section will hold the unedited output of `pnpm e2e:devnet`: every transaction signature and balance check for both scenarios, including anything that failed or was skipped.

## Built during the hackathon

Everything in this repository: the resolver program, the TypeScript client, the three reporter bots and the tests. `idl/pm_amm.json` is copied from pm-AMM at commit `d5b407b`. pm-AMM itself and Metaplex are used as deployed.

## Left for later

- Permissionless reporters with stake, instead of a fixed set per market.
- A real oracle network or signed official data instead of public scoreboards.
- A security audit before any real money. One independent review was done during the hackathon; it is not an audit.
- Making the resolver immutable or moving its upgrade key to a multisig.
- Bonds that scale with the size of the market.
- More leagues, and a web page for creating and trading markets.

## Layout

```
programs/resolver/   the Anchor program
client/src/          addresses, instruction builders, account readers
bots/src/            rule format, feed parsers, reporter loop
tests/               program tests (surfpool)
bots/test/           bot unit tests and recorded feed responses
e2e/devnet.ts        the devnet end-to-end run
idl/                 pm-AMM IDL (vendored) and the resolver IDL
```

MIT licence.
