/**
 * wiedemann-algorithm.ts - Solving A·x = b with a Krylov sequence.
 *
 * Wiedemann's method never touches the matrix entries directly except through
 * matrix-vector products. It builds the scalar sequence s_i = uᵀAⁱb, finds its
 * minimal polynomial with Berlekamp-Massey, and turns that polynomial into a
 * solution vector by combining the Krylov vectors Aⁱb.
 *
 *   Time:  O(n) matrix-vector products plus O(n²) for Berlekamp-Massey
 *   Space: O(n²) for the stored vectors
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function mod(value: number, p: number): number {
    const r = value % p;
    return r < 0 ? r + p : r;
}

/** Modular inverse by the extended Euclidean algorithm. */
function inverse(value: number, p: number): number {
    let a = mod(value, p);
    let b = p;
    let x0 = 1;
    let x1 = 0;
    while (b !== 0) {
        const q = Math.floor(a / b);
        const nextA = a - q * b;
        a = b;
        b = nextA;
        const nextX = x0 - q * x1;
        x0 = x1;
        x1 = nextX;
    }
    return mod(x0, p);
}

function matVec(matrix: number[][], vector: number[], p: number): number[] {
    return matrix.map((row) =>
        row.reduce((sum, entry, j) => mod(sum + entry * (vector[j] ?? 0), p), 0),
    );
}

function dot(left: number[], right: number[], p: number): number {
    return left.reduce((sum, value, i) => mod(sum + value * (right[i] ?? 0), p), 0);
}

interface BMStep {
    n: number;
    discrepancy: number;
    L: number;
}

/** Berlekamp-Massey over GF(p), returning the connection polynomial and a trace. */
function berlekampMassey(sequence: number[], p: number): { C: number[]; L: number; trace: BMStep[] } {
    let C = [1];
    let B = [1];
    let L = 0;
    let m = 1;
    let b = 1;
    const trace: BMStep[] = [];
    for (let n = 0; n < sequence.length; n += 1) {
        let d = sequence[n] ?? 0;
        for (let i = 1; i <= L; i += 1) {
            d = mod(d + (C[i] ?? 0) * (sequence[n - i] ?? 0), p);
        }
        if (d === 0) {
            m += 1;
        } else {
            const T = C.slice();
            const coef = mod(d * inverse(b, p), p);
            while (C.length < B.length + m) C.push(0);
            for (let i = 0; i < B.length; i += 1) {
                C[i + m] = mod((C[i + m] ?? 0) - coef * (B[i] ?? 0), p);
            }
            if (2 * L <= n) {
                L = n + 1 - L;
                B = T;
                b = d;
                m = 1;
            } else {
                m += 1;
            }
        }
        trace.push({ n, discrepancy: d, L });
    }
    return { C: C.slice(0, L + 1), L, trace };
}

function bar(id: string, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "bar" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { value },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][]; b?: number[]; p?: number } | null) ?? {};
    const p = Math.max(2, Math.min(65521, Math.trunc(typeof task.p === "number" && Number.isFinite(task.p) ? task.p : 101)));
    const rawMatrix = Array.isArray(task.matrix) && task.matrix.length > 0 ? task.matrix : [[2, 1, 0], [1, 3, 1], [0, 1, 2]];
    const n = Math.min(6, rawMatrix.length);
    const matrix: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => mod(Number(rawMatrix[i]?.[j] ?? 0), p)),
    );
    const rawB = Array.isArray(task.b) ? task.b : [1, 2, 3];
    const b = Array.from({ length: n }, (_, i) => mod(Number(rawB[i] ?? 0), p));
    let sequence: number[] = [];
    let C: number[] = [1];
    let L = 0;
    let trace: BMStep[] = [];
    let krylov: number[][] = [];
    let x: number[] = new Array<number>(n).fill(0);
    let check: number[] = new Array<number>(n).fill(0);
    let verified = false;
    let nonzero = false;
    let constant = 1;
    let attempts = 0;

    // A projection vector that is orthogonal to part of the Krylov space gives
    // a sequence whose minimal polynomial is too short, so try fixed vectors
    // in order until the reconstructed solution checks out.
    for (let attempt = 0; attempt < 5; attempt += 1) {
        attempts = attempt + 1;
        const u = Array.from({ length: n }, (_, i) => mod((i + 1) * (attempt + 1), p));

        sequence = [];
        let vector = b.slice();
        for (let i = 0; i < 2 * n; i += 1) {
            sequence.push(dot(u, vector, p));
            vector = matVec(matrix, vector, p);
        }

        const bm = berlekampMassey(sequence, p);
        C = bm.C;
        L = bm.L;
        trace = bm.trace;
        constant = C[L] ?? 0;
        nonzero = constant !== 0;

        krylov = [];
        let krylovVector = b.slice();
        for (let i = 0; i < L; i += 1) {
            krylov.push(krylovVector);
            krylovVector = matVec(matrix, krylovVector, p);
        }

        x = new Array<number>(n).fill(0);
        if (nonzero) {
            const scale = inverse(constant, p);
            for (let i = 0; i < n; i += 1) {
                let sum = 0;
                for (let j = 0; j < L; j += 1) {
                    sum = mod(sum + (C[L - 1 - j] ?? 0) * (krylov[j]?.[i] ?? 0), p);
                }
                x[i] = mod(-scale * sum, p);
            }
        }

        check = matVec(matrix, x, p);
        verified = check.every((value, i) => value === (b[i] ?? 0));
        if (verified) {
            break;
        }
    }

    let step = 0;
    let knownSequence = 0;
    const frame = (
        codeLineNumber: number,
        description: string,
        meta: VisualFrame["meta"] = {},
        showX = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < knownSequence; i += 1) {
            entities.push(bar(`seq-${i}`, `${sequence[i]}`, sequence[i] ?? 0, i === knownSequence - 1 ? "active" : "sorted"));
        }
        if (showX) {
            for (let i = 0; i < n; i += 1) {
                entities.push(bar(`x-${i}`, `${x[i]}`, x[i] ?? 0, i === n - 1 ? "active" : "sorted"));
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                modulus: p,
                length: L,
                verified,
                ...meta,
            },
        };
    };

    for (let i = 0; i < sequence.length; i += 1) {
        knownSequence = i + 1;
        yield frame(0, `Krylov step ${i}: s_${i} = uᵀA^${i}b = ${sequence[i]}.`);
        step += 1;
    }

    for (const entry of trace) {
        yield frame(
            1,
            `Berlekamp-Massey at index ${entry.n}: discrepancy ${entry.discrepancy}, current length ${entry.L}.`,
            { index: entry.n, discrepancy: entry.discrepancy },
        );
        step += 1;
    }

    yield frame(
        2,
        nonzero
            ? `The connection polynomial has degree ${L} and constant term ${constant}, which is invertible.`
            : `The connection polynomial has a zero constant term, so this sequence cannot be inverted.`,
        { polynomial: C as MetaValue },
    );
    step += 1;

    for (let i = 0; i < L; i += 1) {
        yield frame(3, `Krylov vector ${i} = A^${i}b = [${(krylov[i] ?? []).join(", ")}].`, { vector: i });
        step += 1;
    }

    yield frame(
        4,
        `Combine the Krylov vectors with the coefficients of the connection polynomial.`,
        { combination: krylov.map((_, j) => C[L - 1 - j] ?? 0) as MetaValue },
        true,
    );
    step += 1;

    yield frame(5, `Scale by the inverse of ${constant}, giving x = [${x.join(", ")}].`, {}, true);
    step += 1;

    yield frame(
        6,
        `Check A·x = [${check.join(", ")}] against b = [${b.join(", ")}]: ${verified ? "verified" : "failed"}.`,
        { check: check as MetaValue },
        true,
    );
    step += 1;

    yield frame(
        7,
        `Done: x = [${x.join(", ")}].`,
        { x: x as MetaValue, attempts, result: verified ? "solved" : "unresolved" },
        true,
    );
}

const module: AlgorithmModule = {
    id: "wiedemann-algorithm",
    name: "Wiedemann's Linear Solver",
    category: "math",
    complexity: { time: "O(n · matvec + n²)", space: "O(n²)" },
    defaultInput: { matrix: [[2, 1, 0], [1, 3, 1], [0, 1, 2]], b: [1, 2, 3], p: 101 },
    visualType: "array",
    run,
    pseudocode: [
        "choose u and build the Krylov sequence s_i = uᵀAⁱb",
        "run Berlekamp-Massey on s to get the connection polynomial",
        "check that its constant term is nonzero",
        "rebuild the vectors Aⁱb for i = 0..L-1",
        "form the combination x = -(A^{L-1}b + C[1]A^{L-2}b + ...)",
        "scale x by the inverse of the constant term",
        "verify A·x = b",
        "done: report x and the verification result",
    ],
    education: {
        intuition:
            "Krylov methods treat a matrix as an operator that can only multiply vectors. Projecting Aⁱb onto a fixed vector u turns the matrix into a scalar recurrence, and Berlekamp-Massey recovers the recurrence's minimal polynomial from a short prefix. That polynomial annihilates b under A, so rearranging it isolates b as A times an explicit combination of Krylov vectors: that combination is the solution.",
        invariants: [
            "Every scalar s_i equals uᵀ(Aⁱb), so the sequence is determined by the matrix and the two vectors.",
            "The connection polynomial satisfies s_i + C[1]s_{i-1} + ... + C[L]s_{i-L} = 0 for all later i.",
            "If the constant term is invertible, the constructed x satisfies A·x = b exactly over the field.",
        ],
        correctness:
            "The minimal polynomial f of the sequence divides the minimal polynomial of A on the Krylov space of b. Since f(A)b = 0 and its constant term is nonzero, solving for b gives b = A·x with x = -(1/C[L])·sum_j C[L-1-j] A^j b. The final matrix-vector product is an independent check that catches a degenerate projection u, which is the only probabilistic step.",
        complexityRationale:
            "Building 2n scalars costs 2n matrix-vector products, each O(nnz) for a sparse matrix or O(n²) dense. Berlekamp-Massey is O(n²) field operations. Storing the Krylov vectors costs O(n²) entries, which dominates the memory.",
        uses: [
            "Solving sparse linear systems over finite fields in factoring algorithms",
            "Computing determinants and minimal polynomials of sparse matrices",
            "A black-box linear algebra primitive in index-calculus methods",
        ],
        references: [
            "Wiedemann, Solving Sparse Linear Equations over Finite Fields, IEEE Transactions on Information Theory, 1986",
            "Kaltofen and Saunders, On Wiedemann's Method of Solving Sparse Linear Systems, AAECC, 1991",
        ],
        workedExample:
            "For A = [[2,1,0],[1,3,1],[0,1,2]], b = [1,2,3], p = 101, and u = [1,1,1], the first six scalars determine a degree-3 connection polynomial. Combining A⁰b, A¹b, and A²b with its coefficients and scaling yields x, and A·x reproduces [1,2,3] mod 101.",
    },
};

export default module;
