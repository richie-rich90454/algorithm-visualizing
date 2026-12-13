/**
 * circulant-matrix-diagonalization.ts - Diagonalize a circulant matrix with the
 * discrete Fourier transform.
 *
 * A circulant matrix is determined by its first row c: entry (i, j) is
 * c[(j - i) mod n]. Every shift of the coordinates is a symmetry, so the
 * Fourier vectors v_k[j] = omega^(j k), with omega = exp(2 pi i k / n), are
 * eigenvectors and the eigenvalues are the DFT of c:
 *
 *   lambda_k = sum_j c_j omega^(j k).
 *
 *   Time:  O(n^2)
 *   Space: O(n^2) for the matrix
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

function polar(angle: number): Complex {
    return { re: Math.cos(angle), im: Math.sin(angle) };
}

function scale(value: Complex, factor: number): Complex {
    return { re: value.re * factor, im: value.im * factor };
}

function add(a: Complex, b: Complex): Complex {
    return { re: a.re + b.re, im: a.im + b.im };
}

function magnitude(value: Complex): number {
    return Math.hypot(value.re, value.im);
}

function format(value: Complex): string {
    const re = value.re.toFixed(2);
    const im = Math.abs(value.im).toFixed(2);
    return value.im < 0 ? `${re}-${im}i` : `${re}+${im}i`;
}

function cell(row: number, col: number, label: string, value: number, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { row?: number[] } | null) ?? {};
    const raw = Array.isArray(task.row) && task.row.length >= 2 ? task.row : [4, 1, 0, 1];
    const row = raw.slice(0, 6).map((value) => (Number.isFinite(value) ? Number(value) : 0));
    const n = row.length;
    const matrix: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => row[(((j - i) % n) + n) % n] as number),
    );
    const theta = (k: number): number => (2 * Math.PI * k) / n;

    let step = 0;
    let k = 0;
    let j = -1;
    let omega: Complex = { re: 1, im: 0 };
    let lambda: Complex = { re: 0, im: 0 };
    let vector: Complex[] = [];
    const eigenvalues: Complex[] = [];

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        row.forEach((value, index) => entities.push(cell(0, index, `${value}`, value, "highlight")));
        for (let i = 0; i < n; i += 1) {
            for (let col = 0; col < n; col += 1) {
                const value = matrix[i]?.[col] ?? 0;
                entities.push(cell(i + 1, col, `${value}`, value, col === j ? "comparing" : "idle"));
            }
        }
        vector.forEach((value, index) =>
            entities.push(cell(n + 1, index, format(value), value.re, index === j ? "active" : "idle")),
        );
        entities.push(cell(n + 2, 0, `lambda=${format(lambda)}`, lambda.re, "highlight"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                n,
                row: row.slice(),
                k,
                j,
                omega: { ...omega },
                lambda: { ...lambda },
                eigenvalues: eigenvalues.map((value) => ({ ...value })),
                ...meta,
            },
        };
    };

    yield frame(`Diagonalize the circulant matrix built from the row (${row.join(", ")}).`, 0);
    step += 1;

    j = -1;
    yield frame("Shift the first row right by one for each matrix row.", 1);
    step += 1;

    for (k = 0; k < n; k += 1) {
        const angle = theta(k);
        omega = polar(angle);
        j = -1;
        vector = [];
        yield frame(`Frequency k = ${k}: the root of unity is omega = ${format(omega)}.`, 2);
        step += 1;

        lambda = { re: 0, im: 0 };
        for (j = 0; j < n; j += 1) {
            const term = scale(polar(angle * j), row[j] ?? 0);
            lambda = add(lambda, term);
            yield frame(
                `Add c_${j} * omega^(${j}*${k}) = ${format(term)}; the running eigenvalue is ${format(lambda)}.`,
                3,
            );
            step += 1;
        }

        vector = Array.from({ length: n }, (_, index) => polar(angle * index));
        j = -1;
        yield frame(`The eigenvector is v = (${vector.map(format).join(", ")}).`, 4);
        step += 1;

        let residual = 0;
        for (let i = 0; i < n; i += 1) {
            let left: Complex = { re: 0, im: 0 };
            for (let col = 0; col < n; col += 1) {
                left = add(left, scale(vector[col] as Complex, matrix[i]?.[col] ?? 0));
            }
            const right = add(scale(vector[i] as Complex, lambda.re), {
                re: -lambda.im * (vector[i] as Complex).im,
                im: lambda.im * (vector[i] as Complex).re,
            });
            residual = Math.max(residual, magnitude(add(left, scale(right, -1))));
        }
        eigenvalues.push({ ...lambda });
        yield frame(
            `Check A v against lambda v: the largest difference is ${residual.toExponential(2)}.`,
            5,
            { residual },
        );
        step += 1;
    }

    const trace = n * (row[0] ?? 0);
    yield frame(
        `Done: eigenvalues (${eigenvalues.map(format).join(", ")}) have sum ${format(
            eigenvalues.reduce(add, { re: 0, im: 0 }),
        )} = trace ${trace}.`,
        6,
        { trace },
    );
}

const module: AlgorithmModule = {
    id: "circulant-matrix-diagonalization",
    name: "Circulant Matrix Diagonalization",
    category: "math",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { row: [4, 1, 0, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the first row c of the circulant matrix",
        "build the matrix so that row i is c shifted right by i",
        "for each frequency k, form the root of unity omega = e^(2 pi i k / n)",
        "accumulate lambda_k = sum_j c_j omega^(j k)",
        "the matching eigenvector is v_k = (1, omega, omega^2, ..., omega^(n-1))",
        "check that A v_k equals lambda_k v_k",
        "done: the eigenvalues are the discrete Fourier transform of the first row",
    ],
    education: {
        intuition:
            "A circulant matrix treats every row the same way, only shifted. That symmetry means shifting the input coordinates commutes with multiplying by the matrix. The Fourier modes are exactly the vectors that shift into a scalar multiple of themselves, so they must be eigenvectors, and the scalar is read off by transforming the first row.",
        invariants: [
            "The matrix is constant along each cyclic diagonal, so entry (i, j) depends only on (j - i) mod n.",
            "The eigenvector v_k has entries omega^(j k), and shifting it by one multiplies it by omega^k.",
            "The sum of the eigenvalues equals the trace, which is n times c_0.",
        ],
        correctness:
            "For any vector x, (A x)_i = sum_j c[(j - i) mod n] x_j. Substituting x_j = omega^(j k) and reindexing gives (A v_k)_i = omega^(i k) sum_t c[t] omega^(t k) = lambda_k v_k[i], which proves the eigenpair. Since the n Fourier vectors are linearly independent, they form a complete eigenbasis and the diagonalization is exact.",
        complexityRationale:
            "There are n frequencies, and each eigenvalue sums n terms, so O(n^2) arithmetic operations; building and storing the matrix is also O(n^2). A fast Fourier transform would reduce the eigenvalue computation to O(n log n), but the direct sum keeps the correspondence visible.",
        uses: [
            "Cyclic convolution and filtering in signal processing",
            "Solving linear recurrences and difference equations",
            "Analyzing translation-invariant couplings in physics and imaging",
        ],
        references: [
            "Davis, Circulant Matrices, Wiley, 1979",
            "Golub and Van Loan, Matrix Computations, 4th edition, Johns Hopkins University Press",
            "Gray, Toeplitz and Circulant Matrices: A Review, Foundations and Trends in Communications and Information Theory, 2006",
        ],
        workedExample:
            "For the row (4, 1, 0, 1) the matrix is symmetric with rows (4, 1, 0, 1), (1, 4, 1, 0), (0, 1, 4, 1), (1, 0, 1, 4). The DFT gives eigenvalues 6, 4, 2, 4, whose sum 16 equals the trace 4 + 4 + 4 + 4.",
    },
};

export default module;
