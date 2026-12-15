/**
 * semi-standard-young-tableaux-dp.ts - Semistandard Young Tableaux by DP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A semistandard Young tableau fills a Young diagram so rows are weakly
 * increasing and columns are strictly increasing. Build it one entry value at
 * a time. After entries 1..k the filled cells form a subshape mu of the target
 * shape lambda, and going from k-1 to k adds a horizontal strip, a set of cells
 * with at most one per column. So a DP over subshapes counts every tableau:
 *
 *   count[k][nu] <- sum over mu with nu / mu a horizontal strip of count[k-1][mu]
 *
 * After m entries the count at the full shape lambda is the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * S^2) for m entries and S subshapes of lambda
 *   Space: O(S) for the current and next count layers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell of the Young diagram is drawn in its row and column.
 *   - Cells filled before entry k are BLUE; the new horizontal strip is YELLOW.
 *   - The full shape at the end is GREEN.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SHAPE = [3, 2];
const DEFAULT_MAX_ENTRY = 3;

function key(shape: number[]): string {
    return shape.join(",");
}

function subshapes(lambda: number[]): number[][] {
    const out: number[][] = [];
    const current: number[] = [];
    const walk = (row: number, previous: number): void => {
        if (row === lambda.length) {
            out.push([...current]);
            return;
        }
        const limit = Math.min(lambda[row] ?? 0, previous);
        for (let length = limit; length >= 0; length -= 1) {
            current.push(length);
            walk(row + 1, length);
            current.pop();
        }
    };
    walk(0, lambda[0] ?? 0);
    return out;
}

/** nu / mu is a horizontal strip exactly when rows only grow and no column repeats. */
function isHorizontalStrip(mu: number[], nu: number[]): boolean {
    for (let row = 0; row < mu.length; row += 1) {
        if ((nu[row] ?? 0) < (mu[row] ?? 0)) return false;
        if (row > 0 && (nu[row] ?? 0) > (mu[row - 1] ?? 0)) return false;
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { shape?: number[]; maxEntry?: number } | null) ?? {};
    const lambda =
        Array.isArray(task.shape) && task.shape.length > 0
            ? task.shape.map((length) => Math.max(0, Math.min(6, Math.round(Number(length)) || 0)))
            : DEFAULT_SHAPE;
    const maxEntry =
        typeof task.maxEntry === "number" && Number.isFinite(task.maxEntry)
            ? Math.max(1, Math.min(5, Math.round(task.maxEntry)))
            : DEFAULT_MAX_ENTRY;
    const rows = lambda.length;
    const shapes = subshapes(lambda).sort((a, b) => {
        const sumA = a.reduce((total, value) => total + value, 0);
        const sumB = b.reduce((total, value) => total + value, 0);
        if (sumA !== sumB) return sumA - sumB;
        return key(a).localeCompare(key(b));
    });
    let counts = new Map<string, number>([[key(new Array<number>(rows).fill(0)), 1]]);
    const target = key(lambda);
    let step = 0;

    const makeCells = (
        filled: number[],
        added: number[],
        entry: number,
        states: Map<string, EntityState> = new Map(),
    ): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < (lambda[row] ?? 0); col += 1) {
                const id = `cell-${row}-${col}`;
                const isFilled = col < (filled[row] ?? 0);
                const isNew = col >= (filled[row] ?? 0) && col < (added[row] ?? 0);
                const state: EntityState =
                    states.get(id) ?? (isNew ? "active" : isFilled ? "visited" : "idle");
                cells.push({
                    id,
                    type: "cell" as const,
                    label: isNew ? String(entry) : isFilled ? "\u2022" : ".",
                    value: isNew ? entry : isFilled ? 0 : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, filled: isFilled, added: isNew },
                });
            }
        }
        return cells;
    };

    const frame = (
        line: number,
        description: string,
        filled: number[],
        added: number[],
        entry: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(filled, added, entry),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { shape: [...lambda], maxEntry, entry, ...meta },
    });

    yield frame(0, `Shape (${lambda.join(", ")}) with entries from 1 to ${maxEntry}.`, [], [], 0);
    yield frame(1, "A state is a subshape: the cells already filled by entries up to k-1.", [], [], 0);
    yield frame(2, "Start from the empty subshape with count 1.", [], [], 0, { ways: 1 });

    for (let entry = 1; entry <= maxEntry; entry += 1) {
        yield frame(3, `Place every cell holding entry ${entry}: a horizontal strip.`, [], [], entry);
        const next = new Map<string, number>();
        for (const mu of shapes) {
            const ways = counts.get(key(mu)) ?? 0;
            if (ways === 0) continue;
            for (const nu of shapes) {
                if (!isHorizontalStrip(mu, nu)) continue;
                yield frame(
                    4,
                    `From (${mu.join(", ")}) to (${nu.join(", ")}) is a horizontal strip.`,
                    mu,
                    nu,
                    entry,
                    { from: key(mu), to: key(nu) },
                );
                next.set(key(nu), (next.get(key(nu)) ?? 0) + ways);
                yield frame(
                    5,
                    `Entry ${entry} fills the new cells of (${nu.join(", ")}); its count grows by ${ways}.`,
                    mu,
                    nu,
                    entry,
                    { from: key(mu), to: key(nu), ways },
                );
            }
        }
        counts = next;
    }

    const answer = counts.get(target) ?? 0;
    yield frame(6, `The full shape (${lambda.join(", ")}) is reached with count ${answer}.`, lambda, lambda, maxEntry, {
        answer,
    });
    yield frame(7, `Done: ${answer} semistandard tableau(x) of shape (${lambda.join(", ")}) with entries 1..${maxEntry}.`, lambda, lambda, maxEntry, {
        answer,
    });
}

const module: AlgorithmModule = {
    id: "semi-standard-young-tableaux-dp",
    name: "Semistandard Young Tableaux (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(m·S²)", space: "O(S)" },
    defaultInput: { shape: DEFAULT_SHAPE, maxEntry: DEFAULT_MAX_ENTRY },
    visualType: "grid",
    run,
    pseudocode: [
        "read the shape and the largest entry m",
        "state: a subshape of cells filled with entries up to k-1",
        "start with the empty subshape counted once",
        "for each entry k from 1 to m",
        "for every reachable subshape and every horizontal strip that fits inside the shape",
        "add its count to the target, because entry k fills exactly the new cells",
        "after m entries the full shape count is the number of tableaux",
        "report the total",
    ],
    education: {
        intuition:
            "A semistandard tableau can be read as a growing chain of shapes: after placing all 1s, then all 2s, and so on, the occupied cells form a subshape, and each new value adds cells with at most one per column. That horizontal-strip condition is local, so instead of enumerating tableaux we can carry a count for each subshape and push counts forward one entry at a time.",
        invariants: [
            "After processing entry k, counts[mu] is the number of tableaux of subshape mu using entries 1..k.",
            "Every occupied subshape is non-increasing and fits inside the target shape.",
            "The cells added by entry k contain at most one cell per column, so columns stay strict.",
        ],
        correctness:
            "Removing every cell equal to k from a tableau leaves a tableau of entries 1..k-1, and the removed cells form a horizontal strip. Conversely, filling a horizontal strip with k preserves weak rows and strict columns. This bijection means the DP transition counts each tableau exactly once, so induction on k proves the final count at the full shape is exact.",
        complexityRationale:
            "There are at most S subshapes and each entry layer tests every ordered pair, so the time is O(m * S^2). Only two layers of counts are needed at once, giving O(S) space, and the diagram itself is O(number of cells).",
        uses: [
            "Counting Kostka numbers and characters of symmetric groups",
            "Enumerating states for representation theory and algebraic combinatorics",
            "A compact example of DP over combinatorial objects rather than indices",
        ],
        references: [
            "Stanley, Enumerative Combinatorics, Volume 2, Cambridge University Press, Chapter 7",
            "Fulton, Young Tableaux, Cambridge University Press, 1997",
            "Sagan, The Symmetric Group, Springer, 2001",
        ],
        workedExample:
            "For shape (2,1) and entries 1..2 there are exactly two tableaux, [1 1; 2] and [1 2; 2]. Entry 1 fills a horizontal strip of one or two cells, entry 2 fills the rest without putting two cells in the same column, and the DP counts both chains.",
    },
};

export default module;
