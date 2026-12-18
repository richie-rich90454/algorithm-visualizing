/**
 * new-21-game.ts - New 21 Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start at 0 points and draw a uniform value from 1 to W, adding it each time.
 * Stop as soon as the score reaches K. Compute the probability that the final
 * score is at most N:
 *
 *   reach[i] = (reach[i-1] + ... + reach[i-W]) / W   for i < K
 *   answer  += reach[i]                              for K <= i <= N
 *
 * Why DP works: the probability of landing on i is the average of the
 * probabilities of the W scores that can jump to it, and a score at or above
 * K never continues. A sliding window makes each entry O(1).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N)
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The score being computed is YELLOW (comparing).
 *   - Scores inside the window are BLUE (active).
 *   - Scores that stop the game are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - reach[0] = 1 before any draw.
 *   - The window holds the probabilities of the last W scores.
 *   - The answer is a sum of stopping probabilities.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a row of bar entities for the score probabilities.
 *
 * @param values The reach probabilities.
 * @param states Optional index to state overrides.
 * @returns Bar entities carrying index metadata.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The New 21 Game generator.
 *
 * @param input `{ n, k, w }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; k?: number; w?: number } | null) ?? {};
    const clampInt = (value: unknown, fallback: number, hi: number): number => {
        const num = Number(value);
        return Number.isFinite(num) ? Math.max(0, Math.min(hi, Math.floor(num))) : fallback;
    };
    const n = clampInt(task.n, 21, 200);
    const k = clampInt(task.k, 17, 400);
    const w = clampInt(task.w, 10, 200);
    let step = 0;

    if (w <= 0 || n < 0) {
        yield {
            stepNumber: step,
            entities: makeBars([1]),
            edges: [],
            description: "Invalid draw range: the game cannot proceed.",
            codeLineNumber: 0,
            layout: "array",
            meta: { n, k, w },
        };
        return;
    }

    if (k === 0) {
        yield {
            stepNumber: step,
            entities: makeBars([1]),
            edges: [],
            description: "K = 0: the game is already over with score 0, which is at most N.",
            codeLineNumber: 0,
            layout: "array",
            meta: { n, k, w, answer: 1 },
        };
        return;
    }

    const reach: number[] = new Array<number>(n + 1).fill(0);
    reach[0] = 1;
    let windowSum = 0;
    let answer = 0;

    yield {
        stepNumber: step,
        entities: makeBars(reach),
        edges: [],
        description: `Draw 1..${w} until the score reaches ${k}; ask for a final score at most ${n}. reach[0] = 1.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, k, w },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(reach, new Map<number, EntityState>([[0, "active"]])),
        edges: [],
        description: "reach[i] is the probability of arriving at score i without having stopped.",
        codeLineNumber: 1,
        layout: "array",
        meta: { n, k, w },
    };
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        // Only scores below k can continue, so only they belong in the window.
        if (i - 1 < k) {
            windowSum += reach[i - 1] ?? 0;
        }
        if (i - w - 1 >= 0 && i - w - 1 < k) {
            windowSum -= reach[i - w - 1] ?? 0;
        }
        const states = new Map<number, EntityState>();
        for (let j = Math.max(0, i - w); j < Math.min(i, k); j += 1) {
            states.set(j, "active");
        }
        states.set(i, "comparing");
        yield {
            stepNumber: step,
            entities: makeBars(reach, states),
            edges: [],
            description: `Score ${i}: the window over the last ${w} scores sums to ${windowSum.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, k, w, i, window: windowSum },
        };
        step += 1;

        reach[i] = windowSum / w;
        yield {
            stepNumber: step,
            entities: makeBars(reach, new Map<number, EntityState>([[i, "comparing"]])),
            edges: [],
            description: `reach[${i}] = ${windowSum.toFixed(4)} / ${w} = ${(reach[i] ?? 0).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, k, w, i },
        };
        step += 1;

        if (i < k) {
            yield {
                stepNumber: step,
                entities: makeBars(reach, new Map<number, EntityState>([[i, "active"]])),
                edges: [],
                description: `Score ${i} is below ${k}: play continues and it joins the window.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { n, k, w, i },
            };
            step += 1;
        } else {
            answer += reach[i] ?? 0;
            yield {
                stepNumber: step,
                entities: makeBars(reach, new Map<number, EntityState>([[i, "sorted"]])),
                edges: [],
                description: `Score ${i} stops the game: the running answer is ${answer.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { n, k, w, i, answer },
            };
            step += 1;
        }
    }

    const stopped = new Map<number, EntityState>();
    for (let score = k; score <= n; score += 1) {
        stopped.set(score, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeBars(reach, stopped),
        edges: [],
        description: `Answer: the probability of finishing at or below ${n} is ${answer.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, k, w, answer },
    };
}

/** The New 21 Game module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Track the probability of reaching each score. From a score below K you draw uniformly from 1 to W, so the probability of landing on i is the average of the last W reach probabilities. Once a score reaches K the game stops, and its probability is added directly to the answer.",
        invariants: [
            "reach[i] is the probability of arriving at i without having stopped earlier.",
            "The sliding window holds the sum of reach over the last W scores.",
            "Every stopping score is between K and N, inclusive.",
        ],
        correctness:
            "The only way to reach i is from one of the W scores i-W..i-1, each with probability 1/W, so reach[i] equals their average. A score at or above K has no successors and must be counted as final. Summing the stopping probabilities partitions all completed games, so the answer is exact.",
        complexityRationale:
            "Each score is added to and removed from the window once, so all N steps cost O(N) time. Storing the reach array takes O(N) space, or O(W) with a circular buffer.",
        uses: [
            "Analyzing simple board and card games",
            "Modeling bounded random walks",
            "A compact example of probability DP with a sliding window",
        ],
        references: [
            "LeetCode problem 837, New 21 Game",
            "Ross, Introduction to Probability Models",
        ],
        workedExample:
            "With N = 21, K = 17, and W = 10, most games stop between 17 and 26, and roughly 0.733 of them finish at or below 21.",
    },
    id: "new-21-game",
    name: "New 21 Game",
    category: "dynamic-programming",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { n: 21, k: 17, w: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "set up reach[0] <- 1, the window sum <- 0, and the answer <- 0",
        "reach[i] is the probability of reaching score i without stopping",
        "for i <- 1 to N, slide the window over scores i-W through i-1",
        "reach[i] <- window sum / W",
        "if i < K, play continues and reach[i] joins the window",
        "otherwise the game stops at i: answer <- answer + reach[i]",
        "answer <- the total stopping probability (or 1 when K = 0)",
    ],
};

export default module;
