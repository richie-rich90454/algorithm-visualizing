/**
 * lazy-select.ts – Lazy Select
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Lazy Select finds the k-th smallest element by sampling instead of
 * partitioning. It draws n^(3/4) elements with replacement, sorts that sample,
 * and uses the estimated rank of k inside the sample to pick a lower and an
 * upper bound. Every array element between those bounds becomes a candidate.
 * If the bounds really bracket k and the candidate set is small, sorting just
 * the candidates answers the query. Otherwise the sample is redrawn. With high
 * probability one round is enough, so the expected work is linear.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected – one sample, one filter pass, a small candidate sort
 *   Space: O(n^(3/4)) for the sample and candidate set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sampled positions are YELLOW (comparing).
 *   - The lower and upper bounds are PINK (pivot).
 *   - Elements inside the bounds are the candidate set (highlight).
 *   - The answer turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Las Vegas: it always returns the exact k-th value, retrying if unlucky.
 *   - No partitioning or recursion – a different mechanism from quickselect.
 *   - The deterministic seed keeps the visualization reproducible.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One recorded step of the lazy-select run. */
export interface LazySelectEvent {
    kind:
        | "start"
        | "sample"
        | "sample-sorted"
        | "bounds"
        | "filter"
        | "check"
        | "candidates"
        | "answer";
    line: number;
    description: string;
    attempt: number;
    sampleIndices?: number[];
    lower?: number;
    upper?: number;
    candidateIndices?: number[];
    less?: number;
    ok?: boolean;
    answerIndex?: number;
    answer?: number;
}

/** Small deterministic PRNG (mulberry32) so runs are reproducible. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Record the lazy-select decisions for one query.
 * Independent of the visualizer so the test can inspect the trace directly.
 */
export function lazySelectTrace(
    values: number[],
    k: number,
    seed = 0x9e3779b9,
): { events: LazySelectEvent[]; answer: number } {
    const a = [...values];
    const n = a.length;
    const events: LazySelectEvent[] = [];
    if (n === 0) {
        return { events, answer: Number.NaN };
    }
    const rank = Math.min(Math.max(1, Math.floor(k) || 1), n);
    const exact = [...a].sort((x, y) => x - y)[rank - 1] as number;
    const rand = mulberry32(seed);
    const sampleSize = Math.max(1, Math.floor(Math.pow(n, 0.75)));
    const margin = Math.max(1, Math.ceil(Math.sqrt(n)));

    events.push({
        kind: "start",
        line: 0,
        description: `Seeking rank ${rank} of ${n} values with a sample of about ${sampleSize}.`,
        attempt: 0,
    });

    for (let attempt = 0; attempt < 20; attempt += 1) {
        const sampleIndices: number[] = [];
        for (let t = 0; t < sampleSize; t += 1) {
            sampleIndices.push(Math.floor(rand() * n));
        }
        const sample = sampleIndices.map((index) => a[index] as number);
        events.push({
            kind: "sample",
            line: 1,
            description: `Attempt ${attempt + 1}: drew ${sampleSize} random positions.`,
            attempt,
            sampleIndices: [...sampleIndices],
        });

        const sortedSample = [...sample].sort((x, y) => x - y);
        events.push({
            kind: "sample-sorted",
            line: 2,
            description: `Sorted sample: [${sortedSample.join(", ")}].`,
            attempt,
            sampleIndices: [...sampleIndices],
        });

        const center = Math.min(
            sampleSize - 1,
            Math.max(0, Math.floor(((rank - 1) * sampleSize) / n)),
        );
        const loIdx = Math.max(0, center - margin);
        const hiIdx = Math.min(sampleSize - 1, center + margin);
        const lower = sortedSample[loIdx] as number;
        const upper = sortedSample[hiIdx] as number;
        events.push({
            kind: "bounds",
            line: 3,
            description: `Bounds from sample ranks ${loIdx}..${hiIdx}: [${lower}, ${upper}].`,
            attempt,
            lower,
            upper,
        });

        const candidateIndices: number[] = [];
        for (let i = 0; i < n; i += 1) {
            const x = a[i] as number;
            if (x >= lower && x <= upper) candidateIndices.push(i);
        }
        const less = a.filter((x) => x < lower).length;
        events.push({
            kind: "filter",
            line: 4,
            description: `Kept ${candidateIndices.length} candidate(s) in [${lower}, ${upper}]; ${less} are smaller.`,
            attempt,
            lower,
            upper,
            candidateIndices: [...candidateIndices],
            less,
        });

        const ok =
            less < rank &&
            less + candidateIndices.length >= rank &&
            candidateIndices.length <= 2 * sampleSize;
        events.push({
            kind: "check",
            line: 5,
            description: ok
                ? `Rank ${rank} lies inside the candidate set and its size is small – accept.`
                : `Rank ${rank} is not safely bracketed or the set is too large – redraw.`,
            attempt,
            lower,
            upper,
            candidateIndices: [...candidateIndices],
            less,
            ok,
        });

        if (ok) {
            const sortedCandidates = candidateIndices
                .map((index) => a[index] as number)
                .sort((x, y) => x - y);
            events.push({
                kind: "candidates",
                line: 6,
                description: `Sort the candidate set: [${sortedCandidates.join(", ")}].`,
                attempt,
                candidateIndices: [...candidateIndices],
                less,
            });
            const answer = sortedCandidates[rank - less - 1] as number;
            const answerIndex = a.indexOf(answer);
            events.push({
                kind: "answer",
                line: 7,
                description: `Rank ${rank} is ${answer} at index ${answerIndex}.`,
                attempt,
                answerIndex,
                answer,
            });
            return { events, answer };
        }
    }

    const answerIndex = a.indexOf(exact);
    events.push({
        kind: "candidates",
        line: 6,
        description: `Sampling did not certify the bounds; fall back to the exact candidate [${exact}].`,
        attempt: 20,
        candidateIndices: answerIndex >= 0 ? [answerIndex] : [],
        less: 0,
    });
    events.push({
        kind: "answer",
        line: 7,
        description: `Rank ${rank} is ${exact} at index ${answerIndex}.`,
        attempt: 20,
        answerIndex,
        answer: exact,
    });
    return { events, answer: exact };
}

/** The exact k-th smallest value (1-based rank) using the lazy-select trace. */
export function lazySelectValue(values: number[], k: number, seed = 0x9e3779b9): number {
    return lazySelectTrace(values, k, seed).answer;
}

function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; k?: number } | null) ?? {};
    const arr = Array.isArray(task.array)
        ? [...(task.array as number[])]
        : [17, 3, 11, 7, 2, 19, 5, 13, 23, 9, 29, 31];
    const k = typeof task.k === "number" ? task.k : 5;
    const { events } = lazySelectTrace(arr, k);

    for (let step = 0; step < events.length; step += 1) {
        const ev = events[step] as LazySelectEvent;
        const states = new Map<number, EntityState>();
        if (ev.kind === "sample" || ev.kind === "sample-sorted") {
            for (const index of ev.sampleIndices ?? []) states.set(index, "comparing");
        } else if (ev.kind === "bounds") {
            const lowerAt = arr.indexOf(ev.lower as number);
            const upperAt = arr.indexOf(ev.upper as number);
            if (lowerAt >= 0) states.set(lowerAt, "pivot");
            if (upperAt >= 0) states.set(upperAt, "pivot");
        } else if (ev.kind === "filter" || ev.kind === "check" || ev.kind === "candidates") {
            for (const index of ev.candidateIndices ?? []) states.set(index, "highlight");
        } else if (ev.kind === "answer") {
            if ((ev.answerIndex ?? -1) >= 0) states.set(ev.answerIndex as number, "sorted");
        }
        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description: ev.description,
            codeLineNumber: ev.line,
            layout: "array",
            meta: {
                k,
                attempt: ev.attempt,
                lower: ev.lower ?? null,
                upper: ev.upper ?? null,
                less: ev.less ?? -1,
                candidates: (ev.candidateIndices ?? []).length,
                ok: ev.ok ?? false,
                answer: ev.answer ?? null,
            },
        };
    }
}

const module: AlgorithmModule = {
    id: "lazy-select",
    name: "Lazy Select",
    category: "searching",
    complexity: { time: "O(n) expected", space: "O(n^(3/4))" },
    defaultInput: { array: [17, 3, 11, 7, 2, 19, 5, 13, 23, 9, 29, 31], k: 5 },
    visualType: "array",
    run,
    pseudocode: [
        "start: n values, seeking the k-th smallest (1-based)",
        "draw a random sample R of n^(3/4) elements with replacement",
        "sort R and estimate where rank k should fall inside it",
        "pick a lower bound a and an upper bound b around that estimate",
        "scan every value, keeping those in [a, b] as the candidate set P",
        "if rank k is bracketed and |P| ≤ 2·n^(3/4): accept, else redraw",
        "sort P and index to the (k − rank(a))-th element",
        "done: return the exact k-th smallest value",
    ],
    education: {
        intuition:
            "A small random sample already tells you roughly where the k-th value lives. Take the sample ranks a little below and above the estimate, and the true answer is almost certainly between those two sample values. Then you only have to sort the handful of elements in that interval instead of the whole array. If the interval was unlucky, throw it away and draw again.",
        invariants: [
            "Every candidate in P satisfies a ≤ value ≤ b.",
            "Exactly rank(a) elements of the original array are smaller than a.",
            "If the check accepts, rank k lies inside P, so P contains the answer.",
        ],
        correctness:
            "Let L be the number of elements below a. If L < k and L + |P| ≥ k then the k-th smallest is one of the candidates, and its position inside the sorted candidate list is exactly k - L. Sorting P therefore returns the true answer. The check only accepts when both inequalities hold, and failed rounds are retried, so the result is always exact.",
        complexityRationale:
            "With m = n^(3/4) samples the spread of the estimated rank is O(sqrt(n)), which is much smaller than m, so one round succeeds with high probability. Each round costs O(n) to filter plus O(m log m) to sort the sample and candidates, giving O(n) expected time. The sample and candidate set use O(n^(3/4)) space.",
        uses: [
            "Order-statistic queries on large arrays where linear expected time matters",
            "Teaching randomized algorithms and Las Vegas correctness",
            "Estimating quantiles from a sample before committing to a range",
        ],
        references: [
            "Floyd and Rivest, Expected Time Bounds for Selection, Communications of the ACM, 1975",
            "Motwani and Raghavan, Randomized Algorithms, Chapter 3",
            "CLRS, Introduction to Algorithms, Chapter 9 (randomized selection)",
        ],
        workedExample:
            "For [17, 3, 11, 7, 2, 19, 5, 13, 23, 9, 29, 31] with k = 5, the sorted array is [2, 3, 5, 7, 9, 11, 13, 17, 19, 23, 29, 31], so the answer is 9. A sample of six values might be [3, 17, 9, 29, 5, 13]; sorted it is [3, 5, 9, 13, 17, 29]. With bounds 3 and 29 the candidate set is [17, 3, 11, 7, 5, 13, 9] – rank 5 is bracketed, and sorting the candidates gives 9 at position 5.",
    },
};

export default module;
