/**
 * range-mode-query.ts – Range Mode Query (Square-Root Decomposition)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A range mode query asks: in the subarray a[l..r], which value occurs most
 * often, and how many times? A naive scan costs O(n) per query. Square-root
 * decomposition precomputes the mode of every range of whole blocks and keeps
 * one sorted position list per value. A query then scans only the two partial
 * boundary blocks, counting each candidate through its position list with a
 * binary search. With block size B = ceil(sqrt(n)) a query costs O(sqrt(n)).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Preprocessing: O(n * sqrt(n)) time and O(n + (n / B)^2) space
 *   Query:         O(sqrt(n) * log n) – two partial blocks, each count O(log n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The query range is BLUE (highlight).
 *   - The candidate carried from the middle blocks is YELLOW (comparing).
 *   - Partial blocks being scanned are PURPLE (visited).
 *   - Occurrences of the winning mode are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Trades preprocessing for fast queries, the classic time/space dial.
 *   - Ties are broken toward the smaller value so the answer is deterministic.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ModeAnswer {
    value: number;
    count: number;
}

/**
 * First index in a sorted array whose value is at least target.
 *
 * @param sorted Ascending array of positions.
 * @param target Value to search for.
 * @returns The insertion index.
 */
function lowerBound(sorted: number[], target: number): number {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((sorted[mid] ?? 0) < target) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    return lo;
}

/**
 * Build bar entities for the array.
 *
 * @param values The array values.
 * @param states Optional index → state overrides.
 * @returns One bar entity per element.
 */
function buildBars(values: number[], states: Map<number, EntityState>): VisualEntity[] {
    return values.map((value, index) => ({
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

/**
 * The Range Mode Query generator.
 *
 * @param input `{ values, queries }` – the array and the ranges to answer.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; queries?: Array<[number, number]> } | null) ?? {};
    const values = task.values ?? [2, 1, 2, 3, 1, 2, 1, 3, 3, 2];
    const queries: Array<[number, number]> = task.queries ?? [
        [0, 9],
        [2, 5],
        [3, 3],
    ];
    const n = values.length;
    const blockSize = Math.max(1, Math.ceil(Math.sqrt(n)));
    const blockCount = Math.ceil(n / blockSize);
    const blockOf = (index: number): number => Math.floor(index / blockSize);

    const positions = new Map<number, number[]>();
    values.forEach((value, index) => {
        const list = positions.get(value) ?? [];
        list.push(index);
        positions.set(value, list);
    });

    const countInRange = (value: number, left: number, right: number): number => {
        const list = positions.get(value) ?? [];
        return lowerBound(list, right + 1) - lowerBound(list, left);
    };

    let step = 0;
    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const snapshot: VisualFrame = {
            stepNumber: step,
            entities: buildBars(values, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta,
        };
        step += 1;
        return snapshot;
    };

    yield frame(
        0,
        `Range mode over ${n} values – block size B = ${blockSize}, ${blockCount} blocks, ${queries.length} queries.`,
        new Map(),
        { n, blockSize, blockCount },
    );

    // Precompute the mode of every range of whole blocks.
    const blockMode: ModeAnswer[][] = Array.from({ length: blockCount }, () =>
        Array.from({ length: blockCount }, () => ({ value: -1, count: 0 })),
    );
    for (let first = 0; first < blockCount; first += 1) {
        const counts = new Map<number, number>();
        let bestValue = -1;
        let bestCount = 0;
        for (let last = first; last < blockCount; last += 1) {
            const start = last * blockSize;
            const end = Math.min(n, start + blockSize);
            for (let index = start; index < end; index += 1) {
                const value = values[index] ?? 0;
                const next = (counts.get(value) ?? 0) + 1;
                counts.set(value, next);
                if (next > bestCount || (next === bestCount && value < bestValue)) {
                    bestCount = next;
                    bestValue = value;
                }
            }
            blockMode[first]![last] = { value: bestValue, count: bestCount };
        }
    }

    const boundaryStates = new Map<number, EntityState>();
    for (let block = 0; block < blockCount; block += 1) {
        boundaryStates.set(Math.min(n - 1, block * blockSize), "sorted");
    }
    yield frame(
        1,
        `Precomputed the mode of all ${(blockCount * (blockCount + 1)) / 2} whole-block ranges; block starts are green.`,
        boundaryStates,
        { blockRanges: (blockCount * (blockCount + 1)) / 2 },
    );

    const answers: string[] = [];

    for (const [rawLeft, rawRight] of queries) {
        const left = Math.min(n - 1, Math.max(0, Math.min(rawLeft, rawRight)));
        const right = Math.min(n - 1, Math.max(rawLeft, rawRight));
        const leftBlock = blockOf(left);
        const rightBlock = blockOf(right);

        const rangeStates = new Map<number, EntityState>();
        for (let index = left; index <= right; index += 1) {
            rangeStates.set(index, "highlight");
        }
        yield frame(
            2,
            `Query [${left}, ${right}] – spans blocks ${leftBlock}..${rightBlock}.`,
            rangeStates,
            {
                query: `${left}-${right}`,
                left,
                right,
            },
        );

        let best: ModeAnswer = { value: -1, count: 0 };

        if (leftBlock === rightBlock) {
            const counts = new Map<number, number>();
            for (let index = left; index <= right; index += 1) {
                const value = values[index] ?? 0;
                counts.set(value, (counts.get(value) ?? 0) + 1);
            }
            for (const [value, count] of counts) {
                if (count > best.count || (count === best.count && value < best.value)) {
                    best = { value, count };
                }
            }
            const answerStates = new Map<number, EntityState>();
            for (let index = left; index <= right; index += 1) {
                answerStates.set(index, values[index] === best.value ? "sorted" : "visited");
            }
            yield frame(
                3,
                `Single-block query – scanned ${right - left + 1} cells; mode ${best.value} appears ${best.count} time(s).`,
                answerStates,
                { query: `${left}-${right}`, mode: best.value, count: best.count, answer: true },
            );
        } else {
            const hasMiddle = rightBlock - leftBlock >= 2;
            const middle = hasMiddle
                ? blockMode[leftBlock + 1]![rightBlock - 1]!
                : { value: -1, count: 0 };
            const candidateStates = new Map<number, EntityState>();
            for (let index = left; index <= right; index += 1) {
                candidateStates.set(index, "highlight");
            }
            if (hasMiddle) {
                for (
                    let index = (leftBlock + 1) * blockSize;
                    index < rightBlock * blockSize;
                    index += 1
                ) {
                    if (values[index] === middle.value) {
                        candidateStates.set(index, "comparing");
                    }
                }
            }
            yield frame(
                4,
                hasMiddle
                    ? `Mode of the whole middle blocks is ${middle.value} (${middle.count} there) – carrying it as the candidate.`
                    : "No whole middle block – the candidate starts empty and the boundary scans decide.",
                candidateStates,
                { query: `${left}-${right}`, candidate: middle.value },
            );

            if (hasMiddle) {
                best = { value: middle.value, count: countInRange(middle.value, left, right) };
            }
            const countStates = new Map<number, EntityState>();
            for (let index = left; index <= right; index += 1) {
                if (hasMiddle && values[index] === middle.value) {
                    countStates.set(index, "comparing");
                } else {
                    countStates.set(index, "highlight");
                }
            }
            yield frame(
                5,
                hasMiddle
                    ? `Counted candidate ${middle.value} in [${left}, ${right}] via its position list: ${best.count} occurrence(s).`
                    : "Nothing to count yet – candidate is empty.",
                countStates,
                { query: `${left}-${right}`, candidate: middle.value, count: best.count },
            );

            const partialStates = new Map<number, EntityState>();
            const consider = (index: number): void => {
                const value = values[index] ?? 0;
                const count = countInRange(value, left, right);
                if (count > best.count || (count === best.count && value < best.value)) {
                    best = { value, count };
                }
            };
            const leftEnd = Math.min(right, (leftBlock + 1) * blockSize - 1);
            for (let index = left; index <= leftEnd; index += 1) {
                partialStates.set(index, "visited");
                consider(index);
            }
            for (let index = rightBlock * blockSize; index <= right; index += 1) {
                partialStates.set(index, "visited");
                consider(index);
            }
            yield frame(
                6,
                `Scanned the partial blocks and kept the most frequent value – now ${best.value} with ${best.count} occurrence(s).`,
                partialStates,
                {
                    query: `${left}-${right}`,
                    mode: best.value,
                    count: best.count,
                    partial: partialStates.size,
                },
            );

            const answerStates = new Map<number, EntityState>();
            for (let index = left; index <= right; index += 1) {
                answerStates.set(index, values[index] === best.value ? "sorted" : "visited");
            }
            yield frame(
                7,
                `Query [${left}, ${right}] answered: mode ${best.value} with ${best.count} occurrence(s).`,
                answerStates,
                { query: `${left}-${right}`, mode: best.value, count: best.count, answer: true },
            );
        }
        answers.push(`[${left},${right}] → ${best.value} (×${best.count})`);
    }

    yield frame(7, `All queries answered: ${answers.join("; ")}.`, new Map(), {
        answers: answers.join("; "),
    });
}

/** The Range Mode Query module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Split the array into blocks of size about sqrt(n). Precompute the mode of every range of complete blocks once, and store the sorted positions of each value. A query then starts from the precomputed middle mode and only has to examine the two partial blocks at the ends, counting each candidate quickly through its position list.",
        invariants: [
            "blockMode[i][j] is the mode of all complete blocks from i through j.",
            "The position list of a value is sorted, so an occurrence count in any range is two binary searches.",
            "The final answer is the most frequent value in the query range, with ties broken toward the smaller value.",
        ],
        correctness:
            "Any value that is the mode of the query range either occurs in a partial boundary block or is the mode of the complete middle blocks. The first case is covered by scanning both partial blocks; the second is covered by carrying the middle mode as a candidate. Counting each candidate over the full range therefore cannot miss the true mode, and the comparisons keep the maximum.",
        complexityRationale:
            "Precomputing all block ranges costs O(n * sqrt(n)): there are O(n) block pairs and extending one costs O(B) per element. A query scans at most 2B boundary cells and performs O(log n) counting work per cell, giving O(sqrt(n) * log n). Storage is O(n) for position lists plus O((n/B)^2) block modes, which is O(n).",
        uses: [
            "Finding the dominant category in a subarray of log or sensor data",
            "Frequency analytics over sliding windows",
            "A building block for range-heavy-hitter and range-majority queries",
        ],
        references: [
            'Chan, Durocher, Larsen, Morrison, Wilkinson, "Linear-Space Data Structures for Range Mode Query in Arrays", STACS 2012',
            'Krizanc, Morin, Smid, "Range Mode and Range Median Queries on Lists and Trees", 2003',
        ],
        workedExample:
            "For [2,1,2,3,1,2,1,3,3,2] with B = 4, query [0,9] has middle blocks 1..2 whose mode is 2. Counting 2 in the whole range gives 4 occurrences; scanning the boundary blocks finds no value with more, so the answer is 2 (×4).",
    },
    id: "range-mode-query",
    name: "Range Mode Query",
    category: "data-structures",
    complexity: { time: "O(√n log n) per query", space: "O(n)" },
    defaultInput: {
        values: [2, 1, 2, 3, 1, 2, 1, 3, 3, 2],
        queries: [
            [0, 9],
            [2, 5],
            [3, 3],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "build block size B = ⌈√n⌉ and a sorted position list per value",
        "precompute the mode of every range of whole blocks",
        "for each query [l, r]: locate the boundary blocks",
        "if l and r share a block: scan the range directly",
        "else carry the mode of the middle whole blocks as candidate",
        "count the candidate in [l, r] through its position list",
        "scan both partial blocks, keeping the most frequent value",
        "done: report the range mode, smallest value on ties",
    ],
};

export default module;
