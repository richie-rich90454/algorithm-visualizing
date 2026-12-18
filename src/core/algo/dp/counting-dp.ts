/**
 * counting-dp.ts – Counting DP (number of ways)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counting DPs count the number of ways to reach a state rather than optimize
 * a value. The classic example: the number of ways to climb n stairs by
 * taking 1 or 2 steps at a time,
 *
 *   ways[i] = ways[i-1] + ways[i-2],
 *
 * which is Fibonacci. This visualization counts the ways and shows the DP
 * array filling.
 *
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - Its two contributors are PINK (highlight).
 *   - The answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The "+" recurrence (vs. the "max" of optimization DPs).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a row of cell entities for the ways array.
 *
 * @param ways The DP values.
 * @param states Optional index → state overrides.
 * @returns Cell entities in a single row.
 */
function makeCells(ways: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return ways.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/**
 * The Counting DP generator.
 *
 * @param input `{ steps }` – the number of stairs.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { steps?: number } | null) ?? {};
    const steps = Number.isFinite(task.steps)
        ? Math.max(0, Math.min(60, Math.floor(task.steps as number)))
        : 10;

    let step = 0;

    // ways[i] = number of ways to climb i stairs with 1- and 2-steps.
    const ways = new Array<number>(Math.max(1, steps + 1)).fill(0);
    ways[0] = 1; // one way to stand at the bottom

    // Frame 0: the initialized array.
    yield {
        stepNumber: step,
        entities: makeCells(ways),
        edges: [],
        description: `Counting ways to climb ${steps} stairs with steps of 1 or 2.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { steps },
    };
    step += 1;

    // Fill the DP.
    for (let i = 1; i <= steps; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(ways),
            edges: [],
            description: `Iterate stair ${i} up to ${steps}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { steps, i },
        };
        step += 1;
        const from1 = ways[i - 1] ?? 0;
        const from2 = i >= 2 ? (ways[i - 2] ?? 0) : 0;
        yield {
            stepNumber: step,
            entities: makeCells(
                ways,
                new Map<number, EntityState>([
                    [i - 1, "highlight"],
                    ...(i >= 2 ? [[i - 2, "highlight"] as [number, EntityState]] : []),
                ]),
            ),
            edges: [],
            description: `Extend climbs ending one or two below: ${from1} + ${from2}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { steps, i },
        };
        step += 1;
        ways[i] = from1 + from2;

        const states = new Map<number, EntityState>([
            [i, "comparing"],
            [i - 1, "highlight"],
        ]);
        if (i >= 2) {
            states.set(i - 2, "highlight");
        }
        yield {
            stepNumber: step,
            entities: makeCells(ways, states),
            edges: [],
            description:
                i >= 2
                    ? `ways[${i}] = ways[${i - 1}] + ways[${i - 2}] = ${from1} + ${from2} = ${ways[i]}.`
                    : `ways[${i}] = ways[${i - 1}] = ${from1}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { steps },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>([[Math.max(0, steps), "sorted"]]);
    yield {
        stepNumber: step,
        entities: makeCells(ways, finalStates),
        edges: [],
        description: `There are ${ways[steps] ?? 0} ways to climb ${steps} stairs.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { steps, answer: ways[steps] ?? 0 },
    };
}

/** The Counting DP module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Counting DP computes the number of ways to reach a state rather than an optimum. The classic example counts climbs of n stairs taking one or two steps at a time, which satisfies ways[i] = ways[i-1] + ways[i-2]. The recurrence adds counts instead of taking a maximum, producing a Fibonacci sequence.",
        invariants: [
            "ways[i] counts all distinct sequences of 1 and 2 steps ending at stair i.",
            "ways[0] and ways[1] are both one.",
            "Every climb to i arrives from i-1 or i-2, with no overlap.",
        ],
        correctness:
            "The last move of any climb to i is either a single step from i-1 or a double step from i-2, and these cases are disjoint and exhaustive. Summing their counts gives ways[i]. With the correct bases, induction yields the number of distinct climbs for every i.",
        complexityRationale:
            "Each entry is one addition, so filling up to steps n takes O(n) time. Storing the ways array uses O(n) space, reducible to O(1) with rolling variables.",
        uses: [
            "Counting paths with a small set of allowed moves",
            "Fibonacci-style recurrence evaluation",
            "Counting tilings and binary strings with constraints",
        ],
        references: [
            "Graham, Knuth and Patashnik, Concrete Mathematics, Chapter 6",
            "Cormen et al., Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "For 10 stairs the recurrence gives ways: 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89. So there are 89 distinct climbs using one or two steps.",
    },
    id: "counting-dp",
    name: "Counting DP",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    // Climbing 10 stairs with 1/2 steps → 89 ways.
    defaultInput: { steps: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up ways[0] <- 1 and ways[1] <- 1 for stair base cases",
        "ways[i] holds distinct climbs reaching step i; ways[i] <- ways[i-1] + ways[i-2] for 1-or-2 steps",
        "iterate steps from 2 up to the target stair count",
        "each step extends climbs ending one or two below",
        "accumulate counts from both predecessor positions; answer <- ways[steps] as total climbs using steps 1 and 2",
    ],
};

export default module;
