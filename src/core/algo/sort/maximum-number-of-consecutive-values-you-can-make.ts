/**
 * maximum-number-of-consecutive-values-you-can-make.ts
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given coin values, count how many consecutive values starting at 0 can be
 * formed by choosing a subset of the coins. Keep `reach`, the largest value
 * such that every integer in [0, reach] is formable. After sorting, a coin c
 * can extend that entire range to [0, reach + c] exactly when c <= reach + 1:
 * the coin itself covers c, and adding it to each formable value covers
 * [c, reach + c], which overlaps the old range. A coin larger than reach + 1
 * leaves a hole at reach + 1 that no later, larger coin can fill, so the scan
 * stops.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - sorting dominates the linear scan
 *   Space: O(n) - the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Coins are drawn as bars in sorted order.
 *   - The coin under inspection is YELLOW (comparing).
 *   - Coins already folded into the range are GREEN (sorted).
 *   - Unprocessed coins stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The answer is always at least 1, because the empty subset makes 0.
 *   - The answer is at most one more than the total of all coins.
 *   - Duplicate coins are handled like any other coin.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [1, 3, 1, 4];

function readInput(input: unknown): number[] {
    if (!Array.isArray(input)) return [...DEFAULT_INPUT];
    return input
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.trunc(value))
        .filter((value) => value >= 0);
}

function makeBars(coins: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return coins.map((coin, index) => ({
        id: `coin-${index}`,
        type: "bar" as const,
        label: String(coin),
        value: coin,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const coins = readInput(input).sort((a, b) => a - b);
    let reach = 0;
    let step = 0;
    const settled = new Map<number, EntityState>();

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(settled),
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(coins, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { reach, answer: reach + 1, ...extra },
    });

    yield frame("Start with the coin values.", 0);
    step += 1;

    yield frame(`Sorted coins: [${coins.join(", ")}].`, 1);
    step += 1;

    yield frame("No coin used yet, so only 0 is formable: reach = 0.", 2);
    step += 1;

    for (let index = 0; index < coins.length; index += 1) {
        const coin = coins[index] ?? 0;
        const states = new Map<number, EntityState>(settled);
        states.set(index, "comparing");
        yield frame(
            `Coin ${coin} versus reach + 1 = ${reach + 1}: ${coin <= reach + 1 ? "it bridges the gap" : "it leaves a hole"}.`,
            3,
            states,
            { coin, index },
        );
        step += 1;

        if (coin > reach + 1) {
            yield frame(
                `Stop: ${reach + 1} can never be formed from this coin or any larger one.`,
                3,
                states,
                {
                    coin,
                    index,
                },
            );
            step += 1;
            break;
        }

        reach += coin;
        settled.set(index, "sorted");
        yield frame(
            `Add ${coin}: every value from 0 through ${reach} is now formable.`,
            4,
            new Map(settled),
            { coin, index },
        );
        step += 1;
    }

    const all = new Map<number, EntityState>(coins.map((_, index) => [index, "sorted"]));
    yield frame(`Done: ${reach + 1} consecutive values (0 through ${reach}) can be made.`, 5, all, {
        count: reach + 1,
    });
}

const module: AlgorithmModule = {
    id: "maximum-number-of-consecutive-values-you-can-make",
    name: "Maximum Number of Consecutive Values You Can Make",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "read the coin values",
        "sort the coins from smallest to largest",
        "reach ← 0, the largest fully formable value",
        "for each coin: if coin > reach + 1, stop",
        "otherwise extend reach by the coin",
        "done: the answer is reach + 1 consecutive values",
    ],
    education: {
        intuition:
            "A sorted coin can only help if it does not leave a gap. If every value up to reach is formable and the next coin is at most reach + 1, then the coin fills reach + 1 and, shifted by the coin, covers a second block that overlaps the first. If the coin is bigger, reach + 1 is impossible now and forever, because the remaining coins are even bigger.",
        invariants: [
            "Every integer in [0, reach] is formable from the coins processed so far.",
            "reach + 1 is not formable from the processed coins plus the current coin when the scan stops.",
            "The processed coins are a prefix of the sorted order.",
        ],
        correctness:
            "By induction, before each coin the range [0, reach] is fully formable. If coin <= reach + 1, then the old subsets cover [0, reach] and the subsets that include the coin cover [coin, coin + reach], and the two intervals overlap or touch, so [0, reach + coin] is covered. If coin > reach + 1, no subset of the remaining coins can sum to reach + 1: every remaining coin is at least as large as this one, and any subset using one is already too big while the processed ones cannot reach it. Hence the final reach + 1 is exactly the number of consecutive values.",
        complexityRationale:
            "Sorting costs O(n log n) and the scan visits each coin once, so time is O(n log n). The sorted copy uses O(n) space and the running total is O(1) extra.",
        uses: [
            "Checking which denominations a coin system can cover",
            "Capacity planning where resources combine to cover a range",
            "Teaching inductive greedy proofs",
        ],
        references: [
            "LeetCode 1798, Maximum Number of Consecutive Values You Can Make",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
        ],
        workedExample:
            "For [1, 3, 1, 4] the sorted order is [1, 1, 3, 4]. Start reach = 0. Coin 1 <= 1 gives reach 1; the next 1 <= 2 gives reach 2; 3 <= 3 gives reach 5; 4 <= 6 gives reach 9. So 10 consecutive values (0 through 9) are formable.",
    },
};

export default module;
