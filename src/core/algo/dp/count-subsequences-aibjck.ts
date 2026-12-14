/**
 * count-subsequences-aibjck.ts - Subsequences of the form a^i b^j c^k
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts subsequences of a text that match a^+ b^+ c^+ (at least one of each
 * letter, in that order). Three coupled counters are enough:
 *
 *   a = number of a^+ subsequences seen so far
 *   b = number of a^+ b^+ subsequences seen so far
 *   c = number of a^+ b^+ c^+ subsequences seen so far
 *
 * On each character:
 *
 *   'a': a <- 2a + 1     (extend any a-run, or start a new one)
 *   'b': b <- 2b + a     (extend any a-b run, or append b to an a-run)
 *   'c': c <- 2c + b     (extend any a-b-c run, or append c to an a-b run)
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) for the displayed history table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are the counters a, b, c; columns are prefixes of the text.
 *   - The updated cell is YELLOW (comparing).
 *   - The finished answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The counters only grow.
 *   - The answer is zero when the text misses any of a, b, or c.
 *   - Counts are exact integers; no modulo is applied.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const ROW_NAMES = ["a", "b", "c"];

function makeCells(history: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const rows = history.length;
    const cols = history[0]?.length ?? 0;
    for (let row = 0; row < rows; row += 1) {
        cells.push({
            id: `label-${row}`,
            type: "cell",
            label: ROW_NAMES[row] ?? "?",
            value: ROW_NAMES[row] ?? "?",
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col: -1, label: true },
        });
        for (let col = 0; col < cols; col += 1) {
            const value = history[row]?.[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "abcabc";
    const n = text.length;
    const history: number[][] = [
        new Array<number>(n + 1).fill(0),
        new Array<number>(n + 1).fill(0),
        new Array<number>(n + 1).fill(0),
    ];

    let step = 0;
    const frame = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(history, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { counts: history.map((row) => row[n] ?? 0), ...meta },
    });

    yield frame("Counters a, b, c start at zero.", 0, new Map(), {});

    for (let t = 0; t < n; t += 1) {
        const ch = text[t] ?? "";
        for (let row = 0; row < 3; row += 1) {
            history[row]![t + 1] = history[row]![t] ?? 0;
        }
        yield frame(`Read '${ch}' at position ${t}.`, 1, new Map([[`0,${t + 1}`, "comparing"], [`1,${t + 1}`, "comparing"], [`2,${t + 1}`, "comparing"]]), { index: t, char: ch });
        if (ch === "a") {
            history[0]![t + 1] = 2 * (history[0]![t] ?? 0) + 1;
            yield frame(`a <- 2a + 1 = ${history[0]![t + 1]}.`, 2, new Map([[`0,${t + 1}`, "comparing"]]), { index: t, char: ch });
        } else if (ch === "b") {
            history[1]![t + 1] = 2 * (history[1]![t] ?? 0) + (history[0]![t] ?? 0);
            yield frame(`b <- 2b + a = ${history[1]![t + 1]}.`, 3, new Map([[`1,${t + 1}`, "comparing"]]), { index: t, char: ch });
        } else if (ch === "c") {
            history[2]![t + 1] = 2 * (history[2]![t] ?? 0) + (history[1]![t] ?? 0);
            yield frame(`c <- 2c + b = ${history[2]![t + 1]}.`, 4, new Map([[`2,${t + 1}`, "comparing"]]), { index: t, char: ch });
        }
    }

    const answer = history[2]![n] ?? 0;
    yield frame(`Answer: ${answer} subsequences of the form a^i b^j c^k.`, 5, new Map([[`2,${n}`, "sorted"]]), { answer });
}

const module: AlgorithmModule = {
    id: "count-subsequences-aibjck",
    name: "Count Subsequences a^i b^j c^k",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "abcabc" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up a <- 0, b <- 0, c <- 0",
        "for each character ch in the text",
        "if ch = 'a': a <- 2a + 1",
        "else if ch = 'b': b <- 2b + a",
        "else if ch = 'c': c <- 2c + b",
        "answer <- c",
    ],
    education: {
        intuition:
            "A subsequence of the target shape is built left to right. Each new letter either extends an existing partial pattern or starts a new one. The counter a tracks how many a-runs exist, b tracks how many a-then-b patterns exist, and c tracks completed a-b-c patterns. Doubling accounts for the choice of using or skipping the current character in every existing pattern.",
        invariants: [
            "a counts nonempty subsequences made only of a.",
            "b counts subsequences of the form a^+ b^+.",
            "c counts subsequences of the form a^+ b^+ c^+.",
        ],
        correctness:
            "When a new 'a' arrives, every existing a-run may either ignore it or append it, and one new run starts: 2a + 1. A new 'b' may be appended to any a-b pattern or double the existing ones, and it may start after any a-run: 2b + a. The 'c' update is the same argument one level up. Induction over the prefix proves the counters describe all valid subsequences exactly once.",
        complexityRationale:
            "One pass over n characters with constant work per character gives O(n) time. The history table stores 3 rows of n + 1 entries for O(n) space.",
        uses: [
            "Counting pattern-constrained subsequences",
            "A compact automaton-style DP over three states",
            "Warm-up for weighted pattern matching and sequence kernels",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, dynamic programming",
            "GeeksforGeeks, Count subsequences of the form a^i b^j c^k",
        ],
        workedExample:
            "For 'abcabc' the counters after each character are a: 1,3; b: 1,5; c: 1,7, so the answer is 7. The subsequences are abc at positions (0,1,2), (0,1,5), (0,4,5), (3,4,5), plus ab from 0,1 with both c's, ab from 0,4 with both c's, and ab from 3,4 with both c's.",
    },
};

export default module;
