/**
 * hadamard-matrix.ts - Sylvester construction of a Hadamard matrix.
 *
 * A Hadamard matrix H of order n has entries +1 and -1 and satisfies
 * H·Hᵀ = n·I, so its rows are mutually orthogonal. The Sylvester construction
 * builds order 2n from order n by the block rule
 *
 *   H' = [ H   H ]
 *        [ H  -H ]
 *
 * which doubles the order while preserving orthogonality.
 *
 *   Time:  O(n²) for order n
 *   Space: O(n²) for the matrix
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

const MAX_ORDER = 64;

function cells(matrix: Matrix, active: Set<string> = new Set()): VisualEntity[] {
    const out: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            const key = `${r}-${c}`;
            out.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value > 0 ? "+1" : "-1",
                value,
                state: (active.has(key) ? "active" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return out;
}

function dot(matrix: Matrix, i: number, j: number): number {
    let sum = 0;
    const row = matrix[i] as number[];
    const other = matrix[j] as number[];
    for (let c = 0; c < row.length; c += 1) sum += (row[c] as number) * (other[c] as number);
    return sum;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { order?: number } | null) ?? {};
    const requested = typeof task.order === "number" && Number.isFinite(task.order) ? Math.trunc(task.order) : 8;
    const order = Math.max(1, Math.min(MAX_ORDER, requested));
    let step = 0;

    const frame = (matrix: Matrix, description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}, active: Set<string> = new Set()): VisualFrame => ({
        stepNumber: step,
        entities: cells(matrix, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { order, size: matrix.length, ...meta },
    });

    if ((order & (order - 1)) !== 0) {
        yield frame([[1]], `Order ${order} is not a power of two; the Sylvester construction needs 2^k.`, 0);
        return;
    }

    let H: Matrix = [[1]];
    yield frame(H, "Start from the 1-by-1 matrix [1].", 0);
    step += 1;

    while (H.length < order) {
        yield frame(H, `Current order ${H.length} is below ${order}; double it.`, 1);
        step += 1;
        const n = H.length;
        yield frame(H, `Current order is n = ${n}.`, 2);
        step += 1;
        const next: Matrix = Array.from({ length: 2 * n }, () => new Array<number>(2 * n).fill(0));
        for (let r = 0; r < n; r += 1) {
            for (let c = 0; c < n; c += 1) {
                const value = (H[r] as number[])[c] as number;
                (next[r] as number[])[c] = value;
                (next[r] as number[])[c + n] = value;
                (next[r + n] as number[])[c] = value;
                (next[r + n] as number[])[c + n] = -value;
            }
        }
        yield frame(next, `Build the four blocks [H H; H -H] of order ${2 * n}.`, 3);
        step += 1;
        H = next;
        const active = new Set<string>();
        for (let r = 0; r < H.length; r += 1) {
            for (let c = 0; c < H.length; c += 1) {
                if (r >= n || c >= n) active.add(`${r}-${c}`);
            }
        }
        yield frame(H, `Assign the result back to H with order ${H.length}.`, 4, {}, active);
        step += 1;
    }

    const pairs: Array<[number, number]> = [[0, 0]];
    if (order >= 2) pairs.push([0, 1]);
    if (order >= 3) pairs.push([0, 2], [1, 2]);
    for (const [i, j] of pairs) {
        const value = dot(H, i, j);
        yield frame(H, `Row ${i} · row ${j} = ${value}${i === j ? ` (expected ${order})` : " (expected 0)"}.`, 5, { rows: [i, j], dot: value });
        step += 1;
    }

    const orthogonal = H.every((_, i) => H.every((_2, j) => dot(H, i, j) === (i === j ? order : 0)));
    yield frame(H, `Done: orthogonal Hadamard matrix of order ${order}.`, 6, {
        matrix: H.map((row) => row.slice()) as MetaValue[],
        orthogonal,
    });
}

const module: AlgorithmModule = {
    id: "hadamard-matrix",
    name: "Hadamard Matrix Construction",
    category: "math",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { order: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with H ← [1] of order 1",
        "while order < target:",
        "let n be the current order",
        "set H ← [[H, H], [H, −H]] of order 2n",
        "assign the new matrix back to H",
        "verify that row i · row j = 0 for i ≠ j and = 2n for i = j",
        "done: return the Hadamard matrix of the requested order",
    ],
    education: {
        intuition:
            "Orthogonal rows are the goal: any two different rows should cancel out when multiplied entry by entry. The block rule copies H into three quadrants and its negation into the fourth, so old row pairs stay orthogonal and every new row is the old row either mirrored or negated. That keeps the property while doubling the size.",
        invariants: [
            "Every entry is +1 or -1 at every stage.",
            "The order is always a power of two.",
            "H·Hᵀ equals the order times the identity.",
        ],
        correctness:
            "Suppose H has orthogonal rows of length n. A row of H' is either (u, u) or (u, -u) for an old row u. Two rows from the same half have dot product 2(u·u) = 2n or 2(u·v) = 0, and one from each half has u·u - u·u = 0. So H' is Hadamard of order 2n. Starting from [1], induction gives a Hadamard matrix at every power of two.",
        complexityRationale:
            "Filling the four blocks touches each of the n² entries a constant number of times per doubling, and the geometric sum over doublings is dominated by the final n². Storing the matrix needs n² entries.",
        uses: [
            "Designing orthogonal experimental arrays",
            "Error-correcting codes and signal multiplexing",
            "Basis of the Walsh-Hadamard transform",
        ],
        references: [
            "Hadamard, Résolution d'une question relative aux déterminants, Bulletin des Sciences Mathématiques, 1893",
            "Sylvester, Thoughts on inverse orthogonal matrices, Philosophical Magazine, 1867",
        ],
        workedExample:
            "Starting from [1], the block rule gives [[1,1],[1,-1]] of order 2, then an order-4 matrix with rows (1,1,1,1), (1,-1,1,-1), (1,1,-1,-1), (1,-1,-1,1). Any two of those rows have dot product 0.",
    },
};

export default module;
