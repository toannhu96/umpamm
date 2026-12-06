# Umpamm demo video: plan and script (final, scored 9.1)

## Goal and audience

- **Who watches:** judges of the Solana "Perps and Prediction Markets" hackathon (main track and the pm-AMM bounty). Their question: "could this be a real product people use?" The bounty weights a working end-to-end demo and on-chain use.
- **What they must remember:** on pm-AMM the market's creator settles it with one key; Umpamm removes that key without changing pm-AMM, and it already settled real NHL games on devnet.
- **Length:** about 2:05. 1920×1080, 30 fps.
- **Voice:** Toan Nhu, the builder's own cloned voice (ElevenLabs, eleven_v3), first person, warm, relaxed. Target 125 words a minute.

## Rules for every line

- Only claims that are true and shown in the repo or on devnet. Devnet and test dollars said out loud. The trust model (named reporters, council, upgrade key) said out loud.
- Every number on screen comes from a real run: signatures, balances, test counts, scores.
- The demo market is on a game that already ended, and the voice says so. Real-game evidence is shown separately, with dates.

## Facts used (all verified)

- Dec 5 NHL finals: Ottawa 4, Tampa Bay 0. Colorado 4, NY Rangers 3 (OT). Carolina 4, Toronto 3 (OT).
- Markets on those games ("OTT win", "NYR win", "TOR win") were reported on-chain by the ESPN and NHL bots; TheSportsDB's free feed did not list them, so that bot abstained. Finalized by a bot after the 10-minute window, confirmed on-chain: OTT market YES, NYR market NO, TOR market NO. Finalize signatures: 2R2NAthb…, 4hLwGG1G…, 3useJV7G… (TheSportsDB and ESPN bots).
- Live page test (Playwright, umpamm.vercel.app, test wallet): faucet 1,000 mUSDC, bought YES for 10, received 19.01, settled, claimed (figures from the run shown on screen).
- Devnet run, dispute path: two wrong reports, a challenge, the council ruled NO, the challenger received 0.03 SOL (own bond plus both wrong bonds). Wrong reports and council votes were sent by the test script.
- 26 program tests against the real pm-AMM and Metaplex programs; 42 bot, rule and web unit tests; devnet run with 43 checks.
- Creating a market through the resolver costs about 0.03 SOL. Stakes (bonds) are 1 SOL per report or challenge in the demo and live sets, so a wrong report is expensive (on mainnet it would be real money); the Dec 5 markets used an earlier set with 0.01 SOL stakes.

## Pronunciation (voice text vs. caption text)

The voice is given spoken forms; captions show the written forms.

| Written (captions, screen) | Spoken (voice text) |
|---|---|
| pm-AMM | P M A M M (first time), "the AMM" after |
| Umpamm | Um-pam |
| devnet | dev-net |
| 10 mUSDC | ten test dollars |
| 19.01 | nineteen dollars |
| P M A M M (screen) | written "pm-AMM" in captions |

## Visual language

The live page's "Scoreboard" style, so video and product feel like one thing. Paper `#f4efe3`, ink navy `#1b2236`, board navy `#1d2540`, flag yellow `#e8c35a`, YES green `#2f7a4a`, NO red `#b4472f`. Barlow Condensed 700 uppercase for headlines and scores, IBM Plex Sans for body, IBM Plex Mono for signatures. Hard rules, stadium-board digit flips, no gradients or blobs.

Motion principles: every move explains something. Scores flip like a stadium board; stamps land with a short snap and a 2-frame shake; a key is struck through and falls away; the settlement line lights stage by stage while a progress bar runs; bond coins slide from wrong reporters to the challenger. UI springs with no bounce, stamps snappy. Screen footage sits in a browser frame with the real URL and is pushed in (scale 1 → 1.5) on what the voice names, with a cursor ring on each click. A "film strip" time-skip card covers the 6-minute wait honestly.

Captions: burned in, bottom third, two lines max, current word in flag yellow.

Audio: voice at full level; quiet instrumental bed (about −26 dB under the voice, a little higher on the cold open and end card); a soft tick on each digit flip and a low thud on stamps, both very quiet.

## Scenes and voice-over (written form; about 262 words)

| # | Time | Visual | Voice-over |
|---|---|---|---|
| 1 Cold open | 0:00–0:10 | Board navy. "DEC 5 · NHL". TB 0 @ OTT 4 flips in digit by digit. A market card "OTT WIN?" appears beside it; reporter checks ESPN ✓ NHL ✓ tick in; "SETTLED · YES" stamps down with a short signature in mono. | "Last night, Ottawa beat Tampa Bay four to nothing. Then a prediction market on Solana settled itself. No one picked the winner." |
| 2 Problem | 0:10–0:24 | Paper. A market card; a single gold key drops onto it and turns; the card flips YES/NO at the key's will. Red stamps: ONE KEY · NO DELAY · NO APPEAL. | "On pm-AMM today, whoever creates a market also settles it. One key, no delay, no appeal. If they pick the wrong winner, the money goes with it." |
| 3 Reveal | 0:24–0:39 | UMPAMM wordmark slams in. The key is struck through and falls away; in its place "PROGRAM ADDRESS · NO PRIVATE KEY". A box labelled pm-AMM stays still; "UNCHANGED" appears under it, and 2 s later, on its own, "ANYONE CAN CREATE A MARKET THROUGH IT · ~0.03 SOL". | "So I built Umpamm. Create your market through it, and that key is gone. The market answers to a program address that nobody holds a key for. The AMM itself doesn't change." |
| 4 How | 0:39–0:57 | The page's four-stop settlement line, animated: three feed cards (ESPN, TheSportsDB, NHL) feed three bots → REPORTERS POST (2 of 3, 1 SOL stake each) → CHALLENGE WINDOW (bar runs) → FINAL. Branch drops to COUNCIL 2 of 3; bond coins slide from the wrong side to the right side. | "After the game, three bots check three sports feeds. Each one stakes one SOL on its answer. Lie, and you lose it. When two agree, a challenge window opens. Anyone can dispute, a council rules, and whoever was wrong loses their stake." |
| 5 Demo | 0:57–1:28 | Browser frame, umpamm.vercel.app, real recording. Board of markets → open SJ @ NYI → push in on the officials panel (reporters, council, bond) for 3 s → connect wallet → faucet → type 10 → quote "19.02" pushed in → Buy → "BOUGHT 19.01 YES". Lower-third during the buy: "FINISHED GAME · DEMO ONLY · REAL MARKETS CLOSE AT PUCK DROP". Film-strip card "SAME MARKET · 6 MINUTES LATER". Settlement line: reporters YES, YES; challenge window runs out → Settle → verdict YES → Claim → "CLAIMED 19.01 mUSDC". Flash of the Solana Explorer page for the claim. | "Here's the live page, on devnet, with test dollars. Every market shows its reporters and its council. For this demo I use a game that already ended, so it settles in minutes. I connect a test wallet and buy the Sharks for ten dollars. Two bots report. The window runs out. Anyone can press settle. I do, and claim nineteen dollars." |
| 6 Real night | 1:28–1:40 | "DEC 5 · REAL GAMES" board, three rows: OTT 4–0 TB → YES; COL 4–3 NYR (OT) → NO; CAR 4–3 TOR (OT) → NO. Columns ESPN ✓ NHL ✓ TheSportsDB NO REPORT, and a separate FINALIZED BY column. Settle signatures type in. | "On three real games, a bot pressed it instead. Two feeds agreed on each one. The third didn't list the games, so its bot didn't report." |
| 7 Bad case | 1:40–1:51 | Receipt card headed "SCRIPTED TEST · DEVNET", typing out the dispute run: 2 WRONG REPORTS · 1 CHALLENGE · COUNCIL: NO · CHALLENGER +0.03 SOL; then the test counts: 26 program tests · 42 unit tests · 43 devnet checks · live-page test. | "I also tested the bad case on devnet: two wrong reports, one challenge. The council overturned them, and the challenger took their bonds." |
| 8 Close | 1:51–2:06 | Trust card: TRUSTED TODAY: named reporters · a council · an upgrade key. NEXT: staked open reporters · an audit. Then end card held 5 s: UMPAMM, tagline, umpamm.vercel.app, github.com/toannhu96/umpamm. | "Today you still trust named reporters, a council, and an upgrade key. Open reporters and an audit come next. Umpamm. The final score settles it, not the market's creator. Try it yourself." |

## Assets

- Live-page recording and 2× screenshots from the Playwright production run (second run with timing marks for clean cuts).
- Explorer screenshot of the claim transaction.
- Real signatures and scores from the bots' run on Dec 5 games and from the devnet run log.
- One continuous voice take for the whole script (consistent delivery), two takes to choose from; word timings by transcription, used for scene timing and captions.
- Instrumental bed: generated, low-key, sports-broadcast feel; dropped if it competes with the voice.
