import { useWallet } from "@solana/wallet-adapter-react";
import { useCallback, useEffect, useMemo, useRef } from "react";

import { Board } from "./components/board/Board";
import { FixtureSheet } from "./components/fixture/FixtureSheet";
import { Masthead } from "./components/masthead/Masthead";
import { usePolled } from "./hooks/usePolled";
import { useNow } from "./hooks/useNow";
import { useScores } from "./hooks/useScores";
import { useSelection } from "./hooks/useSelection";
import { loadFixtures, type Fixture } from "./lib/markets";
import { loadWalletBalances } from "./lib/wallet-balances";

const MARKET_REFRESH_MS = 30_000;
const NO_FIXTURES: Fixture[] = [];

export function App() {
  const now = useNow();
  const { publicKey } = useWallet();
  const markets = usePolled(loadFixtures, MARKET_REFRESH_MS, "markets");
  const fixtures = markets.data ?? NO_FIXTURES;
  const scores = useScores(fixtures);
  const [selectedId, select] = useSelection();

  const owner = publicKey?.toBase58() ?? "";
  const fixtureKey = useMemo(() => fixtures.map((fixture) => fixture.id).join(","), [fixtures]);
  const balances = usePolled(
    () => (publicKey ? loadWalletBalances(publicKey, fixtures) : Promise.resolve(null)),
    MARKET_REFRESH_MS,
    `${owner}|${fixtureKey}`,
  );

  // With nothing chosen, show the market that closes soonest; failing that, the latest result.
  const nextToClose = fixtures.findLast((fixture) => fixture.resolution.state !== "finalized");
  const selected =
    fixtures.find((fixture) => fixture.id === selectedId) ?? nextToClose ?? fixtures[0] ?? null;
  const sheetRef = useRef<HTMLElement>(null);
  const onSelect = useCallback(
    (id: string) => {
      select(id);
      sheetRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    },
    [select],
  );
  const refreshMarkets = markets.refresh;
  const refreshBalances = balances.refresh;
  const refreshAll = useCallback(() => {
    refreshMarkets();
    refreshBalances();
  }, [refreshMarkets, refreshBalances]);

  useEffect(() => {
    document.title = selected
      ? `${selected.rule.away} @ ${selected.rule.home} · Umpamm`
      : "Umpamm · sports markets nobody can settle alone";
  }, [selected]);

  return (
    <>
      <Masthead balances={balances.data} onFunded={refreshBalances} />
      <main className="page">
        <Board
          fixtures={fixtures}
          scores={scores}
          now={now}
          selectedId={selected?.id ?? null}
          isLoading={markets.isLoading}
          error={markets.error}
          onSelect={onSelect}
          onRetry={markets.refresh}
        />
        <section className="page__sheet" ref={sheetRef} aria-label="Selected market">
          {selected && (
            <FixtureSheet
              key={selected.id}
              fixture={selected}
              score={scores[selected.id] ?? null}
              now={now}
              balances={balances.data}
              onChanged={refreshAll}
            />
          )}
        </section>
      </main>
      <footer className="colophon">
        <p>
          Devnet only, with test dollars. Scores shown are from ESPN's public scoreboard, an
          unofficial feed, and never decide a market. Reporters and the council are chosen by
          whoever created a market: check them before you trade.
        </p>
      </footer>
    </>
  );
}
