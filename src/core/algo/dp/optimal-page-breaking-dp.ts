/**
 * optimal-page-breaking-dp.ts - Optimal Page Breaking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A document is a list of lines with known heights and a page holds at most H
 * units. Choosing where pages end is a shortest-path problem on prefixes:
 *
 *   dp[i] <- min over j < i of dp[j] + raggedness(j, i)
 *
 * where raggedness is the squared unused height of the page holding lines j
 * through i-1. The final page is free, as in line breaking, because a short
 * last page is not a fault. A page that overflows is only allowed when it holds
 * a single line, so one tall line cannot make the document infeasible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - every pair of break positions is tried once
 *   Space: O(n) for the best cost and the parent of each prefix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per line, height encoding the line height.
 *   - The page being evaluated is BLUE; the candidate break is YELLOW.
 *   - Final pages are GREEN, and the backtrack colors each page in turn.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_HEIGHTS = [3, 2, 4, 1, 2, 3, 2, 1];
const DEFAULT_PAGE_HEIGHT = 6;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { heights?: number[]; pageHeight?: number } | null) ?? {};
    const heights =
        Array.isArray(task.heights) && task.heights.length > 0
            ? task.heights.map((height) => Math.max(1, Math.round(Number(height)) || 1))
            : DEFAULT_HEIGHTS;
    const pageHeight =
        typeof task.pageHeight === "number" && Number.isFinite(task.pageHeight)
            ? Math.max(1, Math.round(task.pageHeight))
            : DEFAULT_PAGE_HEIGHT;
    const n = heights.length;
    const dp = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
    const parent = new Array<number>(n + 1).fill(-1);
    dp[0] = 0;
    const pageOf = new Array<number>(n).fill(-1);
    let step = 0;

    const makeBars = (states: Map<number, EntityState>): VisualEntity[] =>
        heights.map((height, index) => ({
            id: `line-${index}`,
            type: "bar" as const,
            label: String(height),
            value: height,
            state:
                states.get(index) ??
                (pageOf[index] !== undefined && pageOf[index]! >= 0 ? "visited" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, height, page: pageOf[index] ?? -1 },
        }));

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { pageHeight, heights: [...heights], ...meta },
    });

    yield frame(
        0,
        `Break ${n} lines of heights [${heights.join(", ")}] into pages of height ${pageHeight}.`,
    );

    for (let i = 1; i <= n; i += 1) {
        yield frame(
            1,
            `Prefix ${i}: find the cheapest layout of the first ${i} lines.`,
            new Map(),
            { i },
        );
        for (let j = 0; j < i; j += 1) {
            const sum = heights.slice(j, i).reduce((total, height) => total + height, 0);
            const isLast = i === n;
            const pageStates = new Map<number, EntityState>();
            for (let k = j; k < i; k += 1) pageStates.set(k, "comparing");
            yield frame(
                2,
                `Try a last page holding lines ${j} through ${i - 1} (height ${sum}).`,
                pageStates,
                { i, j, sum },
            );
            if (sum > pageHeight && i - j > 1) {
                yield frame(
                    3,
                    `Height ${sum} overflows ${pageHeight} and the page has ${i - j} lines, so skip it.`,
                    pageStates,
                    { i, j, sum, skipped: true },
                );
                continue;
            }
            const cost = dp[j]! + (isLast ? 0 : (pageHeight - sum) ** 2);
            yield frame(
                5,
                `Candidate: dp[${j}] = ${dp[j]} plus raggedness ${isLast ? 0 : (pageHeight - sum) ** 2} = ${cost}.`,
                pageStates,
                { i, j, sum, cost },
            );
            if (cost < dp[i]! || (cost === dp[i] && j > parent[i]!)) {
                dp[i] = cost;
                parent[i] = j;
                yield frame(4, `Keep break ${j}: dp[${i}] = ${cost}.`, pageStates, {
                    i,
                    j,
                    cost,
                    best: dp[i],
                });
            }
        }
        yield frame(4, `dp[${i}] is final at ${dp[i]}.`, new Map(), { i, best: dp[i] });
    }

    const breaks: number[] = [];
    let cursor = n;
    let page = 0;
    while (cursor > 0) {
        const start = parent[cursor]!;
        breaks.unshift(start);
        for (let k = start; k < cursor; k += 1) pageOf[k] = page;
        const states = new Map<number, EntityState>();
        for (let k = start; k < cursor; k += 1) states.set(k, "path");
        yield frame(
            6,
            `Backtrack: page ${page} holds lines ${start} through ${cursor - 1}.`,
            states,
            { page, start, end: cursor },
        );
        cursor = start;
        page += 1;
    }

    const states = new Map<number, EntityState>();
    for (let index = 0; index < n; index += 1) states.set(index, "sorted");
    yield frame(
        7,
        `Done: ${page} page(s) at cost ${dp[n]}; page starts ${breaks.join(", ") || "none"}.`,
        states,
        { answer: dp[n], pages: page, breaks },
    );
}

const module: AlgorithmModule = {
    id: "optimal-page-breaking-dp",
    name: "Optimal Page Breaking (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { heights: DEFAULT_HEIGHTS, pageHeight: DEFAULT_PAGE_HEIGHT },
    visualType: "array",
    run,
    pseudocode: [
        "read the line heights and the page height",
        "for each prefix i from 1 to n, find the cheapest layout of the first i lines",
        "try every previous break j: the last page holds lines j through i-1",
        "skip a page that overflows, unless it holds a single line",
        "keep the smallest cost and remember j as the parent of i",
        "cost <- dp[j] + raggedness of the page, which is zero for the final page",
        "backtrack from n through the parents to recover the page breaks",
        "report the cheapest cost and the page layout",
    ],
    education: {
        intuition:
            "Once the first j lines are laid out, the next page is independent of how those lines were split, so the only state needed is the prefix length. Each candidate break adds the wasted space of one page, and the last page is not charged because a short ending is normal. The DP therefore explores every possible break sequence implicitly, in quadratic time instead of exponentially many ways.",
        invariants: [
            "dp[i] is the minimum raggedness for laying out exactly the first i lines.",
            "parent[i] is the start of the last page in some optimal layout of the first i lines.",
            "Every reconstructed page either fits the page height or contains a single line.",
        ],
        correctness:
            "Any layout of the first i lines ends with a last page covering some suffix j through i-1, preceded by a layout of the first j lines. Its cost is dp[j] plus that page's raggedness, so minimizing over j considers every layout, and induction on i makes dp[i] optimal. The parent pointers record the argmin, so following them from n reproduces an optimal set of breaks.",
        complexityRationale:
            "The outer loop has n prefixes and the inner loop tries up to i breaks, so the total is about n^2/2 page evaluations. Only the dp and parent arrays of length n + 1 are kept, plus the page assignment rebuilt at the end.",
        uses: [
            "Typesetting and print layout engines",
            "PDF and report pagination with widow and orphan control",
            "Teaching shortest paths on a line of prefixes",
        ],
        references: [
            "Knuth and Plass, Breaking Paragraphs into Lines, Software: Practice and Experience 11 (1981)",
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
        ],
        workedExample:
            "With heights 3, 2, 4, 1, 2, 3, 2, 1 and a page height of 6, lines 3+2 fit exactly, while 3+2+4 does not. The first page takes 3+2, the second 4+1, the third 2+3, and the last page keeps 2+1 for free. Any layout that packs more onto an early page pays a larger squared deficit later, so the DP balances the pages.",
    },
};

export default module;
