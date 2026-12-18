/**
 * freedom-trail.ts - Freedom Trail
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A ring of letters can be rotated in either direction, and a button types the
 * letter currently under a fixed pointer. Given a key string, type it in order
 * with the fewest rotations plus presses. The DP is
 *
 *   dp[i][pos] = min over prev of dp[i-1][prev] + ringDistance(prev, pos) + 1
 *
 * where pos ranges over ring positions that hold key[i].
 *
 * Why DP works: the cost of typing a prefix and ending at a position depends
 * only on that position, not on how the prefix was typed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(key length * ring length^2)
 *   Space: O(ring length)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The row being filled is BLUE (active).
 *   - The source cell is YELLOW (comparing).
 *   - The chosen final cell is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every row only reads the row above it.
 *   - Unreachable positions keep the value infinity.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Shorter of the two arcs between two ring positions. */
function ringDistance(from: number, to: number, size: number): number {
    const direct = Math.abs(from - to);
    return Math.min(direct, size - direct);
}

/**
 * Build a grid of cells from a dp matrix.
 *
 * @param matrix Rows of costs (Infinity is printed as an infinity sign).
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities for the grid layout.
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: Number.isFinite(value) ? String(value) : "\u221e",
                value: Number.isFinite(value) ? value : -1,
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

/**
 * The Freedom Trail generator.
 *
 * @param input `{ ring, key }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ring?: string; key?: string } | null) ?? {};
    // shortcut: frame count is quadratic in ring length, cap the input for display
    const ring = String(task.ring ?? "godding").slice(0, 12);
    const key = String(task.key ?? "gd").slice(0, 12);
    const m = ring.length;
    let step = 0;

    if (m === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty ring - there is nothing to rotate.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { answer: 0 },
        };
        return;
    }

    const positionsByChar = new Map<string, number[]>();
    for (let i = 0; i < m; i += 1) {
        const ch = ring[i] ?? "";
        const list = positionsByChar.get(ch) ?? [];
        list.push(i);
        positionsByChar.set(ch, list);
    }

    const rows = key.length;
    const matrix: number[][] = [];
    for (let r = 0; r < rows; r += 1) {
        matrix.push(new Array<number>(m).fill(Infinity));
    }
    if (rows === 0) {
        matrix.push(new Array<number>(m).fill(0));
    }

    const firstPositions = positionsByChar.get(key[0] ?? "") ?? [];
    for (const pos of firstPositions) {
        const row = matrix[0];
        if (row) row[pos] = ringDistance(0, pos, m) + 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            matrix,
            new Map(firstPositions.map((p) => [`0,${p}`, "active" as EntityState])),
        ),
        edges: [],
        description: `Ring "${ring}". Typing the first key from position 0 costs distance plus one press.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ring, key },
    };
    step += 1;

    for (let i = 1; i < key.length; i += 1) {
        const prevPositions = positionsByChar.get(key[i - 1] ?? "") ?? [];
        const targets = positionsByChar.get(key[i] ?? "") ?? [];
        const current = matrix[i];
        const previous = matrix[i - 1];
        if (!current || !previous) continue;

        const activeRow = new Map<string, EntityState>(
            (current ?? []).map((_value, col) => [`cell-${i}-${col}`, "active"]),
        );
        yield {
            stepNumber: step,
            entities: makeCells(matrix, activeRow),
            edges: [],
            description: `Type key ${i} ("${key[i]}"), reading the row above.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { i },
        };
        step += 1;

        for (const pos of targets) {
            yield {
                stepNumber: step,
                entities: makeCells(matrix, new Map([[`${i},${pos}`, "comparing"]])),
                edges: [],
                description: `Position ${pos} holds "${key[i]}".`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { i, pos },
            };
            step += 1;

            for (const from of prevPositions) {
                const fromCost = previous[from] ?? Infinity;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        matrix,
                        new Map<string, EntityState>([
                            [`${i - 1},${from}`, "comparing"],
                            [`${i},${pos}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description:
                        fromCost === Infinity
                            ? `Previous position ${from} is unreachable - skip it.`
                            : `Try moving from ${from} to ${pos}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { i, pos, from },
                };
                step += 1;
                if (fromCost === Infinity) continue;

                const steps = ringDistance(from, pos, m);
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        matrix,
                        new Map<string, EntityState>([
                            [`${i - 1},${from}`, "comparing"],
                            [`${i},${pos}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Rotate ${steps} steps around the ring of ${m}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { i, pos, from, steps },
                };
                step += 1;

                const candidate = fromCost + steps + 1;
                if (candidate < (current[pos] ?? Infinity)) {
                    current[pos] = candidate;
                }
                yield {
                    stepNumber: step,
                    entities: makeCells(matrix, new Map([[`${i},${pos}`, "sorted"]])),
                    edges: [],
                    description: `Candidate ${fromCost} + ${steps} + 1 = ${candidate}; row keeps ${current[pos]}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { i, pos, candidate, best: current[pos] ?? Infinity },
                };
                step += 1;
            }
        }
    }

    const lastRow = matrix[matrix.length - 1] ?? [];
    let answer = Infinity;
    let bestCol = 0;
    for (let col = 0; col < lastRow.length; col += 1) {
        const value = lastRow[col] ?? Infinity;
        if (value < answer) {
            answer = value;
            bestCol = col;
        }
    }
    if (!Number.isFinite(answer)) answer = 0;

    const finalStates = new Map<string, EntityState>([
        [`${matrix.length - 1},${bestCol}`, "sorted"],
    ]);
    yield {
        stepNumber: step,
        entities: makeCells(matrix, finalStates),
        edges: [],
        description: `Answer: type "${key}" in ${answer} steps, ending at ring position ${bestCol}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The ring is a cycle, and the only state that matters while typing is which ring position is under the pointer. For each key character, try every matching position and every position that matched the previous character, paying the shorter arc plus one press.",
        invariants: [
            "dp[i][pos] is the minimum cost to type the first i+1 keys and stop at ring position pos.",
            "Only positions that hold the current key can have finite values.",
            "Each row is computed purely from the row above.",
        ],
        correctness:
            "After typing a prefix, the future cost depends only on the current pointer position, so keeping the minimum cost per position is safe. The recurrence tries every legal transition, and the shorter arc is the optimal rotation on a cycle. Induction over the key characters proves that the smallest entry of the last row is the global optimum.",
        complexityRationale:
            "There are at most key-length rows, each with ring-length target positions, and each target scans ring-length previous positions, giving cubic time in the worst case. Only two rows are needed at a time, so space is linear in the ring length.",
        uses: [
            "Modeling rotary dials and combination locks",
            "Cyclic shortest-path costs in robotics",
            "A compact example of DP over a cyclic state space",
        ],
        references: [
            "LeetCode 514, Freedom Trail",
            "Cormen et al., Introduction to Algorithms, Chapter 15 (dynamic programming)",
        ],
        workedExample:
            'Ring "godding", key "gd": type g at position 0 (cost 1), then d at position 2 (2 rotations + 1) or position 3 (3 rotations + 1). The best is 1 + 2 + 1 = 4.',
    },
    id: "freedom-trail",
    name: "Freedom Trail",
    category: "dynamic-programming",
    complexity: { time: "O(|key| \u00b7 |ring|\u00b2)", space: "O(|ring|)" },
    defaultInput: { ring: "godding", key: "gd" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[pos] <- circular distance from the start plus one press for the first key",
        "for each remaining key character, in order",
        "for each ring position holding that character",
        "for each position used by the previous character",
        "steps <- min(|pos - prev|, ring length - |pos - prev|)",
        "candidate <- previous cost + steps + 1; keep the minimum",
        "answer <- smallest cost after the last key",
    ],
};

export default module;
