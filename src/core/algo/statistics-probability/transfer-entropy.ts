/**
 * transfer-entropy.ts - Transfer Entropy from Two Binary Sequences
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Transfer entropy measures how much the past of a source sequence X reduces
 * uncertainty about the next value of a target sequence Y, beyond what the
 * target's own past already explains:
 *
 *     T(X -> Y) = sum p(x, y_t, y_{t+1})
 *                    log2( p(y_{t+1} | x, y_t) / p(y_{t+1} | y_t) ).
 *
 * It is a directed, model-free measure of information flow: unlike mutual
 * information it asks specifically whether X helps predict Y's future. Every
 * probability here is a plug-in estimate from counts over a finite sequence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n time steps plus a constant number of triples
 *   Space: O(1) for the count tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per time step shows that step's contribution to the entropy.
 *   - The step being counted or scored is highlighted.
 *   - meta carries the count tables, the conditionals, and the running total.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface TeInput {
    source?: number[];
    target?: number[];
}

/** Convert a sequence to bits and truncate both to the shorter length. */
function toBits(sequence: number[]): number[] {
    return sequence.map((value) => (Number(value) >= 0.5 ? 1 : 0));
}

/** Build one bar per time step, showing the accumulated contribution. */
function makeBars(terms: number[], active: number, done: boolean): VisualEntity[] {
    return terms.map((value, index) => ({
        id: `term-${index}`,
        type: "bar",
        label: value.toFixed(3),
        value,
        state: done ? "sorted" : index === active ? "comparing" : value !== 0 ? "visited" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The transfer entropy generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TeInput | null) ?? {};
    const source = toBits(
        Array.isArray(task.source)
            ? task.source
            : [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
    );
    const target = toBits(
        Array.isArray(task.target)
            ? task.target
            : [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0],
    );
    const n = Math.min(source.length, target.length);
    const steps = Math.max(0, n - 1);

    const count3: number[][][] = [
        [
            [0, 0],
            [0, 0],
        ],
        [
            [0, 0],
            [0, 0],
        ],
    ];
    const count2: number[][] = [
        [0, 0],
        [0, 0],
    ];
    const count1: number[] = [0, 0];
    const terms: number[] = Array.from({ length: steps }, () => 0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(terms, -1, false),
        edges: [],
        description: `Read ${n} paired values; transfer entropy from the source to the target is being estimated.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, steps, te: 0 },
    };
    step += 1;

    for (let t = 0; t < steps; t += 1) {
        const x = source[t] ?? 0;
        const y0 = target[t] ?? 0;
        const y1 = target[t + 1] ?? 0;
        const row = count3[x]?.[y0];
        if (row) {
            row[y1] = (row[y1] ?? 0) + 1;
        }
        yield {
            stepNumber: step,
            entities: makeBars(terms, t, false),
            edges: [],
            description: `t = ${t}: count the triple (x, y_t, y_{t+1}) = (${x}, ${y0}, ${y1}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: { n, steps, t, triple: [x, y0, y1], te: 0 },
        };
        step += 1;

        const pairRow = count2[y0];
        if (pairRow) {
            pairRow[y1] = (pairRow[y1] ?? 0) + 1;
        }
        count1[y0] = (count1[y0] ?? 0) + 1;
        yield {
            stepNumber: step,
            entities: makeBars(terms, t, false),
            edges: [],
            description: `Update the target pair (${y0}, ${y1}) and the target marginal for y_t = ${y0}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, steps, t, pair: [y0, y1], te: 0 },
        };
        step += 1;
    }

    const total = Math.max(1, steps);
    const pairXY = (x: number, y0: number): number => {
        const row = count3[x]?.[y0] ?? [0, 0];
        return ((row[0] ?? 0) + (row[1] ?? 0)) / total;
    };

    yield {
        stepNumber: step,
        entities: makeBars(terms, -1, false),
        edges: [],
        description: "Every count is in; estimate the conditional probabilities from them.",
        codeLineNumber: 3,
        layout: "array",
        meta: { n, steps, count1: count1.slice(), count2: count2.map((row) => row.slice()), te: 0 },
    };
    step += 1;

    let te = 0;
    for (let t = 0; t < steps; t += 1) {
        const x = source[t] ?? 0;
        const y0 = target[t] ?? 0;
        const y1 = target[t + 1] ?? 0;
        const occurrences = count3[x]?.[y0]?.[y1] ?? 0;
        const p3 = occurrences / total;
        const pxy = pairXY(x, y0);
        const p2 = (count2[y0]?.[y1] ?? 0) / total;
        const p1 = (count1[y0] ?? 0) / total;
        const term =
            occurrences > 0 && pxy > 0 && p2 > 0 && p1 > 0
                ? (p3 * Math.log2(p3 / pxy / (p2 / p1))) / occurrences
                : 0;
        te += term;
        terms[t] = term;
        yield {
            stepNumber: step,
            entities: makeBars(terms, t, false),
            edges: [],
            description: `t = ${t}: add ${term.toFixed(4)} bits; the running transfer entropy is ${te.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { n, steps, t, term, p3, p2, p1, pxy, te },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(terms, -1, true),
        edges: [],
        description: `Finished: transfer entropy from source to target is ${te.toFixed(4)} bits.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, steps, te, done: true },
    };
}

/** The transfer entropy module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Knowing where a river has been helps predict where it goes next, but the interesting question is whether an upstream tributary adds anything beyond the river's own history. Transfer entropy answers that: it compares the uncertainty of the next target value when both the source and the target's past are known against the uncertainty when only the target's past is known. The average log ratio of those two predictions is the information the source contributes.",
        invariants: [
            "Every term is weighted by a probability, so the total is a sum of nonnegative Kullback-Leibler contributions when probabilities are exact.",
            "If the source is independent of the target's future given its past, every log ratio is one and the transfer entropy is zero.",
            "The measure is directed: swapping source and target generally changes the value.",
        ],
        correctness:
            "For each triple the term is p(x, y_t, y_{t+1}) log of the ratio between the conditional distribution of y_{t+1} given both x and y_t and the distribution given y_t alone. Writing the ratio as a likelihood ratio and summing over the triples gives the mutual information between x and y_{t+1} conditioned on y_t, which is nonnegative by Jensen's inequality. The plug-in estimator replaces each probability by its empirical frequency, so it converges to the true value as the sequence grows.",
        complexityRationale:
            "The sequence is scanned once to fill three count tables of constant size for binary symbols, then scanned again to score each step, so the time is linear and the memory is constant.",
        uses: [
            "Detecting directed coupling between time series",
            "Effective connectivity analysis in neuroscience",
            "Causal feature screening in financial and sensor data",
        ],
        references: [
            "Schreiber, Measuring Information Transfer, Physical Review Letters, 2000",
            "Cover and Thomas, Elements of Information Theory, Chapter 2",
        ],
        workedExample:
            "If the target is a delayed copy of the source, then after conditioning on the target's previous value the source still resolves the next value, so every log ratio is positive and the transfer entropy is large. If the target is constant, the next value is certain either way, every ratio is one, and the transfer entropy is exactly zero.",
    },
    id: "transfer-entropy",
    name: "Transfer Entropy",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        source: [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
        target: [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the source and target sequences",
        "count every joint triple (x_t, y_t, y_{t+1})",
        "count every target pair (y_t, y_{t+1}) and single y_t",
        "estimate the conditional probabilities from the counts",
        "for each observed triple: add p * log2( p(y_{t+1} | x_t, y_t) / p(y_{t+1} | y_t) )",
        "done: report the transfer entropy in bits",
    ],
};

export default module;
