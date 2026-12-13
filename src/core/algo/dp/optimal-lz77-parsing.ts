/**
 * optimal-lz77-parsing.ts - Optimal LZ77 Parse by Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LZ77 compresses a string into literals and back-references (offset, length)
 * that copy an earlier part of the text. A greedy encoder takes the longest
 * match at every position, but that is not always cheapest: a shorter match may
 * leave the cursor in a better spot. This module computes the minimum-cost
 * parse with
 *
 *   dp[i + 1] = min(dp[i + 1], dp[i] + 1)          literal
 *   dp[i + l] = min(dp[i + l], dp[i] + 2)          copy of length l >= 3
 *
 * over every earlier start j whose longest common prefix with i is at least l.
 * Parent pointers reconstruct the chosen tokens.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) in the worst case, O(n^2) for the LCP table plus the length loops
 *   Space: O(n^2) for the LCP table and O(n) for the parse
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each text position is a cell labeled position:cost.
 *   - The position being expanded is active; settled positions are sorted.
 *   - Tokens on the final parse are marked as the path during backtracking.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Parent {
    from: number;
    length: number;
    kind: "literal" | "copy";
    source: number;
}

function makeCells(
    text: string,
    dp: number[],
    states: Map<number, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let i = 0; i <= text.length; i += 1) {
        const value = dp[i] ?? Infinity;
        cells.push({
            id: `cell-${i}`,
            type: "cell",
            label: `${i}:${Number.isFinite(value) ? value : "inf"}`,
            value: Number.isFinite(value) ? value : -1,
            state: states.get(i) ?? (Number.isFinite(value) ? "sorted" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 0,
                col: i,
                character: i < text.length ? text[i] : "end",
                cost: Number.isFinite(value) ? value : -1,
            },
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const full = typeof task.text === "string" ? task.text : "abracadabra";
    const text = full.slice(0, 24);
    const n = text.length;

    const dp = new Array<number>(n + 1).fill(Infinity);
    dp[0] = 0;
    const parent = new Array<Parent | null>(n + 1).fill(null);
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeCells(text, dp, new Map([[0, "active"]])),
        edges: [],
        description: `Parse "${text}": dp[0] = 0 and every other position is unreached.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n },
    };

    const lcp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = n - 1; j > i; j -= 1) {
            if (text[i] === text[j]) {
                lcp[i]![j] = 1 + (i + 1 < n && j + 1 < n ? (lcp[i + 1]?.[j + 1] ?? 0) : 0);
            }
        }
    }

    yield {
        stepNumber: step++,
        entities: makeCells(text, dp, new Map([[0, "active"]])),
        edges: [],
        description: `Build the suffix LCP table for ${n} positions.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, lcpEntries: (n * (n - 1)) / 2 },
    };

    for (let i = 0; i < n; i += 1) {
        if (!Number.isFinite(dp[i])) {
            continue;
        }
        const base = dp[i] as number;
        yield {
            stepNumber: step++,
            entities: makeCells(text, dp, new Map([[i, "active"]])),
            edges: [],
            description: `Expand position ${i} with cost ${base}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { i, cost: base },
        };

        if (base + 1 < (dp[i + 1] ?? Infinity)) {
            dp[i + 1] = base + 1;
            parent[i + 1] = { from: i, length: 1, kind: "literal", source: i };
        }
        yield {
            stepNumber: step++,
            entities: makeCells(text, dp, new Map([[i, "comparing"], [i + 1, "active"]])),
            edges: [],
            description: `Literal '${text[i]}': dp[${i + 1}] = min(dp[${i + 1}], ${base} + 1) = ${dp[i + 1]}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { i, next: i + 1, cost: dp[i + 1] ?? -1 },
        };

        for (let j = 0; j < i; j += 1) {
            const L = Math.min(lcp[j]?.[i] ?? 0, n - i);
            if (L < 3) {
                continue;
            }
            yield {
                stepNumber: step++,
                entities: makeCells(text, dp, new Map([[i, "active"], [j, "highlight"]])),
                edges: [],
                description: `Earlier start ${j} matches position ${i}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { i, j },
            };
            yield {
                stepNumber: step++,
                entities: makeCells(text, dp, new Map([[i, "active"], [j, "highlight"]])),
                edges: [],
                description: `Longest common prefix of suffixes ${j} and ${i} is ${L}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { i, j, lcp: L },
            };
            yield {
                stepNumber: step++,
                entities: makeCells(text, dp, new Map([[i, "active"], [j, "highlight"]])),
                edges: [],
                description: `Try copy lengths 3 through ${L}.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: { i, j, from: 3, to: L },
            };
            for (let l = 3; l <= L; l += 1) {
                if (base + 2 < (dp[i + l] ?? Infinity)) {
                    dp[i + l] = base + 2;
                    parent[i + l] = { from: i, length: l, kind: "copy", source: j };
                    yield {
                        stepNumber: step++,
                        entities: makeCells(text, dp, new Map([[i, "comparing"], [i + l, "active"]])),
                        edges: [],
                        description: `Copy ${l} characters from ${j}: dp[${i + l}] = ${base} + 2 = ${dp[i + l]}.`,
                        codeLineNumber: 7,
                        layout: "grid",
                        meta: { i, j, length: l, cost: dp[i + l] ?? -1 },
                    };
                }
            }
        }
    }

    const tokens: { start: number; length: number; kind: string; source: number }[] = [];
    let cursor = n;
    while (cursor > 0) {
        const p = parent[cursor];
        if (!p) {
            break;
        }
        tokens.push({ start: p.from, length: p.length, kind: p.kind, source: p.source });
        cursor = p.from;
    }
    tokens.reverse();

    const pathStates = new Map<number, EntityState>();
    for (let t = tokens.length - 1; t >= 0; t -= 1) {
        const token = tokens[t] as { start: number; length: number; kind: string; source: number };
        for (let k = 0; k <= token.length; k += 1) {
            pathStates.set(token.start + k, "path");
        }
        yield {
            stepNumber: step++,
            entities: makeCells(text, dp, pathStates),
            edges: [],
            description: `Backtrack token ${token.kind} of length ${token.length} at position ${token.start}.`,
            codeLineNumber: 8,
            layout: "grid",
            meta: { token: t, start: token.start, length: token.length, kind: token.kind },
        };
    }

    yield {
        stepNumber: step,
        entities: makeCells(text, dp, pathStates),
        edges: [],
        description: `Optimal parse costs ${dp[n]} with ${tokens.length} token(s).`,
        codeLineNumber: 9,
        layout: "grid",
        meta: {
            cost: dp[n] ?? -1,
            tokens: tokens.length,
            kinds: tokens.map((t) => t.kind).join(","),
        },
    };
}

const module: AlgorithmModule = {
    id: "optimal-lz77-parsing",
    name: "Optimal LZ77 Parsing",
    category: "dynamic-programming",
    complexity: { time: "O(n³)", space: "O(n²)" },
    defaultInput: { text: "abracadabra" },
    visualType: "grid",
    run,
    pseudocode: [
        "dp[0] <- 0; every other dp[i] <- infinity",
        "build lcp[i][j] = longest common prefix of suffixes i and j",
        "for position i from 0 to n-1",
        "  dp[i+1] <- min(dp[i+1], dp[i] + 1)   // literal",
        "  for every earlier start j < i",
        "    L <- lcp[i][j]",
        "    for length l from 3 to L",
        "      dp[i+l] <- min(dp[i+l], dp[i] + 2)   // back-reference",
        "backtrack parent choices from n to recover the parse",
        "return dp[n] and the parse tokens",
    ],
    education: {
        intuition:
            "Compression is a shortest-path problem over text positions. From position i you may spend one unit for a literal or two units for a back-reference that jumps several characters ahead by copying an earlier substring. The cheapest way to reach the end is therefore a dynamic program, and storing the best predecessor of each position lets us recover the actual tokens.",
        invariants: [
            "dp[i] is the minimum cost to encode the prefix of length i.",
            "Every copy token with length l >= 3 refers to text that starts before i.",
            "Parent pointers always point to a smaller position, so backtracking terminates.",
            "Settled positions never decrease because all updates relax an upper bound.",
        ],
        correctness:
            "Any parse of the prefix of length i + l ends either with a literal at i + l - 1 or with a copy that starts at i and covers l characters. The recurrence considers exactly those two cases, and the LCP table gives every feasible copy length. By induction on the position, dp holds the minimum over all parses. Backtracking follows one optimal predecessor at each step, so it reconstructs a parse whose cost is dp[n].",
        complexityRationale:
            "The LCP table has O(n^2) entries and takes O(n^2) time. Every pair (i, j) can then try up to O(n) copy lengths, giving O(n^3) worst-case time. The table needs O(n^2) space and the parse O(n).",
        uses: [
            "Optimal parsing in Deflate-style and LZMA-style compressors",
            "Comparing greedy and optimal compression on short strings",
            "Teaching shortest-path formulations of compression problems",
            "Cost models for dictionary-based data compression",
        ],
        references: [
            "Ziv and Lempel, A Universal Algorithm for Sequential Data Compression, IEEE Transactions on Information Theory (1977)",
            "Storer and Szymanski, Data Compression via Textual Substitution, JACM (1982)",
            "Salomon, Data Compression: The Complete Reference, Chapter 5",
        ],
        workedExample:
            "For \"abracadabra\", the greedy parse spends a literal on each of the first seven characters before a long match appears. The optimal parse copies \"abra\" after the first occurrence, so it ends with fewer tokens and a lower total cost.",
    },
};

export default module;
