/**
 * glosten-milgrom.ts - Glosten-Milgrom Market Making
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A competitive market maker quotes a bid and an ask without knowing the true
 * value of an asset. Some traders are informed and trade only when the price
 * is wrong; the rest trade at random. Seeing a buy is therefore evidence that
 * the asset is worth more, and seeing a sell is evidence that it is worth
 * less. The maker sets each quote equal to the expected value conditional on
 * that trade, then updates the belief with Bayes' rule. This is the
 * Glosten-Milgrom model of how spreads arise from adverse selection.
 *
 * With value V in {low, high}, prior p = P(V = high), informed fraction mu:
 *
 *   P(buy)  = mu p + (1 - mu) / 2        P(sell) = mu (1 - p) + (1 - mu) / 2
 *   ask     = E[V | buy]                 bid     = E[V | sell]
 *   buy:  p' = (mu + (1 - mu) / 2) p / P(buy)
 *   sell: p' = ((1 - mu) / 2) p / P(sell)
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T trades, constant work per trade
 *   Space: O(T) for the quote history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the current belief, bid, mid, ask, and trade probabilities.
 *   - Row 1 holds one cell per observed trade.
 *   - The trade being processed is YELLOW (comparing); past trades are GREEN.
 *   - meta carries the quotes and the posterior after every trade.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - bid <= mid <= ask for any interior belief.
 *   - A buy raises the belief and a sell lowers it.
 *   - With no informed traders the spread is zero and the belief never moves.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    low: number;
    high: number;
    priorHigh: number;
    informed: number;
    trades: Array<"buy" | "sell">;
}

interface Quote {
    belief: number;
    bid: number;
    ask: number;
    pBuy: number;
    pSell: number;
}

const DEFAULT_TASK: Task = {
    low: 80,
    high: 120,
    priorHigh: 0.5,
    informed: 0.4,
    trades: ["buy", "sell", "buy", "buy", "sell"],
};

function cloneDefaults(): Task {
    return { ...DEFAULT_TASK, trades: [...DEFAULT_TASK.trades] };
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const low = Number.isFinite(Number(task.low)) ? Number(task.low) : DEFAULT_TASK.low;
    const high = Number.isFinite(Number(task.high)) ? Number(task.high) : DEFAULT_TASK.high;
    const trades = Array.isArray(task.trades)
        ? task.trades.filter((trade): trade is "buy" | "sell" => trade === "buy" || trade === "sell").slice(0, 12)
        : [];
    return {
        low: Math.min(low, high),
        high: Math.max(low, high),
        priorHigh: Number.isFinite(Number(task.priorHigh)) ? Math.min(1, Math.max(0, Number(task.priorHigh))) : DEFAULT_TASK.priorHigh,
        informed: Number.isFinite(Number(task.informed)) ? Math.min(1, Math.max(0, Number(task.informed))) : DEFAULT_TASK.informed,
        trades: trades.length > 0 ? trades : [...DEFAULT_TASK.trades],
    };
}

const round4 = (value: number): number => Number(value.toFixed(4));

function quote(low: number, high: number, belief: number, informed: number): Quote {
    const pBuy = informed * belief + (1 - informed) / 2;
    const pSell = informed * (1 - belief) + (1 - informed) / 2;
    const ask =
        pBuy > 0
            ? (high * (informed + (1 - informed) / 2) * belief + low * ((1 - informed) / 2) * (1 - belief)) / pBuy
            : high;
    const bid =
        pSell > 0
            ? (high * ((1 - informed) / 2) * belief + low * (informed + (1 - informed) / 2) * (1 - belief)) /
              pSell
            : low;
    return { belief, bid, ask, pBuy, pSell };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { low, high, priorHigh, informed, trades } = normalize(input);
    let belief = priorHigh;
    let currentQuote = quote(low, high, belief, informed);
    const history: Array<{ belief: number; bid: number; ask: number }> = [];
    let current = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const values: Array<[string, number]> = [
            ["belief", currentQuote.belief],
            ["bid", currentQuote.bid],
            ["mid", belief * high + (1 - belief) * low],
            ["ask", currentQuote.ask],
            ["P(buy)", currentQuote.pBuy],
            ["P(sell)", currentQuote.pSell],
        ];
        values.forEach(([name, value], index) => {
            entities.push({
                id: `quote-${name}`,
                type: "cell",
                label: `${name}=${round4(value)}`,
                value: round4(value),
                state: name === "ask" || name === "bid" ? "pivot" : "active",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, name },
            });
        });
        trades.forEach((trade, index) => {
            entities.push({
                id: `trade-${index}`,
                type: "cell",
                label: trade,
                value: trade,
                state: index === current ? "comparing" : index < current ? "sorted" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                low,
                high,
                informed,
                belief: round4(belief),
                bid: round4(currentQuote.bid),
                ask: round4(currentQuote.ask),
                spread: round4(currentQuote.ask - currentQuote.bid),
                pBuy: round4(currentQuote.pBuy),
                pSell: round4(currentQuote.pSell),
                history: history.map((entry) => ({
                    belief: round4(entry.belief),
                    bid: round4(entry.bid),
                    ask: round4(entry.ask),
                })),
                ...extra,
            },
        };
    };

    yield frame(
        `Read prior P(high) = ${priorHigh}, informed fraction ${informed}, value range [${low}, ${high}], and ${trades.length} trade(s).`,
        0,
    );

    for (let index = 0; index < trades.length; index += 1) {
        current = index;
        currentQuote = quote(low, high, belief, informed);
        yield frame(
            `Trade ${index}: belief ${round4(belief)} gives P(buy) = ${round4(currentQuote.pBuy)} and P(sell) = ${round4(currentQuote.pSell)}.`,
            1,
        );
        yield frame(
            `Conditional expectations: ask = E[V | buy] = ${round4(currentQuote.ask)}, bid = E[V | sell] = ${round4(currentQuote.bid)}.`,
            2,
        );
        yield frame(
            `Quote bid ${round4(currentQuote.bid)} and ask ${round4(currentQuote.ask)}; spread ${round4(currentQuote.ask - currentQuote.bid)}.`,
            3,
        );

        const trade = trades[index] as "buy" | "sell";
        yield frame(`Observe a market ${trade}.`, 4);

        if (trade === "buy") {
            belief =
                currentQuote.pBuy > 0
                    ? ((informed + (1 - informed) / 2) * belief) / currentQuote.pBuy
                    : belief;
        } else {
            belief = currentQuote.pSell > 0 ? (((1 - informed) / 2) * belief) / currentQuote.pSell : belief;
        }
        currentQuote = quote(low, high, belief, informed);
        history.push({ belief, bid: currentQuote.bid, ask: currentQuote.ask });
        yield frame(
            `Bayes update after ${trade}: belief ${round4(belief)}, new bid ${round4(currentQuote.bid)}, new ask ${round4(currentQuote.ask)}.`,
            5,
        );
        yield frame(`Advance to the next trade; ${trades.length - index - 1} remain.`, 6);
    }

    current = -1;
    yield frame(
        `Done: final belief ${round4(belief)}, bid ${round4(currentQuote.bid)}, ask ${round4(currentQuote.ask)}.`,
        7,
        { finalBelief: round4(belief) },
    );
}

const module: AlgorithmModule = {
    id: "glosten-milgrom",
    name: "Glosten-Milgrom Market Making",
    category: "computational-finance",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: cloneDefaults(),
    visualType: "grid",
    run,
    pseudocode: [
        "read the prior P(V = high), informed fraction μ, values, and trade sequence",
        "for the next trade, compute P(buy) and P(sell) from the current belief",
        "ask ← E[V | buy] and bid ← E[V | sell]",
        "quote the ask to a market buy and the bid to a market sell",
        "observe the next trade",
        "update the belief by Bayes' rule with the trade likelihoods",
        "repeat for every trade in the sequence",
        "done: report the final belief, bid, and ask",
    ],
    education: {
        intuition:
            "A market maker who cannot tell informed from uninformed traders must protect against the informed ones. The ask is set at the value expected if the next buyer might know something, and the bid at the value expected if the next seller might. The gap between them is the compensation for adverse selection, and every trade moves the maker's belief.",
        invariants: [
            "The belief stays in [0, 1] because each update is a Bayes posterior.",
            "bid <= mid <= ask whenever the belief is interior.",
            "A buy never lowers the belief and a sell never raises it.",
            "The expected value of the maker's quote equals the current belief times high plus its complement times low.",
        ],
        correctness:
            "The quote rules are conditional expectations: ask = E[V | buy] and bid = E[V | sell] under the model's likelihoods. A risk-neutral competitive maker earns zero expected profit, so it must charge exactly those expectations. The posterior is the Bayes update with P(buy | high) = mu + (1 - mu)/2, P(buy | low) = (1 - mu)/2, and the symmetric sell likelihoods. Applying the update after each observation therefore produces the exact posterior, and the next quote is again the exact conditional expectation.",
        complexityRationale:
            "Each trade performs a constant number of arithmetic operations and appends one history entry. The history stores one record per trade, so time and space are both linear in the number of trades.",
        uses: [
            "Explaining bid-ask spreads as adverse-selection cost",
            "Estimating the probability of informed trading from order flow",
            "Designing market-making and execution strategies",
            "Teaching Bayesian learning in a sequential auction",
        ],
        references: [
            "L. R. Glosten and P. R. Milgrom, Bid, Ask and Transaction Prices in a Specialist Market with Heterogeneously Informed Traders, Journal of Financial Economics 14 (1985)",
            "M. O'Hara, Market Microstructure Theory, Blackwell (1995)",
            "A. S. Kyle, Continuous Auctions and Insider Trading, Econometrica 53 (1985)",
        ],
        workedExample:
            "With prior 0.5, informed fraction 0.4, and values 80 and 120, P(buy) = P(sell) = 0.5, so ask = (120 * 0.2 + 80 * 0.3) / 0.5 = 96 and bid = (120 * 0.15 + 80 * 0.35) / 0.5 = 92. The spread of 4 is pure adverse-selection cost. After a buy the belief becomes 0.4, so the next ask rises and the next bid rises too.",
    },
};

export default module;
