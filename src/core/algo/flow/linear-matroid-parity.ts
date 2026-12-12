/**
 * linear-matroid-parity.ts – Linear Matroid Parity (Lovász Algebraic Algorithm)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Matroid parity asks for the largest set of column PAIRS that is independent
 * in a linear matroid. It generalizes matching: in the graphic matroid, pairs
 * are edges and independence means acyclic. Lovász showed that a single skew
 * matrix answers the question with high probability. With A an r × 2m matrix
 * whose columns are paired, choose a nonzero random x_i per pair and form
 *
 *     Y = A · D · Aᵀ,   D = blockdiag( [[0, x_i], [−x_i, 0]] ).
 *
 * Then rank(Y) / 2 equals the maximum number of pairs in an independent set,
 * with probability at least 1 − r / p over a prime field of size p.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r²·m + r³) field operations (matrix build plus elimination)
 *   Space: O(r²) for Y
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix entries are CELLs in a grid.
 *   - The pair being folded in is YELLOW (comparing).
 *   - Pivot entries found by elimination are PURPLE (pivot).
 *   - Rows already reduced are BLUE (active).
 *   - The final rank cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Y is skew-symmetric, so its rank is even.
 *   - rank(Y) / 2 never exceeds the number of pairs m.
 *   - Repeating with fresh random weights makes the error probability tiny.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const PRIME = 1_000_000_007;

/** Result of the algebraic parity computation. */
export interface ParityResult {
    nu: number;
    rank: number;
    weights: number[];
    y: number[][];
}

/** Normalize an integer into the field [0, PRIME). */
function mod(value: number): number {
    const reduced = value % PRIME;
    return reduced < 0 ? reduced + PRIME : reduced;
}

/** Exact modular product; the raw product can exceed 2^53. */
function mulMod(a: number, b: number): number {
    return Number((BigInt(a) * BigInt(b)) % BigInt(PRIME));
}

/** Fast modular exponentiation. */
function power(base: number, exponent: number): number {
    let result = 1;
    let b = mod(base);
    let e = exponent;
    while (e > 0) {
        if (e & 1) {
            result = mulMod(result, b);
        }
        b = mulMod(b, b);
        e >>= 1;
    }
    return result;
}

/** Modular inverse using Fermat's little theorem. */
function inverse(value: number): number {
    return power(value, PRIME - 2);
}

/** Deterministic linear congruential generator. */
function lcg(seed: number): () => number {
    let state = (seed >>> 0) || 1;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state;
    };
}

/**
 * Compute rank(Y)/2 for the paired columns of A.
 *
 * @param matrix r × 2m matrix over the integers.
 * @param pairs Number of column pairs m.
 * @param seed Seed for the deterministic random weights.
 * @returns The parity size, the rank, the weights, and Y.
 */
export function maxParitySize(matrix: number[][], pairs: number, seed = 12345): ParityResult {
    const rows = matrix.length;
    const random = lcg(seed);
    const weights = Array.from({ length: pairs }, () => 1 + (random() % (PRIME - 1)));
    const y: number[][] = Array.from({ length: rows }, () => new Array<number>(rows).fill(0));

    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < rows; j += 1) {
            let sum = 0;
            for (let k = 0; k < pairs; k += 1) {
                const a = matrix[i]?.[2 * k] ?? 0;
                const b = matrix[i]?.[2 * k + 1] ?? 0;
                const c = matrix[j]?.[2 * k] ?? 0;
                const d = matrix[j]?.[2 * k + 1] ?? 0;
                sum = mod(sum + mulMod(weights[k] ?? 0, mod(a * d - b * c)));
            }
            y[i]![j] = mod(sum);
        }
    }

    const work = y.map((row) => [...row]);
    let rank = 0;
    for (let col = 0; col < rows; col += 1) {
        let pivot = -1;
        for (let row = rank; row < rows; row += 1) {
            if ((work[row]?.[col] ?? 0) !== 0) {
                pivot = row;
                break;
            }
        }
        if (pivot === -1) {
            continue;
        }
        const temp = work[rank]!;
        work[rank] = work[pivot]!;
        work[pivot] = temp;
        const pivotValue = work[rank]?.[col] ?? 0;
        const pivotInverse = inverse(pivotValue);
        for (let row = rank + 1; row < rows; row += 1) {
            const factor = mulMod(work[row]?.[col] ?? 0, pivotInverse);
            if (factor === 0) {
                continue;
            }
            for (let c = col; c < rows; c += 1) {
                work[row]![c] = mod((work[row]?.[c] ?? 0) - mulMod(factor, work[rank]?.[c] ?? 0));
            }
        }
        rank += 1;
    }

    return { nu: Math.floor(rank / 2), rank, weights, y };
}

const DEFAULT_MATRIX: number[][] = [
    [1, 0, 0, 1, 1, 1],
    [0, 1, 1, 0, 1, 0],
    [1, 1, 0, 1, 0, 1],
];
const DEFAULT_PAIRS = 3;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][]; pairs?: number; seed?: number } | null) ?? {};
    const matrix = Array.isArray(task.matrix) && task.matrix.length > 0 ? task.matrix : DEFAULT_MATRIX;
    const columns = matrix[0]?.length ?? 0;
    const pairs = Math.min(
        typeof task.pairs === "number" ? Math.max(0, Math.floor(task.pairs)) : DEFAULT_PAIRS,
        Math.floor(columns / 2),
    );
    const seed = typeof task.seed === "number" ? task.seed : 12345;
    const result = maxParitySize(matrix, pairs, seed);
    const rows = matrix.length;
    let step = 0;

    const matrixCells = (states: Map<string, EntityState> = new Map()): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < Math.max(columns, 1); col += 1) {
                const value = matrix[row]?.[col] ?? 0;
                cells.push({
                    id: `a-${row}-${col}`,
                    type: "cell" as const,
                    label: String(value),
                    value,
                    state: states.get(`a-${row}-${col}`) ?? "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, pair: Math.floor(col / 2), matrix: "A" },
                });
            }
        }
        return cells;
    };

    const yCells = (y: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < rows; col += 1) {
                const value = y[row]?.[col] ?? 0;
                cells.push({
                    id: `y-${row}-${col}`,
                    type: "cell" as const,
                    label: String(value),
                    value,
                    state: states.get(`y-${row}-${col}`) ?? "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, matrix: "Y" },
                });
            }
        }
        return cells;
    };

    const frame = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "matrix",
        meta: {
            pairs,
            rows,
            weights: result.weights,
            rank: result.rank,
            nu: result.nu,
            ...extra,
        },
    });

    // Line 0: input matrix.
    yield frame(matrixCells(), `Read a ${rows}×${columns} matrix A with ${pairs} column pairs.`, 0);
    step += 1;

    // Line 1: random weights.
    const weightStates = new Map<string, EntityState>();
    for (let k = 0; k < pairs; k += 1) {
        weightStates.set(`a-0-${2 * k}`, "comparing");
        weightStates.set(`a-0-${2 * k + 1}`, "comparing");
    }
    yield frame(
        matrixCells(weightStates),
        `Random weights x = [${result.weights.join(", ")}] chosen deterministically from seed ${seed}.`,
        1,
    );
    step += 1;

    // Line 2: zero matrix.
    const zeroMatrix = Array.from({ length: rows }, () => new Array<number>(rows).fill(0));
    yield frame(yCells(zeroMatrix), `Initialize Y as a zero ${rows}×${rows} matrix.`, 2);
    step += 1;

    // Line 3: fold in one pair at a time.
    const partial = Array.from({ length: rows }, () => new Array<number>(rows).fill(0));
    for (let k = 0; k < pairs; k += 1) {
        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < rows; j += 1) {
                const a = matrix[i]?.[2 * k] ?? 0;
                const b = matrix[i]?.[2 * k + 1] ?? 0;
                const c = matrix[j]?.[2 * k] ?? 0;
                const d = matrix[j]?.[2 * k + 1] ?? 0;
                partial[i]![j] = mod(
                    (partial[i]?.[j] ?? 0) + mulMod(result.weights[k] ?? 0, mod(a * d - b * c)),
                );
            }
        }
        const states = new Map<string, EntityState>();
        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < rows; j += 1) {
                states.set(`y-${i}-${j}`, "comparing");
            }
        }
        yield frame(
            yCells(partial, states),
            `Pair ${k}: add x·(a·bᵀ − b·aᵀ) to Y; it stays skew-symmetric.`,
            3,
        );
        step += 1;
    }

    // Line 4: elimination, recording one pivot frame per independent column.
    const work = result.y.map((row) => [...row]);
    let rank = 0;
    for (let col = 0; col < rows; col += 1) {
        let pivot = -1;
        for (let row = rank; row < rows; row += 1) {
            if ((work[row]?.[col] ?? 0) !== 0) {
                pivot = row;
                break;
            }
        }
        if (pivot === -1) {
            continue;
        }
        const temp = work[rank]!;
        work[rank] = work[pivot]!;
        work[pivot] = temp;
        const pivotInverse = inverse(work[rank]?.[col] ?? 0);
        for (let row = rank + 1; row < rows; row += 1) {
            const factor = mulMod(work[row]?.[col] ?? 0, pivotInverse);
            if (factor === 0) {
                continue;
            }
            for (let c = col; c < rows; c += 1) {
                work[row]![c] = mod((work[row]?.[c] ?? 0) - mulMod(factor, work[rank]?.[c] ?? 0));
            }
        }
        const states = new Map<string, EntityState>();
        for (let row = 0; row < rank; row += 1) {
            for (let c = 0; c < rows; c += 1) {
                states.set(`y-${row}-${c}`, "active");
            }
        }
        states.set(`y-${rank}-${col}`, "pivot");
        yield frame(
            yCells(work, states),
            `Pivot ${rank + 1} at (${rank}, ${col}); eliminate that column below the pivot.`,
            4,
        );
        step += 1;
        rank += 1;
    }

    // Line 5: rank.
    const rankStates = new Map<string, EntityState>();
    for (let row = 0; row < rank; row += 1) {
        rankStates.set(`y-${row}-${row}`, "sorted");
    }
    yield frame(yCells(work, rankStates), `Elimination found rank(Y) = ${result.rank}.`, 5);
    step += 1;

    // Line 6: answer.
    yield frame(
        yCells(result.y),
        `Done: maximum parity set size is rank / 2 = ${result.nu} pair(s).`,
        6,
        { evenRank: result.rank % 2 === 0 },
    );
}

/** The Linear Matroid Parity module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Independence of paired columns is captured by one skew-symmetric matrix. Random weights make the determinant-like rank reveal, with high probability, the largest number of pairs that can be chosen independently.",
        invariants: [
            "Y = A·D·Aᵀ is skew-symmetric, so Yᵀ = −Y and every diagonal entry is zero.",
            "The rank of a skew-symmetric matrix over a field of odd characteristic is even.",
            "rank(Y) / 2 is at most the number of pairs m.",
        ],
        correctness:
            "Lovász' matroid parity theorem states that the maximum parity-set size equals half the rank of Y when the weights are algebraically independent. Working over a large prime with random nonzero weights makes a false rank value occur with probability at most r/p by the Schwartz-Zippel lemma, so one run is already reliable and a few runs are overwhelming.",
        complexityRationale:
            "Building Y costs r²m field multiplications. Gaussian elimination on an r×r matrix costs O(r³). Space is the r×r matrix Y plus the input A.",
        uses: [
            "Maximum matching as a special case",
            "Electrical network and rigidity matroid problems",
            "Randomized algorithms for combinatorial optimization",
        ],
        references: [
            "Lovász, Selecting independent vertices from graphs and matroid parity, Linear Algebra and its Applications (1980)",
            "Cheung, Lau, and Leung, Algebraic algorithms for linear matroid parity problems, ACM Transactions on Algorithms (2014)",
        ],
        workedExample:
            "Take A = I₄ with pairs (col0, col1) and (col2, col3). Both pairs together have rank 4, so the answer is 2. With weights x1 and x2, Y is block diagonal with blocks [[0, x1], [−x1, 0]] and [[0, x2], [−x2, 0]]. For nonzero weights its rank is 4, and rank / 2 = 2.",
    },
    id: "linear-matroid-parity",
    name: "Linear Matroid Parity",
    category: "flow",
    complexity: { time: "O(r²m + r³)", space: "O(r²)" },
    defaultInput: { matrix: DEFAULT_MATRIX, pairs: DEFAULT_PAIRS, seed: 12345 },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the r×2m matrix A and the m column pairs",
        "draw a nonzero random weight x_i for each pair",
        "initialize the r×r skew-symmetric matrix Y to zero",
        "for each pair i: Y ← Y + x_i (a_i b_iᵀ − b_i a_iᵀ)",
        "run Gaussian elimination on Y, counting independent pivots",
        "let rank be the number of pivots found",
        "done: the maximum parity set has rank / 2 pairs",
    ],
};

export default module;
