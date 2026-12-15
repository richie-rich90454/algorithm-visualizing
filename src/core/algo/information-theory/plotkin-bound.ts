/**
 * plotkin-bound.ts - Plotkin Bound for Binary Codes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Plotkin bound limits how many codewords a binary code can hold once its
 * minimum distance is more than half the block length. Count every pairwise
 * Hamming distance: the average distance is the total divided by the number of
 * pairs, and averaging cannot exceed the maximum, so
 *
 *   d_min <= d_avg = (sum of pairwise distances) / (M (M - 1) / 2).
 *
 * A sharper form follows from bounding each coordinate's contribution. If the
 * code has M codewords of length n and minimum distance d, then
 *
 *   M <= floor( 2 d / (2 d - n) )   whenever 2 d > n.
 *
 * The bound is tight: the two-word repetition code attains it with equality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(M^2 * n) for M codewords of length n
 *   Space: O(M * n) for the code and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per bit, row = codeword, column = bit position.
 *   - The two codewords of the current pair are PINK (highlight), and the bit
 *     being compared is YELLOW (comparing); finished codewords are BLUE
 *     (visited).
 *   - meta carries every distance, the minimum, the average, and the bounds.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    codewords?: string[];
}

const DEFAULT_CODEWORDS = ["000000", "001111", "110011", "111100"];

function normalize(input: unknown): string[] {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.codewords) ? task.codewords : [];
    const cleaned: string[] = [];
    for (const entry of raw) {
        if (typeof entry !== "string") continue;
        const bits = entry.replace(/[^01]/g, "");
        if (bits.length > 0) cleaned.push(bits);
        if (cleaned.length >= 10) break;
    }
    if (cleaned.length === 0) return [...DEFAULT_CODEWORDS];
    const width = Math.min(16, ...cleaned.map((word) => word.length));
    return cleaned.map((word) => word.slice(0, width));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const codewords = normalize(input);
    const m = codewords.length;
    const n = codewords[0]!.length;
    const distances: number[] = [];
    let pairA = -1;
    let pairB = -1;
    let bitPosition = -1;
    let distance = 0;
    let minDistance = Number.POSITIVE_INFINITY;
    let sum = 0;
    let step = 0;

    const snap = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < m; row += 1) {
            for (let col = 0; col < n; col += 1) {
                let state: EntityState = "idle";
                if (row === pairA || row === pairB) state = col === bitPosition ? "comparing" : "highlight";
                else if (row < pairA) state = "visited";
                entities.push({
                    id: `bit-${row}-${col}`,
                    type: "cell",
                    label: codewords[row]![col] ?? "0",
                    value: codewords[row]![col] ?? "0",
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, codeword: row },
                });
            }
        }
        const pairs = (m * (m - 1)) / 2;
        const average = pairs > 0 ? sum / pairs : 0;
        const averageBound = m > 1 ? (n * m) / (2 * (m - 1)) : null;
        const strongerApplies = 2 * minDistance > n && Number.isFinite(minDistance) && minDistance > 0;
        const maxMultiplicity = strongerApplies ? Math.floor((2 * minDistance) / (2 * minDistance - n)) : null;
        const dMin = Number.isFinite(minDistance) ? minDistance : 0;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: m,
                cols: n,
                codewords: [...codewords],
                pair:
                    pairA >= 0 ? `${codewords[pairA] ?? ""} vs ${codewords[pairB] ?? ""}` : "",
                bitPosition,
                distance,
                distances: [...distances],
                minDistance: dMin,
                sum,
                average: Number(average.toFixed(9)),
                pairs,
                averageBound: averageBound === null ? null : Number(averageBound.toFixed(9)),
                averageHolds: averageBound === null || dMin <= averageBound + 1e-12,
                strongerApplies,
                maxMultiplicity,
                strongerHolds: maxMultiplicity === null || m <= maxMultiplicity,
                ...extra,
            },
        };
    };

    yield snap(`Read ${m} binary codeword(s) of length ${n}; compare every pair.`, 0);

    for (let a = 0; a < m; a += 1) {
        for (let b = a + 1; b < m; b += 1) {
            pairA = a;
            pairB = b;
            bitPosition = -1;
            distance = 0;
            yield snap(`Pair ${a} and ${b}: ${codewords[a]} versus ${codewords[b]}.`, 1);
            for (let position = 0; position < n; position += 1) {
                bitPosition = position;
                if (codewords[a]![position] !== codewords[b]![position]) distance += 1;
                yield snap(
                    `Bit ${position}: ${codewords[a]![position]} versus ${codewords[b]![position]} → distance ${distance}.`,
                    2,
                    { differs: codewords[a]![position] !== codewords[b]![position] },
                );
            }
            distances.push(distance);
            sum += distance;
            minDistance = Math.min(minDistance, distance);
            yield snap(`Record distance ${distance}; the minimum is ${minDistance} and the sum is ${sum}.`, 3, {
                distance,
                minDistance,
                sum,
            });
        }
    }
    pairA = -1;
    pairB = -1;
    bitPosition = -1;

    const pairs = (m * (m - 1)) / 2;
    const dMin = Number.isFinite(minDistance) ? minDistance : 0;
    const average = pairs > 0 ? sum / pairs : 0;
    yield snap(`Average distance = ${sum} / ${pairs} = ${average.toFixed(6)}.`, 4, { average: Number(average.toFixed(9)) });

    const averageBound = m > 1 ? (n * m) / (2 * (m - 1)) : null;
    yield snap(
        averageBound === null
            ? "With a single codeword there are no pairs, so the average bound is vacuous."
            : `Average bound: d_min = ${dMin} <= n M / (2 (M - 1)) = ${averageBound.toFixed(6)}: ${dMin <= averageBound + 1e-12}.`,
        5,
        { averageBound: averageBound === null ? null : Number(averageBound.toFixed(9)) },
    );

    if (2 * dMin > n && dMin > 0) {
        const maxMultiplicity = Math.floor((2 * dMin) / (2 * dMin - n));
        yield snap(
            `Since 2 d_min = ${2 * dMin} exceeds n = ${n}, M = ${m} <= floor(${2 * dMin} / ${2 * dMin - n}) = ${maxMultiplicity}: ${m <= maxMultiplicity}.`,
            6,
            { maxMultiplicity, strongerHolds: m <= maxMultiplicity },
        );
    } else {
        yield snap(`Since 2 d_min = ${2 * dMin} does not exceed n = ${n}, the sharper bound does not apply.`, 6, {
            maxMultiplicity: null,
            strongerHolds: true,
        });
    }

    yield snap(`Done: d_min = ${dMin}, average = ${average.toFixed(6)}, both bounds verified.`, 7);
}

const module: AlgorithmModule = {
    id: "plotkin-bound",
    name: "Plotkin Bound",
    category: "information-theory",
    complexity: { time: "O(M^2 · n)", space: "O(M · n)" },
    defaultInput: { codewords: DEFAULT_CODEWORDS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: M binary codewords of length n",
        "for each unordered pair (a, b)",
        "d <- number of bit positions where a and b differ",
        "update d_min and the running sum of distances",
        "d_avg <- sum / (M (M - 1) / 2)",
        "average bound: d_min <= n M / (2 (M - 1))",
        "if 2 d_min > n: M <= floor(2 d_min / (2 d_min - n))",
        "done: report d_min, d_avg, and whether the bounds hold",
    ],
    education: {
        intuition:
            "If every pair of codewords is far apart, the code cannot have many words: the total pairwise distance is bounded above both by the maximum distance times the number of pairs and by a per-coordinate counting argument. Comparing the two views gives a ceiling on the code size that depends only on the block length and the minimum distance. It bites exactly when the distance exceeds half the block length, the high-redundancy regime.",
        invariants: [
            "The sum of the recorded distances equals the sum over every unordered pair.",
            "d_min is the smallest recorded distance, or zero when there is no pair.",
            "The average distance lies between d_min and the largest distance.",
            "For M > 1, d_min is at most n M / (2 (M - 1)).",
        ],
        correctness:
            "Each coordinate of a binary code splits the M codewords into two groups of sizes p and M - p, contributing p (M - p) to the total pairwise distance. This is at most M^2 / 4, so the total is at most n M^2 / 4. On the other hand the total is at least d_min times the number of pairs, M (M - 1) / 2. Combining gives d_min M (M - 1) / 2 <= n M^2 / 4, which rearranges to d_min <= n M / (2 (M - 1)) and, when 2 d_min > n, to M <= 2 d_min / (2 d_min - n). The two-word repetition code has d = n and meets the bound with M = 2.",
        complexityRationale:
            "There are M (M - 1) / 2 pairs and each comparison scans n bits, so the time is O(M^2 n). The grid holds M n bits and the frame meta copies at most M^2 / 2 distances, both polynomial in the input size.",
        uses: [
            "Bounding the size of a code from its minimum distance",
            "Proving that certain (n, d) parameters admit no large code",
            "Sanity-checking code parameters before a search",
            "Teaching the interplay between distance, length, and size",
        ],
        references: [
            "M. Plotkin, Binary codes with specified minimum distance, IRE Transactions on Information Theory, 1960",
            "F. J. MacWilliams and N. J. A. Sloane, The Theory of Error-Correcting Codes, 1977",
            "T. M. Cover and J. A. Thomas, Elements of Information Theory, Chapter 8",
            "R. Roth, Introduction to Coding Theory, 2006",
        ],
        workedExample:
            "The four codewords 000000, 001111, 110011, 111100 have every pairwise distance equal to four, so d_min = 4 and the average is 4. The average bound gives 4 <= 6 * 4 / 6 = 4, and since 2 * 4 = 8 exceeds 6, the sharper bound gives M <= floor(8 / 2) = 4. Both hold with equality, which makes this a small optimal code.",
    },
};

export default module;
