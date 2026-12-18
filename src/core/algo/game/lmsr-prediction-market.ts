/**
 * lmsr-prediction-market.ts - Logarithmic Market Scoring Rule
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An LMSR market maker prices m outcomes from a share vector q and a
 * liquidity parameter b. Its cost function is C(q) = b ln(sum of exp(q_i / b)),
 * and the instantaneous price of outcome i is the softmax p_i = exp(q_i / b)
 * divided by that sum. Buying shares of an outcome raises q_i, pushes its price
 * up, and charges the buyer the increase in C. Because C is a potential, the
 * total charge depends only on the final share vector, not on the order of the
 * trades, and the maker's worst-case loss is bounded by b ln m.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) per trade for m outcomes
 *   Space: O(m) for the share vector and the prices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per outcome shows its current price.
 *   - COMPARING marks the outcome being traded; SORTED marks the final market.
 *   - meta reports quantities, prices, cost, revenue, and the loss bound.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Numerically stable log of the sum of exponentials. */
function logSumExp(values: number[]): number {
    const max = Math.max(...values);
    if (!Number.isFinite(max)) return max;
    let sum = 0;
    for (const value of values) sum += Math.exp(value - max);
    return max + Math.log(sum);
}

function cost(quantities: number[], liquidity: number): number {
    return liquidity * logSumExp(quantities.map((quantity) => quantity / liquidity));
}

function prices(quantities: number[], liquidity: number): number[] {
    const current = cost(quantities, liquidity);
    return quantities.map((quantity) => Math.exp((quantity - current) / liquidity));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            outcomes?: string[];
            liquidity?: number;
            trades?: Array<{ outcome?: number; shares?: number }>;
        } | null) ?? {};
    const outcomes =
        Array.isArray(task.outcomes) && task.outcomes.length > 0
            ? task.outcomes.map((outcome) => String(outcome))
            : ["A", "B", "C"];
    const liquidity =
        typeof task.liquidity === "number" && Number.isFinite(task.liquidity) && task.liquidity > 0
            ? task.liquidity
            : 10;
    const trades = Array.isArray(task.trades)
        ? task.trades.map((trade) => ({
              outcome:
                  typeof trade?.outcome === "number"
                      ? Math.max(0, Math.min(outcomes.length - 1, Math.floor(trade.outcome)))
                      : 0,
              shares:
                  typeof trade?.shares === "number" && Number.isFinite(trade.shares)
                      ? trade.shares
                      : 0,
          }))
        : [
              { outcome: 0, shares: 6 },
              { outcome: 1, shares: 4 },
              { outcome: 0, shares: -2 },
              { outcome: 2, shares: 5 },
          ];

    const quantities = outcomes.map(() => 0);
    const initialCost = cost(quantities, liquidity);
    let revenue = 0;
    let tradeCost = 0;
    let activeOutcome = -1;
    let step = 0;
    let marketPrices = prices(quantities, liquidity);

    const bars = (): VisualEntity[] =>
        outcomes.map((outcome, index) => {
            let state: EntityState = "idle";
            if (index === activeOutcome) state = "comparing";
            if (activeOutcome === -2) state = "sorted";
            return {
                id: `bar-${index}`,
                type: "bar",
                label: `${outcome}: ${marketPrices[index]!.toFixed(3)}`,
                value: marketPrices[index]!,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    index,
                    outcome,
                    price: marketPrices[index]!,
                    shares: quantities[index]!,
                },
            };
        });

    const meta = (line: number) => ({
        outcomes,
        quantities: [...quantities],
        prices: [...marketPrices],
        liquidity,
        cost: cost(quantities, liquidity),
        initialCost,
        revenue,
        tradeCost,
        maxLoss: liquidity * Math.log(outcomes.length),
        worstCaseLoss: Math.max(...quantities) - revenue,
        line,
    });

    const emit = (description: string, codeLineNumber: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: bars(),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: meta(codeLineNumber),
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Open a market on ${outcomes.length} outcomes with liquidity b = ${liquidity} and all shares at zero.`,
        0,
    );
    yield emit(`Initial cost C(0) = b ln m = ${initialCost.toFixed(4)}.`, 1);
    yield emit(
        `Initial prices are uniform at ${marketPrices.map((price) => price.toFixed(3)).join(", ")}.`,
        2,
    );

    for (const trade of trades) {
        activeOutcome = trade.outcome;
        yield emit(
            `Trade: ${trade.shares >= 0 ? "buy" : "sell"} ${Math.abs(trade.shares)} share(s) of ${outcomes[trade.outcome]}.`,
            3,
        );

        const before = cost(quantities, liquidity);
        quantities[trade.outcome] = Math.max(0, quantities[trade.outcome]! + trade.shares);
        yield emit(
            `Quantity of ${outcomes[trade.outcome]} becomes ${quantities[trade.outcome]}.`,
            4,
        );

        const after = cost(quantities, liquidity);
        tradeCost = after - before;
        revenue += tradeCost;
        yield emit(
            `Charge the cost increase ${tradeCost.toFixed(4)}; total revenue ${revenue.toFixed(4)}.`,
            5,
        );

        marketPrices = prices(quantities, liquidity);
        yield emit(
            `Prices update to ${marketPrices.map((price) => price.toFixed(3)).join(", ")}.`,
            6,
        );
    }

    activeOutcome = -2;
    yield emit(
        `Done: prices ${marketPrices.map((price) => price.toFixed(3)).join(", ")}; worst-case maker loss ${(Math.max(...quantities) - revenue).toFixed(4)} within the ${(liquidity * Math.log(outcomes.length)).toFixed(4)} bound.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A prediction market needs someone willing to take the other side of every trade. LMSR does that with a cost function that grows smoothly as shares are sold. The slope of the cost in each outcome is its price, so buying an outcome raises its price and lowers the others. The total amount collected depends only on the final share counts, and the maker can never lose more than the liquidity times the log of the number of outcomes.",
        invariants: [
            "Prices are positive and sum to one after every trade.",
            "The cost depends only on the current share vector.",
            "The charge for a trade is the change in the cost function.",
            "The worst-case market-maker loss never exceeds b ln m.",
        ],
        correctness:
            "The cost is a smooth strictly convex potential, and its gradient is exactly the softmax price vector, whose entries are positive and sum to one. A trade changes q by a delta and is charged C(q + delta) - C(q), so telescoping over a sequence gives C(final) - C(initial) regardless of order. If outcome i wins, the maker pays out q_i, so the loss is max_i q_i - (C(q) - C(0)); since max_i q_i is at most b ln(sum exp(q_i/b)) and C(0) = b ln m, the loss is at most b ln m.",
        complexityRationale:
            "Computing the cost touches each of the m quantities once, and computing all prices does the same, so a trade costs O(m) time and the share and price vectors need O(m) space.",
        uses: [
            "Prediction markets and information aggregation",
            "Automated market making in event contracts",
            "Auction scoring rules that reward honest forecasts",
        ],
        references: [
            "Hanson, Combinatorial Information Market Design, Information Systems Frontiers 2003",
            "Hanson, Logarithmic Market Scoring Rules for Modular Combinatorial Information Aggregation, Journal of Prediction Markets 2007",
        ],
        workedExample:
            "With b = 10 and three outcomes starting at zero, each price is 1/3 and the cost is 10 ln 3 about 10.986. Buying 6 shares of A raises its price above 1/3 and costs about 2.42. Selling 2 shares of A later returns part of that cost, and the net charge still equals C(final) - C(initial).",
    },
    id: "lmsr-prediction-market",
    name: "LMSR Prediction Market",
    category: "game",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: {
        outcomes: ["A", "B", "C"],
        liquidity: 10,
        trades: [
            { outcome: 0, shares: 6 },
            { outcome: 1, shares: 4 },
            { outcome: 0, shares: -2 },
            { outcome: 2, shares: 5 },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "start with equal shares and a liquidity parameter b",
        "compute the cost C(q) = b log of the sum of exp(q_i / b)",
        "read the price of each outcome as the softmax of q over b",
        "for each trade on an outcome",
        "add the shares to that outcome's quantity",
        "charge the trader the increase in the cost function",
        "recompute the prices after the trade",
        "done: report the prices and the bounded market-maker loss",
    ],
};

export default module;
