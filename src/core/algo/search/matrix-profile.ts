/**
 * matrix-profile.ts – Matrix Profile by All-Pairs Subsequence Distance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The matrix profile summarizes a time series by, for every sliding window,
 * the z-normalized Euclidean distance to its nearest non-trivial neighbor.
 * This module computes it with the deterministic STAMP scan: for each window i
 * it walks every window j, skips neighbors that overlap i (their distance is
 * trivially small), computes the z-normalized distance, and keeps the minimum
 * in entry j. The smallest profile entry names the best motif pair, and the
 * largest would name the best discord.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k² · m) for k = n − m + 1 windows of length m
 *   Space: O(n) for the series, profile, and index arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The upper row is the series; the lower row is the growing profile.
 *   - The two windows being compared are YELLOW and PINK (comparing, active).
 *   - Profile entries that improve turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - z-normalization makes the distance scale and offset invariant.
 *   - Trivial matches (overlapping windows) are excluded on purpose.
 *   - Deterministic scan order: i then j, both increasing.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ProfileTask {
    series: number[];
    window: number;
}

function zNormalize(window: number[]): number[] {
    const mean = window.reduce((sum, value) => sum + value, 0) / window.length;
    const variance = window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / window.length;
    const deviation = Math.sqrt(variance);
    return deviation === 0
        ? window.map(() => 0)
        : window.map((value) => (value - mean) / deviation);
}

function zDistance(series: number[], window: number, i: number, j: number): number {
    const a = zNormalize(series.slice(i, i + window));
    const b = zNormalize(series.slice(j, j + window));
    return Math.sqrt(a.reduce((sum, value, index) => sum + (value - (b[index] ?? 0)) ** 2, 0));
}

function makeEntities(
    series: number[],
    profile: number[],
    seriesStates: Map<number, EntityState>,
    profileStates: Map<number, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = series.map((value, index) => ({
        id: `series-${index}`,
        type: "cell" as const,
        label: String(value),
        value,
        state: seriesStates.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, kind: "series" },
    }));
    profile.forEach((value, index) => {
        entities.push({
            id: `profile-${index}`,
            type: "cell" as const,
            label: Number.isFinite(value) ? value.toFixed(2) : "∞",
            value: Number.isFinite(value) ? value : -1,
            state: profileStates.get(index) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, kind: "profile" },
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<ProfileTask> | null) ?? {};
    const series: number[] =
        Array.isArray(task.series) && task.series.length > 0
            ? task.series.map(Number)
            : [2, 4, 3, 5, 4, 6, 5, 7, 6, 8, 7, 9];
    const requested = typeof task.window === "number" ? Math.floor(task.window) : 4;
    const window = Math.max(1, Math.min(requested, series.length));
    const n = series.length;
    const k = n >= window ? n - window + 1 : 0;
    const exclusion = Math.ceil(window / 2);

    const profile = new Array<number>(k).fill(Number.POSITIVE_INFINITY);
    const partner = new Array<number>(k).fill(-1);
    let comparisons = 0;
    let updates = 0;
    let step = 0;

    const frame = (
        seriesStates: Map<number, EntityState>,
        profileStates: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | number[] | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(series, profile, seriesStates, profileStates),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 2,
            cols: n,
            window,
            comparisons,
            updates,
            profile: profile.map((value) => (Number.isFinite(value) ? value : -1)),
            ...extra,
        },
    });

    yield frame(
        new Map(),
        new Map(),
        `Series of ${n} values, window ${window}, ${k} window(s); the profile starts empty.`,
        0,
    );

    for (let i = 0; i < k; i += 1) {
        const current = new Map<number, EntityState>();
        for (let offset = 0; offset < window; offset += 1) current.set(i + offset, "comparing");
        yield frame(current, new Map(), `Scanning window ${i} against every other window.`, 1);

        for (let j = 0; j < k; j += 1) {
            const pair = new Map<number, EntityState>();
            for (let offset = 0; offset < window; offset += 1) pair.set(i + offset, "comparing");
            for (let offset = 0; offset < window; offset += 1) pair.set(j + offset, "active");
            if (Math.abs(i - j) < exclusion) {
                yield frame(
                    pair,
                    new Map(),
                    `Windows ${i} and ${j} overlap trivially; skipped.`,
                    2,
                    {
                        i,
                        j,
                    },
                );
                continue;
            }

            comparisons += 1;
            const distance = zDistance(series, window, i, j);
            const probing = new Map<number, EntityState>([[j, "comparing"]]);
            yield frame(
                pair,
                probing,
                `Compare windows ${i} and ${j}: z-distance ${distance.toFixed(3)}.`,
                3,
                {
                    i,
                    j,
                    distance,
                },
            );

            if (distance < (profile[j] ?? Number.POSITIVE_INFINITY)) {
                profile[j] = distance;
                partner[j] = i;
                updates += 1;
                const better = new Map<number, EntityState>([[j, "sorted"]]);
                yield frame(
                    pair,
                    better,
                    `Profile[${j}] improves to ${distance.toFixed(3)} from window ${i}.`,
                    4,
                    {
                        i,
                        j,
                        distance,
                    },
                );
            }
            if (distance < (profile[i] ?? Number.POSITIVE_INFINITY)) {
                profile[i] = distance;
                partner[i] = j;
                updates += 1;
                const better = new Map<number, EntityState>([[i, "sorted"]]);
                yield frame(
                    pair,
                    better,
                    `Profile[${i}] improves to ${distance.toFixed(3)} from window ${j}.`,
                    5,
                    {
                        i,
                        j,
                        distance,
                    },
                );
            }
        }
    }

    let best = 0;
    for (let index = 1; index < k; index += 1) {
        if (
            (profile[index] ?? Number.POSITIVE_INFINITY) <
            (profile[best] ?? Number.POSITIVE_INFINITY)
        )
            best = index;
    }
    const bestDistance = profile[best] ?? Number.POSITIVE_INFINITY;
    const hasMotif = k > 0 && Number.isFinite(bestDistance);
    const pair: number[] = hasMotif ? [partner[best] ?? -1, best].sort((a, b) => a - b) : [];
    const summary = new Map<number, EntityState>(hasMotif ? [[best, "sorted"]] : []);
    yield frame(
        new Map(),
        summary,
        hasMotif
            ? `Smallest profile entry is ${bestDistance.toFixed(3)} between windows ${pair[0]} and ${pair[1]}.`
            : "No non-trivial window pair exists, so there is no motif pair.",
        6,
        { motif: pair, motifDistance: hasMotif ? bestDistance : -1 },
    );
    yield frame(
        new Map(),
        summary,
        `Done: ${k} profile entries after ${comparisons} comparisons and ${updates} updates.`,
        7,
        { motif: pair, motifDistance: hasMotif ? bestDistance : -1 },
    );
}

const module: AlgorithmModule = {
    id: "matrix-profile",
    name: "Matrix Profile",
    category: "searching",
    complexity: { time: "O(k²·m)", space: "O(n)" },
    defaultInput: {
        series: [2, 4, 3, 5, 4, 6, 5, 7, 6, 8, 7, 9],
        window: 4,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up series s, window m, profile P ← ∞ and index I ← 0",
        "for each window i from 0 to n-m",
        "for each window j from 0 to n-m, skip trivial neighbors of i",
        "z-normalize both windows and compute d ← √Σ (zi − zj)²",
        "if d < P[j], set P[j] ← d and I[j] ← i",
        "if d < P[i], set P[i] ← d and I[i] ← j",
        "track the smallest entry of P as the motif pair",
        "done: report the matrix profile and the best motif pair",
    ],
    education: {
        intuition:
            "For every window of a time series, ask which other window looks most similar. The answer, stored per window, is the matrix profile. Comparing all pairs is the simplest way to get it, and z-normalization makes the comparison ignore shifts and scaling, so a pattern is recognized wherever it appears.",
        invariants: [
            "Profile[j] is the minimum distance seen so far between window j and any non-overlapping window.",
            "Partner[j] records the window that achieved that minimum.",
            "Overlapping windows are never compared, so trivial self-matches cannot win.",
        ],
        correctness:
            "The scan visits every ordered pair of non-overlapping windows and takes the minimum in both directions, so each entry ends as the true nearest-neighbor distance for its window. The z-normalized Euclidean distance is a metric on normalized windows, which guarantees that equal shapes have distance zero and different shapes have positive distance. Taking the smallest entry afterward therefore identifies a genuine best motif pair.",
        complexityRationale:
            "There are k windows and k² ordered pairs, and each distance costs O(m) to normalize and subtract, giving O(k²·m) time. The series, profile, and partner arrays are each O(n) or O(k), so space is linear.",
        uses: [
            "Motif and anomaly (discord) discovery in sensor and ECG data",
            "Joining similar segments across two time series",
            "Teaching nearest-neighbor search in a sliding-window embedding",
        ],
        references: [
            "Yeh et al., Matrix Profile I: All Pairs Similarity Joins for Time Series, 2016",
            "Zhu et al., Matrix Profile II: Exploiting a Novel Algorithm and GPUs, 2016",
            "Rakthanmanon et al., Searching and Mining Trillions of Time Series Subsequences, 2012",
        ],
        workedExample:
            "With series 2,4,3,5,4,6,5,7 and window 4, windows 0 and 2 share the shape 2,4,3,5 versus 3,5,4,6. After z-normalization both become nearly the same ups-and-downs pattern, so their distance is small and each becomes the other's nearest neighbor, making them the motif pair.",
    },
};

export default module;
