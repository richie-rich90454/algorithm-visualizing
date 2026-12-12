/**
 * ams-frequency-moment.ts – AMS (Tug-of-War) Frequency-Moment Sketch
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The AMS sketch estimates the second frequency moment F2 = Σ f_x² of a data
 * stream in one pass with tiny memory. Each of m independent copies keeps a
 * single counter Z_k. When an element x arrives, every copy adds a random sign
 * s_k(x) ∈ {−1, +1} that depends only on x and the copy. The signs are
 * pairwise independent, so E[Z_k²] = F2 and averaging the m squared counters
 * gives a low-variance estimate.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) per stream element
 *   Space: O(m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each copy is one grid cell holding its running counter Z_k.
 *   - The updated cells flash YELLOW (comparing) as an element arrives.
 *   - The final estimate is reported in the caption and metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Constant memory regardless of stream length or domain size.
 *   - Unbiased for F2; accuracy improves with more copies.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Deterministic sign hash for one copy and one element.
 *
 * @param copy The copy index.
 * @param value The stream element.
 * @returns −1 or +1.
 */
function signFor(copy: number, value: number): number {
    let h = Math.imul(value ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(copy + 1, 0xc2b2ae35);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    return (h & 1) === 0 ? 1 : -1;
}

/**
 * The AMS sketch generator.
 *
 * @param input `{ stream, copies }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { stream?: number[]; copies?: number } | null) ?? {};
    const stream = task.stream ?? [3, 1, 3, 2, 1, 3, 2, 2, 4, 1];
    const copies = Math.max(1, task.copies ?? 8);

    const counters = new Array<number>(copies).fill(0);
    let step = 0;

    const cells = (states: Map<number, EntityState> = new Map()): VisualEntity[] =>
        counters.map((z, k) => ({
            id: `counter-${k}`,
            type: "cell" as const,
            label: String(z),
            value: z,
            state: states.get(k) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: k, copy: k },
        }));

    const estimate = (): number =>
        counters.reduce((sum, z) => sum + z * z, 0) / copies;

    // Frame 0: empty counters.
    yield {
        stepNumber: step,
        entities: cells(),
        edges: [],
        description: `AMS sketch with ${copies} copies – all counters start at 0.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { copies, elements: 0, estimate: 0 },
    };
    step += 1;

    let seen = 0;

    // Feed the stream, one element at a time.
    for (const value of stream) {
        const states = new Map<number, EntityState>();
        for (let k = 0; k < copies; k += 1) {
            counters[k] = (counters[k] ?? 0) + signFor(k, value);
            states.set(k, "comparing");
        }
        seen += 1;
        yield {
            stepNumber: step,
            entities: cells(states),
            edges: [],
            description: `Element ${value} – each copy added its sign, counters are [${counters.join(", ")}].`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { copies, elements: seen, estimate: estimate() },
        };
        step += 1;
    }

    // Square each counter.
    const squares = counters.map((z) => z * z);
    yield {
        stepNumber: step,
        entities: counters.map((z, k) => ({
            id: `square-${k}`,
            type: "cell" as const,
            label: String(squares[k]),
            value: squares[k] ?? 0,
            state: "visited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: k, copy: k, counter: z },
        })),
        edges: [],
        description: `Squared counters Z_k² = [${squares.join(", ")}].`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { copies, elements: seen, estimate: estimate() },
    };
    step += 1;

    // Average the squares.
    yield {
        stepNumber: step,
        entities: cells(new Map(counters.map((_, k) => [k, "sorted" as EntityState]))),
        edges: [],
        description: `Averaging ${copies} squared counters gives the estimate ${estimate().toFixed(2)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { copies, elements: seen, estimate: estimate() },
    };
    step += 1;

    // Final report.
    const exact = new Map<number, number>();
    for (const value of stream) {
        exact.set(value, (exact.get(value) ?? 0) + 1);
    }
    const exactMoment = [...exact.values()].reduce((sum, f) => sum + f * f, 0);

    yield {
        stepNumber: step,
        entities: cells(new Map(counters.map((_, k) => [k, "sorted" as EntityState]))),
        edges: [],
        description: `Final estimate ${estimate().toFixed(2)} for the second moment (true value ${exactMoment}).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { copies, elements: seen, estimate: estimate(), exactMoment },
    };
}

/** The AMS sketch module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every element a random ±1 sign and keep one running sum per independent sign hash. A heavy element dominates its counter, so squaring the sum exposes how concentrated the stream is. Averaging several independent copies cancels most of the noise.",
        invariants: [
            "Each counter Z_k equals the sum of the signs of all elements seen so far.",
            "The sign of a given element in a given copy never changes during the stream.",
            "E[Z_k²] equals the true second moment F2.",
        ],
        correctness:
            "Write Z_k = Σ_x f_x s_k(x). Expanding the square gives Σ_x f_x² + Σ_{x≠y} f_x f_y s_k(x) s_k(y). Pairwise independence makes every cross term have expectation zero, so E[Z_k²] = F2. Averaging independent copies keeps the expectation and shrinks the variance, so the estimate concentrates around F2.",
        complexityRationale:
            "Each element updates all m counters once, giving O(m) time per element and O(m) total space regardless of stream length. The averaging step costs O(m).",
        uses: [
            "Network traffic anomaly detection",
            "Estimating join sizes in database query optimizers",
            "Detecting heavy hitters and skew in data streams",
        ],
        references: [
            "Alon, Matias, and Szegedy, The Space Complexity of Approximating the Frequency Moments (1996)",
            "Leskovec, Rajaraman, and Ullman, Mining of Massive Datasets, Chapter 4",
        ],
        workedExample:
            "Stream [7, 7, 7, 7] with any number of copies: every copy adds the same sign four times, so Z_k = ±4 and Z_k² = 16. The average is exactly 16, matching F2 = 4². For a stream of distinct elements the counters wander, and many copies are needed to bring the average close to the true value.",
    },
    id: "ams-frequency-moment",
    name: "AMS Frequency-Moment Sketch",
    category: "data-structures",
    complexity: { time: "O(m) per element", space: "O(m)" },
    defaultInput: { stream: [3, 1, 3, 2, 1, 3, 2, 2, 4, 1], copies: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize m counters Z_k ← 0, one per independent sign hash",
        "for each element x: add the sign s_k(x) ∈ {−1, +1} to every Z_k",
        "after the stream: square each counter, Z_k²",
        "estimate F2 as the average of the m squared counters",
        "done: report the estimate, whose expectation is the true second moment",
    ],
};

export default module;
