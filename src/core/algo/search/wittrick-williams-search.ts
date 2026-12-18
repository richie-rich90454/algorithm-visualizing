/**
 * wittrick-williams-search.ts – Wittrick-Williams Eigenvalue Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Wittrick-Williams finds the k-th eigenvalue of a symmetric tridiagonal
 * matrix by bisection. The key trick is that the number of eigenvalues below
 * a shift x can be read off an LDLᵀ factorization: the count of negative
 * pivots equals the count of eigenvalues smaller than x (Sylvester's law of
 * inertia). Bisection keeps an interval whose Sturm counts bracket k, halving
 * it until the eigenvalue is pinned down. Engineers use the same count to
 * locate critical buckling loads without computing the whole spectrum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log((hi - lo) / ε)) – one O(n) count per bisection step
 *   Space: O(1) auxiliary beyond the matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix cells show the tridiagonal entries (zeros elsewhere).
 *   - Diagonal entries being factored are YELLOW (comparing).
 *   - Already-factored diagonals are PINK (highlight).
 *   - The final frame is GREEN (sorted) and reports the eigenvalue.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The count is monotone nondecreasing in x, which is what makes bisection valid.
 *   - A zero pivot is treated as a tiny positive number, the standard convention.
 *   - Works for any symmetric tridiagonal matrix; general symmetric matrices
 *     use the same inertia idea with a full LDLᵀ factorization.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    diagonal: number[];
    offDiagonal: number[];
    index: number;
}

function makeCells(task: Task, states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const n = task.diagonal.length;
    const cells: VisualEntity[] = [];
    for (let row = 0; row < n; row += 1) {
        for (let col = 0; col < n; col += 1) {
            let value = 0;
            if (row === col) value = task.diagonal[row] ?? 0;
            else if (col === row + 1) value = task.offDiagonal[row] ?? 0;
            else if (row === col + 1) value = task.offDiagonal[col] ?? 0;
            const id = `cell-${row}-${col}`;
            cells.push({
                id,
                type: "cell",
                label: String(value),
                value,
                state: states.get(id) ?? (row === col ? "highlight" : "idle"),
                x: col * 30 + 10,
                y: row * 30 + 10,
                width: 26,
                height: 26,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function sturmCount(
    task: Task,
    x: number,
    onPivot?: (index: number, pivot: number, count: number) => void,
): number {
    const a = task.diagonal;
    const b = task.offDiagonal;
    let count = 0;
    let pivot = (a[0] ?? 0) - x;
    if (pivot < 0) count += 1;
    onPivot?.(0, pivot, count);
    for (let i = 1; i < a.length; i += 1) {
        if (pivot === 0) pivot = 1e-12;
        const off = b[i - 1] ?? 0;
        pivot = (a[i] ?? 0) - x - (off * off) / pivot;
        if (pivot < 0) count += 1;
        onPivot?.(i, pivot, count);
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const raw = (input as Partial<Task> | null) ?? {};
    const diagonal =
        Array.isArray(raw.diagonal) && raw.diagonal.length > 0 ? [...raw.diagonal] : [2, 2, 2, 2];
    const offDiagonal = Array.isArray(raw.offDiagonal)
        ? [...raw.offDiagonal].slice(0, diagonal.length - 1)
        : [-1, -1, -1];
    const n = diagonal.length;
    const index = Math.min(
        n,
        Math.max(1, typeof raw.index === "number" ? Math.floor(raw.index) : 2),
    );
    const task: Task = { diagonal, offDiagonal, index };

    let step = 0;
    let counts = 0;
    const iterations = 24;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(task, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "matrix",
        meta: { index, counts, ...extra },
    });

    yield frame(`Search for eigenvalue λ_${index} of a ${n}×${n} symmetric tridiagonal matrix.`, 0);

    const radius = (i: number): number =>
        Math.abs(offDiagonal[i - 1] ?? 0) + Math.abs(offDiagonal[i] ?? 0);
    let lo = Math.min(...diagonal.map((value, i) => value - radius(i))) - 1;
    let hi = Math.max(...diagonal.map((value, i) => value + radius(i))) + 1;
    yield frame(
        `Gershgorin bounds bracket all eigenvalues in [${lo.toFixed(3)}, ${hi.toFixed(3)}].`,
        1,
        new Map(),
        { lo, hi },
    );

    for (let iteration = 0; iteration < iterations && hi - lo > 1e-9; iteration += 1) {
        const mid = (lo + hi) / 2;
        yield frame(`Step ${iteration + 1}: mid = ${mid.toFixed(6)}.`, 2, new Map(), {
            lo,
            hi,
            mid,
        });

        const visited = new Map<string, EntityState>();
        const count = sturmCount(task, mid, (i) => {
            for (let j = 0; j < i; j += 1) visited.set(`cell-${j}-${j}`, "highlight");
            visited.set(`cell-${i}-${i}`, "comparing");
        });
        counts += n;
        yield frame(
            `LDLᵀ at mid has ${count} negative pivot(s), so ${count} eigenvalue(s) lie below mid.`,
            3,
            new Map(visited),
            { lo, hi, mid, count },
        );

        if (count >= index) hi = mid;
        else lo = mid;
        yield frame(
            count >= index
                ? `count ≥ ${index}: move the upper bound to ${hi.toFixed(6)}.`
                : `count < ${index}: move the lower bound to ${lo.toFixed(6)}.`,
            4,
            new Map(),
            { lo, hi, mid, count },
        );
    }

    yield frame(
        `Interval is narrow; λ_${index} is trapped between ${lo.toFixed(6)} and ${hi.toFixed(6)}.`,
        5,
        new Map(),
        { lo, hi },
    );

    const eigenvalue = (lo + hi) / 2;
    yield frame(
        `Done: λ_${index} ≈ ${eigenvalue.toFixed(6)} after ${counts} pivot evaluations.`,
        6,
        new Map<string, EntityState>(
            diagonal.map((_, i) => [`cell-${i}-${i}`, "sorted"] as [string, EntityState]),
        ),
        { lo, hi, eigenvalue },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If you can count how many eigenvalues are smaller than a number x, you can binary-search for the k-th one. For a symmetric matrix that count is just the number of negative pivots in an LDLᵀ factorization at x, which costs one linear scan.",
        invariants: [
            "count(lo) < k and count(hi) ≥ k, so λ_k always lies in [lo, hi].",
            "The Sturm count is nondecreasing in x, so the comparison count(mid) ≥ k is a valid bisection test.",
        ],
        correctness:
            "Sylvester's law of inertia says the number of negative pivots of A - xI equals the number of eigenvalues of A below x. Bisection maintains the invariant that k lies in the count gap, and the interval shrinks geometrically, so it converges to λ_k.",
        complexityRationale:
            "Each count touches n diagonal entries once, O(n). Halving a bracket of width W until it is below ε needs O(log(W/ε)) steps, giving O(n log(W/ε)) time and O(1) extra space.",
        uses: [
            "Buckling and vibration analysis of structures",
            "Counting modes below a frequency threshold",
            "Spectral clustering and inertia-based eigenvalue solvers",
        ],
        references: [
            "Wittrick and Williams, A general algorithm for computing natural frequencies of elastic structures, Quarterly Journal of Mechanics and Applied Mathematics, 1971",
            "Parlett, The Symmetric Eigenvalue Problem, SIAM Classics, 1998",
        ],
        workedExample:
            "For the 4×4 Toeplitz matrix with diagonal 2 and off-diagonal -1, the eigenvalues are 2 - 2cos(kπ/5): about 0.382, 1.382, 2.618, 3.618. Bisecting with the Sturm count for k = 2 converges to 1.382.",
    },
    id: "wittrick-williams-search",
    name: "Wittrick-Williams Eigenvalue Search",
    category: "searching",
    complexity: { time: "O(n log((hi - lo) / ε))", space: "O(1)" },
    defaultInput: { diagonal: [2, 2, 2, 2], offDiagonal: [-1, -1, -1], index: 2 },
    visualType: "matrix",
    run,
    pseudocode: [
        "start with a symmetric tridiagonal matrix and a target index k",
        "bracket all eigenvalues with Gershgorin bounds [lo, hi]",
        "while hi - lo > tolerance: mid ← (lo + hi) / 2",
        "compute the Sturm count: LDLᵀ pivots at mid, count negative ones",
        "if count ≥ k: hi ← mid; otherwise lo ← mid",
        "repeat; the interval still contains λ_k",
        "done: λ_k ≈ (lo + hi) / 2",
    ],
};

export default module;
