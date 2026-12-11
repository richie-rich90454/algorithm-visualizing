/**
 * shut-the-box-dp.ts - Shut the Box.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tiles 1..N start open. Each turn rolls two dice and closes any subset of
 * open tiles whose values sum to the roll; if no subset fits, the turn ends.
 * The final score is the sum of the tiles left open. With E[mask] the expected
 * score from an open-tile set,
 *
 *   E[mask] = (1/36) * sum over rolls r of
 *             min over subsets S of mask with sum r of E[mask \ S],
 *             or sum(mask) when no subset fits.
 *
 * Masks are solved in increasing order because a move always removes tiles.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^N * 11)
 *   Space: O(2^N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The open tiles are BLUE (active) and closed tiles are gray (unvisited).
 *   - The chosen closing subset is GREEN (sorted).
 *   - A roll with no legal move is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - E[0] = 0 and every E[mask] lies between 0 and sum(mask).
 *   - Every transition removes at least one tile, so the table is acyclic.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];

interface Input {
    tiles?: number;
}

function makeTiles(
    n: number,
    mask: number,
    chosen = 0,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const tiles: VisualEntity[] = [];
    for (let i = 1; i <= n; i += 1) {
        const bit = 1 << (i - 1);
        const open = (mask & bit) !== 0;
        const state =
            states.get(i) ??
            (chosen & bit ? "sorted" : open ? "idle" : "unvisited");
        tiles.push({
            id: `tile-${i}`,
            type: "cell" as const,
            label: String(i),
            value: i,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i - 1, open, chosen: (chosen & bit) !== 0 },
        });
    }
    return tiles;
}

function openStates(n: number, mask: number, state: EntityState): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = 1; i <= n; i += 1) {
        if ((mask & (1 << (i - 1))) !== 0) states.set(i, state);
    }
    return states;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const n = Math.max(1, Math.min(9, Math.floor(task.tiles ?? 6)));
    // shortcut: two dice and at most nine tiles, upgrade for larger boards or one-die variants.
    const full = (1 << n) - 1;
    const sum = new Array<number>(1 << n).fill(0);
    for (let mask = 1; mask <= full; mask += 1) {
        const low = mask & -mask;
        sum[mask] = (sum[mask ^ low] ?? 0) + Math.log2(low) + 1;
    }
    const expected = new Array<number>(1 << n).fill(0);
    const bestMove = new Map<string, number>();

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeTiles(n, full),
        edges: [],
        description: `Shut the Box with tiles 1..${n}. The empty board has expected score 0.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, tiles: n },
    };
    step += 1;

    for (let mask = 1; mask <= full; mask += 1) {
        yield {
            stepNumber: step,
            entities: makeTiles(n, mask),
            edges: [],
            description: `Solve open set {${[...Array(n).keys()]
                .filter((i) => (mask & (1 << i)) !== 0)
                .map((i) => i + 1)
                .join(", ")}} with open total ${sum[mask]}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { mask, open: sum[mask] ?? 0 },
        };
        step += 1;

        let total = 0;
        for (let roll = 2; roll <= 12; roll += 1) {
            const ways = WAYS[roll] ?? 0;
            if (ways === 0) continue;
            yield {
                stepNumber: step,
                entities: makeTiles(n, mask, 0, openStates(n, mask, "comparing")),
                edges: [],
                description: `Roll ${roll} happens ${ways} of 36 ways; look for tiles summing to it.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { mask, roll, ways },
            };
            step += 1;

            let best = Number.POSITIVE_INFINITY;
            let bestSubset = 0;
            for (let sub = mask; sub > 0; sub = (sub - 1) & mask) {
                if ((sum[sub] ?? 0) !== roll) continue;
                const value = expected[mask ^ sub] ?? 0;
                if (value < best) {
                    best = value;
                    bestSubset = sub;
                }
            }
            if (bestSubset !== 0) {
                bestMove.set(`${mask},${roll}`, bestSubset);
                yield {
                    stepNumber: step,
                    entities: makeTiles(n, mask, bestSubset),
                    edges: [],
                    description: `Close {${[...Array(n).keys()]
                        .filter((i) => (bestSubset & (1 << i)) !== 0)
                        .map((i) => i + 1)
                        .join(", ")}} for expected ${best.toFixed(2)}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { mask, roll, subset: bestSubset, expected: best },
                };
                step += 1;
            } else {
                best = sum[mask] ?? 0;
                yield {
                    stepNumber: step,
                    entities: makeTiles(n, mask, 0, openStates(n, mask, "error")),
                    edges: [],
                    description: `No subset sums to ${roll}; the turn ends with score ${best}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { mask, roll, expected: best },
                };
                step += 1;
            }
            total += ways * best;
        }
        expected[mask] = total / 36;
        yield {
            stepNumber: step,
            entities: makeTiles(n, mask),
            edges: [],
            description: `E[${mask}] = ${expected[mask]?.toFixed(3)} averaged over all 36 rolls.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { mask, expected: expected[mask] ?? 0 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeTiles(n, 0),
        edges: [],
        description: `Expected final score from a fresh board is ${(expected[full] ?? 0).toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer: expected[full] ?? 0, moves: bestMove.size },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Shut the Box is a solitaire dice game. Closing tiles removes them from the board, so the state is just the set of open tiles. For each roll you keep the closing subset that leaves the best expected future, and average those choices over the 36 dice outcomes.",
        invariants: [
            "E[mask] is the expected final open total from exactly the tiles in mask.",
            "E[0] is zero because a closed board scores nothing.",
            "Every move clears a nonempty subset whose values equal the roll.",
        ],
        correctness:
            "After a roll, the best you can do is minimize the expected score over all legal subsets, or accept the open total if none exists. Averaging these per-roll optima over the dice distribution gives E[mask]. Since each move removes tiles, the recurrence depends only on smaller masks, so the bottom-up order is valid.",
        complexityRationale:
            "There are 2^N masks, and for each mask every submask is examined once per roll, which sums to about 3^N subset pairs times 11 rolls. The expectation table uses O(2^N) space.",
        uses: [
            "Expected-value analysis of a classic pub game",
            "Teaching subset enumeration and acyclic DP over bitmasks",
            "A small benchmark for memoized game solvers",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Chapter 15",
            "Grimmett and Stirzaker, Probability and Random Processes",
        ],
        workedExample:
            "With tiles 1..3 and a roll of 4, legal closings are {1,3} and {4} is impossible, so the solver compares E[{2}] after closing {1,3} against ending the turn. Averaging over rolls builds the full table.",
    },
    id: "shut-the-box-dp",
    name: "Shut the Box",
    category: "dynamic-programming",
    complexity: { time: "O(3^N·11)", space: "O(2^N)" },
    defaultInput: { tiles: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up E[0] <- 0 for the empty board",
        "for each open-tile mask in increasing order, total the open tiles",
        "for each dice roll r with probability count(r)/36, look for tile subsets summing to r",
        "if a subset exists, take the best E[mask without subset]",
        "if none exists, the turn ends and the score is the open total",
        "E[mask] <- average over rolls and record the best closing move",
        "answer <- E[full board]",
    ],
};

export default module;
