/**
 * psrs.ts – Parallel Sorting by Regular Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * PSRS is a distributed-memory sort for p processors. Each processor owns one
 * contiguous chunk of the input and sorts it locally. Every processor then
 * contributes p regularly spaced samples from its sorted chunk, giving p²
 * samples in total. After the samples are sorted, p-1 pivots are read out of
 * them and broadcast. Each processor cuts its chunk into p buckets using the
 * same pivots, and bucket b from every processor is sent to processor b.
 * Finally each processor merges the p sorted runs it received, and the
 * processors are concatenated in order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n/p) log(n/p)) local sort + O(n) communication + O(n log p) merge
 *   Space: O(n) for the exchanged buckets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each processor's chunk is a colored band of bars.
 *   - Sampled elements are YELLOW (comparing); pivots are PINK (pivot).
 *   - Redistributed buckets flash RED (swapped) before their local merge.
 *   - The final concatenation turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: regular (evenly spaced) sampling, not random sampling.
 *   - Exactly one all-to-all exchange round, unlike recursive sample sort.
 *   - Load balance depends on the pivots splitting the data evenly.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One regularly spaced sample drawn from a sorted chunk. */
export interface PsrsSample {
    value: number;
    chunk: number;
    local: number;
    global: number;
}

/** Every intermediate structure of one PSRS round. */
export interface PsrsPlan {
    processors: number;
    chunks: number[][];
    chunkStarts: number[];
    samples: PsrsSample[];
    sortedSamples: number[];
    pivots: number[];
    buckets: number[][];
    merged: number[][];
    sorted: number[];
}

/**
 * Compute one full PSRS round without emitting frames.
 * Used by the generator and by the tests as an independent reference.
 */
export function psrsPlan(values: number[], processors = 3): PsrsPlan {
    const p = Math.max(1, Math.min(Math.floor(processors), Math.max(1, values.length)));
    const n = values.length;
    if (n === 0) {
        return {
            processors: 1,
            chunks: [],
            chunkStarts: [],
            samples: [],
            sortedSamples: [],
            pivots: [],
            buckets: [[]],
            merged: [[]],
            sorted: [],
        };
    }

    const chunks: number[][] = [];
    const chunkStarts: number[] = [];
    for (let i = 0; i < p; i += 1) {
        const lo = Math.floor((i * n) / p);
        const hi = Math.floor(((i + 1) * n) / p);
        chunkStarts.push(lo);
        chunks.push(values.slice(lo, hi).sort((a, b) => a - b));
    }

    const samples: PsrsSample[] = [];
    for (let c = 0; c < chunks.length; c += 1) {
        const chunk = chunks[c] as number[];
        const m = chunk.length;
        for (let j = 1; j <= p; j += 1) {
            if (m === 0) continue;
            const local = Math.min(m - 1, Math.floor((j * m) / (p + 1)));
            samples.push({
                value: chunk[local] as number,
                chunk: c,
                local,
                global: (chunkStarts[c] as number) + local,
            });
        }
    }

    const sortedSamples = samples.map((s) => s.value).sort((a, b) => a - b);
    const pivots: number[] = [];
    for (let j = 0; j < p - 1; j += 1) {
        const idx = Math.min(sortedSamples.length - 1, (j + 1) * p - 1);
        if (idx >= 0) pivots.push(sortedSamples[idx] as number);
    }

    const buckets: number[][] = Array.from({ length: p }, () => []);
    for (const chunk of chunks) {
        for (const x of chunk) {
            let b = 0;
            while (b < pivots.length && x > (pivots[b] as number)) b += 1;
            (buckets[b] as number[]).push(x);
        }
    }
    const merged = buckets.map((bucket) => [...bucket].sort((a, b) => a - b));

    return {
        processors: p,
        chunks,
        chunkStarts,
        samples,
        sortedSamples,
        pivots,
        buckets,
        merged,
        sorted: merged.flat(),
    };
}

/** Sort values with one PSRS round. */
export function psrsSortValues(values: number[], processors = 3): number[] {
    return psrsPlan(values, processors).sorted;
}

function makeBars(
    arr: number[],
    states: Map<number, EntityState> = new Map(),
    bucketOf: Map<number, number> = new Map(),
): VisualEntity[] {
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
        metadata: { index, bucket: bucketOf.get(index) ?? -1 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; processors?: number } | null) ?? {};
    const source = Array.isArray(task.array)
        ? [...(task.array as number[])]
        : [7, 2, 9, 4, 1, 8, 3, 6, 5];
    const requested = typeof task.processors === "number" ? task.processors : 3;
    const plan = psrsPlan(source, requested);
    const p = plan.processors;
    const arr = [...source];

    let step = 0;
    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
        bucketOf: Map<number, number> = new Map(),
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states, bucketOf),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { processors: p, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), `PSRS with ${p} processors over ${arr.length} values.`, 0);

    if (arr.length === 0) {
        yield emit(new Map(), "Empty array – nothing to distribute.", 7);
        return;
    }

    const chunkState = new Map<number, EntityState>();
    for (let c = 0; c < plan.chunks.length; c += 1) {
        const start = plan.chunkStarts[c] as number;
        chunkState.set(start, c % 2 === 0 ? "comparing" : "highlight");
    }
    yield emit(chunkState, `Split into ${p} contiguous chunks, one per processor.`, 1);

    for (let c = 0; c < plan.chunks.length; c += 1) {
        const start = plan.chunkStarts[c] as number;
        const chunk = plan.chunks[c] as number[];
        arr.splice(start, chunk.length, ...chunk);
        const states = new Map<number, EntityState>();
        for (let i = start; i < start + chunk.length; i += 1) states.set(i, "highlight");
        yield emit(states, `Processor ${c} sorted its chunk: [${chunk.join(", ")}].`, 2, {
            chunk: c,
        });
    }

    const sampleStates = new Map<number, EntityState>();
    for (const s of plan.samples) sampleStates.set(s.global, "comparing");
    yield emit(
        sampleStates,
        `Collected ${plan.samples.length} regular samples (${p} per processor).`,
        3,
        {
            sampleCount: plan.samples.length,
        },
    );

    const pivotStates = new Map<number, EntityState>();
    for (const pivot of plan.pivots) {
        const at = arr.indexOf(pivot);
        if (at >= 0) pivotStates.set(at, "pivot");
    }
    yield emit(
        pivotStates,
        `Sorted samples give ${p - 1} pivot(s): [${plan.pivots.join(", ")}].`,
        4,
        {
            pivots: plan.pivots.join(","),
        },
    );

    const gathered = plan.buckets.flat();
    arr.splice(0, arr.length, ...gathered);
    const bucketOf = new Map<number, number>();
    let offset = 0;
    const bucketStates = new Map<number, EntityState>();
    for (let b = 0; b < plan.buckets.length; b += 1) {
        const bucket = plan.buckets[b] as number[];
        for (let i = 0; i < bucket.length; i += 1) {
            bucketOf.set(offset + i, b);
            bucketStates.set(offset + i, "swapped");
        }
        offset += bucket.length;
    }
    yield emit(
        bucketStates,
        `All-to-all exchange: processor b now owns bucket b.`,
        5,
        {},
        bucketOf,
    );

    offset = 0;
    for (let b = 0; b < plan.merged.length; b += 1) {
        const merged = plan.merged[b] as number[];
        arr.splice(offset, merged.length, ...merged);
        const states = new Map<number, EntityState>();
        for (let i = offset; i < offset + merged.length; i += 1) states.set(i, "highlight");
        yield emit(
            states,
            `Processor ${b} merged its ${p} runs into [${merged.join(", ")}].`,
            6,
            {
                bucket: b,
            },
            bucketOf,
        );
        offset += merged.length;
    }

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Globally sorted after one PSRS round.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "psrs",
    name: "Parallel Sorting by Regular Sampling",
    category: "sorting",
    complexity: { time: "O((n/p) log(n/p) + n log p)", space: "O(n)" },
    defaultInput: { array: [7, 2, 9, 4, 1, 8, 3, 6, 5], processors: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start: an unordered array and p processors",
        "split the array into p contiguous chunks of equal size",
        "each processor sorts its chunk locally",
        "each processor picks p regularly spaced samples from its chunk",
        "sort the p² samples and choose p−1 pivots from them",
        "each processor partitions its chunk into p buckets by the pivots",
        "redistribute bucket b to processor b and merge the received runs",
        "done: concatenating the processors gives the sorted array",
    ],
    education: {
        intuition:
            "Think of a team sorting one big pile by splitting the work evenly. Everyone sorts their own share, then each person reports a few evenly spaced values so the team can agree on cut points. Those cut points define buckets that are guaranteed not to overlap, so after the buckets are exchanged each person only has to merge a handful of already sorted runs.",
        invariants: [
            "Within every chunk, the values stay sorted after the local sort.",
            "Every value in bucket b is at most every value in bucket b+1, because both sides were cut with the same pivots.",
            "The multiset of values never changes – redistribution only moves elements between processors.",
        ],
        correctness:
            "Each processor partitions its sorted chunk with the shared pivots, so a value assigned to bucket b lies between pivot b-1 and pivot b regardless of which processor sends it. Merging the received runs makes every processor's bucket sorted, and concatenating buckets in order therefore yields a globally sorted sequence containing every input element exactly once.",
        complexityRationale:
            "The local sort of n/p elements costs O((n/p) log(n/p)) per processor. Sampling and pivot selection touch p² values, and the all-to-all exchange moves n values. The final merge of p runs per processor costs O(n log p) in the worst case (or O(n) with a tournament tree). Memory is O(n) for the exchanged buckets.",
        uses: [
            "Large-scale sorting on clusters and MPI systems",
            "Data-parallel pipelines that already partition the input",
            "Teaching the difference between regular and random sampling",
        ],
        references: [
            "Shi and Schaeffer, Parallel Sorting by Regular Sampling, Journal of Parallel and Distributed Computing, 1992",
            "Quinn, Parallel Computing: Theory and Practice, sample-sort chapter",
        ],
        workedExample:
            "With p = 3 and [7, 2, 9, 4, 1, 8, 3, 6, 5], the chunks [7, 2, 9], [4, 1, 8], [3, 6, 5] sort to [2, 7, 9], [1, 4, 8], [3, 5, 6]. Nine samples are collected, sorted, and two pivots are read out. Partitioning by those pivots groups small values in bucket 0, middle values in bucket 1, and large values in bucket 2; each processor merges its received runs into one sorted block.",
    },
};

export default module;
