/**
 * h-index.ts - H-Index by Counting Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The h-index of a researcher is the largest h such that at least h papers
 * have at least h citations each. Sorting the citation counts descending and
 * scanning is the obvious O(n log n) solution; capping every count at n and
 * using a histogram makes it O(n).
 *
 * The animation first fills the histogram, then walks it from the highest
 * bucket downward while accumulating how many papers have reached that many
 * citations. The first bucket where the accumulated papers meet the bucket
 * index is the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one pass to count, one pass to scan the histogram
 *   Space: O(n) for the histogram
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The paper whose citation count is being tallied is YELLOW (comparing).
 *   - Papers with at least the current bucket's citations are PINK
 *     (highlight).
 *   - Papers that meet or beat the final h are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Negative or fractional citation counts are clamped to whole numbers.
 *   - Counts above n are capped at n; they cannot change the answer.
 *   - The answer never exceeds the number of papers.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [3, 0, 6, 1, 5];

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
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
 * The H-Index generator.
 *
 * @param input The array of citation counts.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const citations: number[] = source
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.max(0, Math.trunc(value)));

    const n = citations.length;
    const counts = new Array<number>(n + 1).fill(0);

    let step = 0;
    let h = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        extra: Record<string, number | number[]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(citations, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { n, h, buckets: counts.slice(), ...extra },
    });

    yield frame("H-index starts by tallying the citation counts.", 0, new Map(), {});
    step += 1;

    for (let index = 0; index < n; index += 1) {
        const cited = citations[index] as number;
        const bucket = Math.min(cited, n);
        counts[bucket] = (counts[bucket] as number) + 1;
        yield frame(
            `Tallying paper ${index}: ${cited} citation(s) lands in bucket ${bucket}.`,
            1,
            new Map<number, EntityState>([[index, "comparing"]]),
            { bucket },
        );
        step += 1;
    }

    let papers = 0;
    for (let k = n; k >= 0; k -= 1) {
        yield frame(
            `Scanning bucket ${k}: ${papers} paper(s) counted above it.`,
            2,
            new Map<number, EntityState>(),
            { bucket: k, papers },
        );
        step += 1;
        papers += counts[k] as number;
        yield frame(
            `Bucket ${k} adds ${counts[k]} paper(s), for ${papers} total.`,
            3,
            new Map<number, EntityState>(),
            { bucket: k, papers },
        );
        step += 1;
        if (papers >= k) {
            h = k;
            yield frame(
                `${papers} paper(s) have at least ${k} citation(s), so h = ${k}.`,
                4,
                new Map<number, EntityState>(),
                { bucket: k, papers },
            );
            step += 1;
            break;
        }
    }

    yield frame(
        `Done: h-index is ${h}.`,
        5,
        new Map<number, EntityState>(
            citations.map(
                (cited, index) => [index, cited >= h ? "sorted" : "idle"] as [number, EntityState],
            ),
        ),
        {},
    );
}

const module: AlgorithmModule = {
    id: "h-index",
    name: "H-Index",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the citation counts",
        "count how many papers have each citation count, capping at n",
        "scan the counts from n down to 0",
        "add the papers in the current count bucket",
        "if the papers counted so far reach the current count, that count is h",
        "done: report h",
    ],
    education: {
        intuition:
            "A paper with a huge citation count behaves exactly like one capped at n for the purpose of the h-index, because h can never exceed n. That lets the counts live in a histogram of n + 1 buckets. Walking the histogram from the top and accumulating papers tells us when the number of well-cited papers catches up with the citation level.",
        invariants: [
            "papers equals the number of papers with at least k + 1 citations when bucket k is examined.",
            "No h larger than the current k can still be achieved once papers < k.",
            "The histogram total equals the number of papers.",
        ],
        correctness:
            "The scan looks for the largest k with at least k papers cited k times or more. Because papers is exactly that count, the first k from the top satisfying papers >= k is the maximum such k, which is the definition of the h-index. Capping citations at n is safe since h <= n.",
        complexityRationale:
            "Tallying visits each paper once, and the scan visits each of the n + 1 buckets once, so the time is O(n). The histogram is the only auxiliary structure, so the space is O(n).",
        uses: [
            "Measuring research impact from citation databases",
            "Ranking contributions in repositories and review systems",
            "Teaching histogram and counting-sort techniques",
        ],
        references: [
            "Hirsch, An index to quantify an individual's scientific research output (PNAS 2005)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 8 (counting sort)",
        ],
        workedExample:
            "For [3, 0, 6, 1, 5] the capped counts are [3, 0, 5, 1, 5], so the histogram is bucket 0: 1, bucket 1: 1, bucket 3: 1, bucket 5: 2. Scanning down: k = 5 gives papers = 2 < 5; k = 4 gives 2 < 4; k = 3 gives 3 >= 3, so h = 3.",
    },
};

export default module;
