/**
 * maximum-drawdown.ts - Maximum Drawdown
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Track the largest peak-to-trough decline of a price series. Sweep the prices
 * once while remembering the highest price seen so far. At each time the
 * drawdown is (peak - price) / peak, and the maximum over the sweep, together
 * with the peak and trough that produced it, is the maximum drawdown. It is
 * the worst loss an investor who bought at the top would have suffered before
 * the recovery.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one pass over the price series
 *   Space: O(n) for the underwater curve and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per price, labeled with the price.
 *   - The current price is YELLOW (comparing); the running peak is PINK (pivot).
 *   - The peak and trough of the worst drawdown are RED (error) at the end.
 *   - meta carries the running peak, the drawdown, and the underwater curve.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    prices: number[];
}

const DEFAULT_PRICES = [100, 105, 103, 108, 96, 101, 94, 99, 110, 104, 112];

function normalize(input: unknown): number[] {
    const task = (input as Partial<Task> | null) ?? {};
    if (!Array.isArray(task.prices) || task.prices.length === 0) {
        return [...DEFAULT_PRICES];
    }
    const prices = task.prices
        .map((price) => Number(price))
        .filter((price) => Number.isFinite(price) && price > 0)
        .slice(0, 64);
    return prices.length > 0 ? prices : [...DEFAULT_PRICES];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const prices = normalize(input);
    const n = prices.length;
    const underwater = new Array<number>(n).fill(0);
    let peak = prices[0] as number;
    let peakIndex = 0;
    let maxDrawdown = 0;
    let maxPeakIndex = 0;
    let maxTroughIndex = 0;
    let current = -1;
    let stepNumber = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = prices.map((price, at) => {
            let state: EntityState = "idle";
            if (at === current) state = "comparing";
            else if (at === peakIndex) state = "pivot";
            else if (at === maxTroughIndex && maxDrawdown > 0) state = "error";
            else if (at < current) state = "sorted";
            return {
                id: `price-${at}`,
                type: "bar" as const,
                label: String(price),
                value: price,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: price,
                metadata: { index: at, price, underwater: underwater[at] ?? 0 },
            };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                peak,
                peakIndex,
                current,
                maxDrawdown: Number(maxDrawdown.toFixed(6)),
                maxPeakIndex,
                maxTroughIndex,
                underwater: underwater.map((value) => Number(value.toFixed(6))),
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} price(s); the peak starts at ${peak} and the maximum drawdown at 0.`, 0);

    for (let t = 0; t < n; t += 1) {
        current = t;
        const price = prices[t] as number;
        yield frame(`Inspect price ${price} at time ${t}.`, 1, { time: t });

        if (price > peak) {
            peak = price;
            peakIndex = t;
            yield frame(`New peak ${peak} at time ${t}.`, 2, { time: t, peak, peakIndex });
        } else {
            yield frame(
                `Price ${price} is below the peak ${peak}; the peak stays at time ${peakIndex}.`,
                2,
                {
                    time: t,
                    peak,
                    peakIndex,
                },
            );
        }

        const drawdown = (peak - price) / peak;
        underwater[t] = drawdown;
        yield frame(`Drawdown = (${peak} - ${price}) / ${peak} = ${drawdown.toFixed(6)}.`, 3, {
            time: t,
            drawdown: Number(drawdown.toFixed(6)),
        });

        if (drawdown > maxDrawdown + 1e-12) {
            maxDrawdown = drawdown;
            maxPeakIndex = peakIndex;
            maxTroughIndex = t;
            yield frame(
                `New maximum drawdown ${maxDrawdown.toFixed(6)} from time ${maxPeakIndex} to ${maxTroughIndex}.`,
                4,
                {
                    time: t,
                    maxDrawdown: Number(maxDrawdown.toFixed(6)),
                },
            );
        } else {
            yield frame(
                `Drawdown ${drawdown.toFixed(6)} does not beat the maximum ${maxDrawdown.toFixed(6)}.`,
                4,
                {
                    time: t,
                    maxDrawdown: Number(maxDrawdown.toFixed(6)),
                },
            );
        }

        yield frame(`Advance to the next price (${t + 1} of ${n}).`, 4, { time: t });
    }

    current = -1;
    yield frame(
        `Done: maximum drawdown ${(maxDrawdown * 100).toFixed(2)}% from ${prices[maxPeakIndex]} at time ${maxPeakIndex} to ${prices[maxTroughIndex]} at time ${maxTroughIndex}.`,
        5,
        {
            recovery:
                maxDrawdown > 0
                    ? prices
                          .slice(maxTroughIndex)
                          .some((p) => p >= (prices[maxPeakIndex] as number))
                    : true,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Investors care less about a single bad day than about how far their portfolio fell from its high point before it recovered. That gap is the drawdown, and its largest value over the whole history is the maximum drawdown. One pass suffices: remember the best price so far, measure how far the current price sits below it, and keep the worst measurement.",
        invariants: [
            "The running peak is the maximum price over the prefix processed so far.",
            "The drawdown at time t is (peak - price[t]) / peak, a value in [0, 1].",
            "The recorded maximum is the largest drawdown seen in the prefix.",
            "The recorded peak index always precedes the recorded trough index.",
        ],
        correctness:
            "For any pair i < j the decline from i to j is (price[i] - price[j]) / price[i], which is largest for a fixed j when price[i] is the prefix maximum. The sweep therefore evaluates, at each j, the best possible peak, and taking the maximum over j covers every pair. Hence the result equals the brute-force maximum over all i < j, and the stored indices witness the pair that attains it.",
        complexityRationale:
            "Each price is visited once and does constant work, so the time is O(n). The underwater curve and the emitted frames each hold O(n) values, giving O(n) space.",
        uses: [
            "Reporting worst-case loss in fund fact sheets",
            "Calmar and MAR ratio risk-adjusted performance",
            "Sizing positions from a tolerable loss budget",
            "Detecting regime breaks in a price history",
        ],
        references: [
            "J. C. Hull, Options, Futures, and Other Derivatives, risk measures chapters",
            "M. Magdon-Ismail and A. Atiya, Maximum drawdown, Risk Magazine (2004)",
            "Chekhlov, Uryasev, Zabarankin, Drawdown measure in portfolio optimization, 2005",
        ],
        workedExample:
            "For prices 100, 105, 103, 108, 96 the peak reaches 108 at time 3 and the price falls to 96 at time 4, so the drawdown is (108 - 96) / 108 ≈ 0.1111. The earlier dip from 105 to 103 is only 0.019, so 11.11 percent is the maximum so far.",
    },
    id: "maximum-drawdown",
    name: "Maximum Drawdown",
    category: "computational-finance",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { prices: [...DEFAULT_PRICES] },
    visualType: "array",
    run,
    pseudocode: [
        "read the price series; set peak to the first price and maximum drawdown to zero",
        "for each price p at time t",
        "if p is above the peak, set peak <- p and peak index <- t",
        "drawdown <- (peak - p) / peak",
        "if drawdown exceeds the maximum, record it with its peak and trough; advance to the next price",
        "done: report the maximum drawdown and its interval",
    ],
};

export default module;
