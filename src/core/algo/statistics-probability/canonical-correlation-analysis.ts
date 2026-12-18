/**
 * canonical-correlation-analysis.ts - Canonical Correlation Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Canonical correlation analysis finds the linear combinations of two data
 * blocks X and Y that are most correlated with each other. Center both blocks,
 * form the covariances Sxx, Syy, and Sxy, then whiten each block with a
 * Cholesky factor. The singular values of the whitened cross matrix are the
 * canonical correlations; its singular vectors, mapped back through the
 * triangular factors, are the weight vectors. Deflating the largest pair and
 * repeating extracts the next-most correlated directions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n p q + p^3 + q^3) for n rows and blocks of width p and q
 *   Space: O(n (p + q) + p q) for the centered data and covariances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The cells show the current whitened cross matrix M.
 *   - Cells are revealed row by row as the covariances are completed.
 *   - Metadata records the canonical correlations and the weight vectors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Center every column of a data matrix. */
function center(matrix: number[][]): number[][] {
    const columns = matrix[0]?.length ?? 0;
    const means = Array.from({ length: columns }, (_unused, column) => {
        let total = 0;
        for (const row of matrix) {
            total += row[column] ?? 0;
        }
        return matrix.length === 0 ? 0 : total / matrix.length;
    });
    return matrix.map((row) => row.map((value, column) => value - (means[column] ?? 0)));
}

/** Covariance matrix of two column-aligned centered blocks. */
function covariance(left: number[][], right: number[][]): number[][] {
    const rows = Math.min(left.length, right.length);
    const p = left[0]?.length ?? 0;
    const q = right[0]?.length ?? 0;
    const result = Array.from({ length: p }, () => new Array(q).fill(0));
    const denominator = Math.max(1, rows - 1);
    for (let t = 0; t < rows; t += 1) {
        for (let i = 0; i < p; i += 1) {
            for (let j = 0; j < q; j += 1) {
                result[i]![j] = result[i]![j]! + (left[t]![i] ?? 0) * (right[t]![j] ?? 0);
            }
        }
    }
    return result.map((row) => row.map((value) => value / denominator));
}

/** Lower-triangular Cholesky factor of a symmetric positive definite matrix. */
function cholesky(matrix: number[][]): number[][] {
    const n = matrix.length;
    const lower = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j <= i; j += 1) {
            let total = matrix[i]![j] ?? 0;
            for (let k = 0; k < j; k += 1) {
                total -= lower[i]![k]! * lower[j]![k]!;
            }
            if (i === j) {
                lower[i]![j] = Math.sqrt(Math.max(total, 1e-10));
            } else {
                lower[i]![j] = total / lower[j]![j]!;
            }
        }
    }
    return lower;
}

/** Solve L y = b for lower-triangular L. */
function forwardSubstitution(lower: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const y = new Array(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        let total = rhs[i] ?? 0;
        for (let j = 0; j < i; j += 1) {
            total -= lower[i]![j]! * y[j]!;
        }
        y[i] = total / lower[i]![i]!;
    }
    return y;
}

/** Solve L^T x = b for lower-triangular L. */
function backSubstitution(lower: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i -= 1) {
        let total = rhs[i] ?? 0;
        for (let j = i + 1; j < n; j += 1) {
            total -= lower[j]![i]! * x[j]!;
        }
        x[i] = total / lower[i]![i]!;
    }
    return x;
}

/** One-sided Jacobi SVD for a small dense matrix. */
function jacobiSvd(matrix: number[][]): { u: number[][]; s: number[]; v: number[][] } {
    const rows = matrix.length;
    const columns = matrix[0]?.length ?? 0;
    const u = matrix.map((row) => [...row]);
    const v: number[][] = Array.from({ length: columns }, (_unused, i) =>
        Array.from({ length: columns }, (_unused2, j) => (i === j ? 1 : 0)),
    );
    for (let sweep = 0; sweep < 60; sweep += 1) {
        let rotated = false;
        for (let i = 0; i < columns; i += 1) {
            for (let j = i + 1; j < columns; j += 1) {
                let alpha = 0;
                let beta = 0;
                let gamma = 0;
                for (let k = 0; k < rows; k += 1) {
                    const a = u[k]![i]!;
                    const b = u[k]![j]!;
                    alpha += a * a;
                    beta += b * b;
                    gamma += a * b;
                }
                if (
                    Math.abs(gamma) <= 1e-12 * Math.sqrt(alpha * beta) ||
                    alpha === 0 ||
                    beta === 0
                ) {
                    continue;
                }
                rotated = true;
                const zeta = (beta - alpha) / (2 * gamma);
                const t =
                    zeta === 0
                        ? 1
                        : Math.sign(zeta) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
                const c = 1 / Math.sqrt(1 + t * t);
                const s = c * t;
                for (let k = 0; k < rows; k += 1) {
                    const a = u[k]![i]!;
                    const b = u[k]![j]!;
                    u[k]![i] = c * a - s * b;
                    u[k]![j] = s * a + c * b;
                }
                for (let k = 0; k < columns; k += 1) {
                    const a = v[k]![i]!;
                    const b = v[k]![j]!;
                    v[k]![i] = c * a - s * b;
                    v[k]![j] = s * a + c * b;
                }
            }
        }
        if (!rotated) {
            break;
        }
    }
    const singular: number[] = [];
    for (let j = 0; j < columns; j += 1) {
        let norm = 0;
        for (let i = 0; i < rows; i += 1) {
            norm += u[i]![j]! * u[i]![j]!;
        }
        singular.push(Math.sqrt(norm));
    }
    const order = singular
        .map((_value, index) => index)
        .sort((a, b) => singular[b]! - singular[a]!);
    return {
        u: Array.from({ length: rows }, (_unused, row) =>
            order.map((column) => {
                const norm = singular[column]!;
                return norm > 1e-12 ? u[row]![column]! / norm : 0;
            }),
        ),
        s: order.map((column) => singular[column]!),
        v: Array.from({ length: columns }, (_unused, row) =>
            order.map((column) => v[row]![column]!),
        ),
    };
}

function makeCells(m: number[][] | null): VisualEntity[] {
    const rows = m?.length ?? 2;
    const columns = m?.[0]?.length ?? 2;
    const entities: VisualEntity[] = [];
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < columns; j += 1) {
            const value = m?.[i]?.[j];
            const state: EntityState = value === undefined ? "idle" : "comparing";
            entities.push({
                id: `m-${i}-${j}`,
                type: "cell",
                label: value === undefined ? "?" : value.toFixed(3),
                value: value ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, known: value !== undefined },
            });
        }
    }
    return entities;
}

/** Canonical correlation analysis for two small data blocks. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number[][]; y?: number[][]; components?: number } | null) ?? {};
    const rawX: number[][] = task.x ?? [
        [1, 2],
        [2, 1],
        [3, 3],
        [4, 3],
        [5, 5],
        [6, 4],
        [7, 6],
        [8, 7],
    ];
    const rawY: number[][] = task.y ?? [
        [2, 1],
        [1, 2],
        [2, 4],
        [3, 3],
        [5, 4],
        [5, 6],
        [6, 7],
        [8, 7],
    ];
    const rows = Math.max(2, Math.min(rawX.length, rawY.length, 500));
    if (rawX.length === 0 || rawY.length === 0) {
        yield {
            stepNumber: 0,
            entities: makeCells(null),
            edges: [],
            description:
                "One of the data blocks is empty, so no canonical correlation can be computed.",
            codeLineNumber: 0,
            layout: "matrix",
            meta: { rows: 0, p: 0, q: 0, components: 0 },
        };
        return;
    }
    const x = center(rawX.slice(0, rows).map((row) => row.slice(0, 12)));
    const y = center(rawY.slice(0, rows).map((row) => row.slice(0, 12)));
    const p = x[0]?.length ?? 1;
    const q = y[0]?.length ?? 1;
    const components = Math.max(1, Math.min(task.components ?? 2, Math.min(p, q)));

    let m: number[][] | null = null;
    const correlations: number[] = [];
    const weightsX: number[][] = [];
    const weightsY: number[][] = [];
    let stepNumber = 0;

    yield {
        stepNumber: stepNumber++,
        entities: makeCells(null),
        edges: [],
        description: `Centered ${rows} rows of a ${p}-column X block and a ${q}-column Y block.`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { rows, p, q, components },
    };

    const sxx = covariance(x, x);
    const syy = covariance(y, y);
    yield {
        stepNumber: stepNumber++,
        entities: makeCells(null),
        edges: [],
        description: `Formed the within-block covariances Sxx (${p}x${p}) and Syy (${q}x${q}).`,
        codeLineNumber: 1,
        layout: "matrix",
        meta: {
            sxx: sxx.map((row) => row.map((value) => Number(value.toFixed(6)))),
            syy: syy.map((row) => row.map((value) => Number(value.toFixed(6)))),
        },
    };

    const sxy = covariance(x, y);
    yield {
        stepNumber: stepNumber++,
        entities: makeCells(null),
        edges: [],
        description: `Formed the cross covariance Sxy (${p}x${q}).`,
        codeLineNumber: 2,
        layout: "matrix",
        meta: { sxy: sxy.map((row) => row.map((value) => Number(value.toFixed(6)))) },
    };

    const lx = cholesky(sxx);
    const ly = cholesky(syy);
    yield {
        stepNumber: stepNumber++,
        entities: makeCells(null),
        edges: [],
        description: `Cholesky factors: Sxx = Lx Lx^T and Syy = Ly Ly^T.`,
        codeLineNumber: 3,
        layout: "matrix",
        meta: {
            lx: lx.map((row) => row.map((value) => Number(value.toFixed(6)))),
            ly: ly.map((row) => row.map((value) => Number(value.toFixed(6)))),
        },
    };

    const left: number[][] = Array.from({ length: p }, () => new Array(q).fill(0));
    for (let column = 0; column < q; column += 1) {
        const solved = forwardSubstitution(
            lx,
            sxy.map((row) => row[column] ?? 0),
        );
        for (let row = 0; row < p; row += 1) {
            left[row]![column] = solved[row]!;
        }
    }
    m = left.map((row) => forwardSubstitution(ly, row));
    yield {
        stepNumber: stepNumber++,
        entities: makeCells(m),
        edges: [],
        description: `Whitened the cross covariance into M = Lx^-1 Sxy Ly^-T.`,
        codeLineNumber: 4,
        layout: "matrix",
        meta: { m: m.map((row) => row.map((value) => Number(value.toFixed(6)))) },
    };

    for (let component = 1; component <= components; component += 1) {
        const current: number[][] = m ?? [];
        const svd = jacobiSvd(current);
        const sigma = Math.max(0, Math.min(1, svd.s[0] ?? 0));
        const u = svd.u.map((row) => row[0] ?? 0);
        const v = svd.v.map((row) => row[0] ?? 0);
        yield {
            stepNumber: stepNumber++,
            entities: makeCells(current),
            edges: [],
            description: `Component ${component}: largest singular triple has singular value ${sigma.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "matrix",
            meta: {
                component,
                sigma: Number(sigma.toFixed(6)),
                u: u.map((value) => Number(value.toFixed(6))),
                v: v.map((value) => Number(value.toFixed(6))),
            },
        };

        correlations.push(sigma);
        yield {
            stepNumber: stepNumber++,
            entities: makeCells(current),
            edges: [],
            description: `Canonical correlation ${component} is ${sigma.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "matrix",
            meta: {
                component,
                correlations: correlations.map((value) => Number(value.toFixed(6))),
            },
        };

        const a = backSubstitution(lx, u);
        const b = backSubstitution(ly, v);
        weightsX.push(a);
        weightsY.push(b);
        yield {
            stepNumber: stepNumber++,
            entities: makeCells(current),
            edges: [],
            description: `Mapped the singular vectors back to weights X (${a.map((value) => value.toFixed(3)).join(", ")}) and Y (${b.map((value) => value.toFixed(3)).join(", ")}).`,
            codeLineNumber: 7,
            layout: "matrix",
            meta: {
                component,
                weightsX: a.map((value) => Number(value.toFixed(6))),
                weightsY: b.map((value) => Number(value.toFixed(6))),
            },
        };

        if (component < components) {
            m = current.map((row, i) =>
                row.map((value, j) => value - sigma * (u[i] ?? 0) * (v[j] ?? 0)),
            );
            yield {
                stepNumber: stepNumber++,
                entities: makeCells(m),
                edges: [],
                description: `Deflated the leading pair to expose the next canonical direction.`,
                codeLineNumber: 8,
                layout: "matrix",
                meta: {
                    component,
                    m: m.map((row) => row.map((value) => Number(value.toFixed(6)))),
                },
            };
        }
    }

    yield {
        stepNumber,
        entities: makeCells(m),
        edges: [],
        description: `Done: canonical correlations [${correlations.map((value) => value.toFixed(4)).join(", ")}].`,
        codeLineNumber: 9,
        layout: "matrix",
        meta: {
            correlations: correlations.map((value) => Number(value.toFixed(6))),
            weightsX: weightsX.map((row) => row.map((value) => Number(value.toFixed(6)))),
            weightsY: weightsY.map((row) => row.map((value) => Number(value.toFixed(6)))),
        },
    };
}

/** The canonical correlation analysis module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two data blocks may be related even when no single column of one lines up with a single column of the other. CCA searches for the best pair of directions, one in each block, whose projections are as correlated as possible. Whiten each block so its own redundancy is removed, then the best directions are simply the leading singular vectors of the cross matrix.",
        invariants: [
            "Canonical correlations are the singular values of the whitened cross matrix and lie in [0, 1].",
            "Each weight vector is a unit direction in its block after whitening.",
            "Later components are orthogonal to earlier ones in the whitened space.",
        ],
        correctness:
            "Maximizing the correlation of Xa and Yb subject to unit variances is equivalent to maximizing u^T M v over unit u and v, where M = Sxx^-1/2 Sxy Syy^-1/2 and a = Sxx^-1/2 u, b = Syy^-1/2 v. The maximum of u^T M v is the largest singular value of M by the variational characterization of singular values, attained at its leading singular vectors. Deflating that pair leaves the same problem on the orthogonal complement, which yields the remaining correlations in order.",
        complexityRationale:
            "Centering scans n rows of each block, the covariance products cost n p q, and the Cholesky and Jacobi SVD factorizations cost cubic terms in the block widths. The centered blocks dominate storage, with the small covariance and whitened matrices adding p q.",
        uses: [
            "Relating brain imaging signals to behavioral measurements",
            "Cross-modal analysis of text and audio embeddings",
            "Testing whether two groups of variables share any linear signal",
        ],
        references: [
            "Hotelling, Relations Between Two Sets of Variates, 1936",
            "Golub and Van Loan, Matrix Computations, Section 8.7, 2013",
        ],
        workedExample:
            "With eight paired observations in two dimensions each, the first canonical correlation is typically near one because the blocks were generated with a shared trend. After deflation the second correlation is much smaller, reflecting the residual spread that the two blocks do not share.",
    },
    id: "canonical-correlation-analysis",
    name: "Canonical Correlation Analysis",
    category: "statistics-probability",
    complexity: { time: "O(n p q + p^3 + q^3)", space: "O(n (p + q) + p q)" },
    defaultInput: {
        x: [
            [1, 2],
            [2, 1],
            [3, 3],
            [4, 3],
            [5, 5],
            [6, 4],
            [7, 6],
            [8, 7],
        ],
        y: [
            [2, 1],
            [1, 2],
            [2, 4],
            [3, 3],
            [5, 4],
            [5, 6],
            [6, 7],
            [8, 7],
        ],
        components: 2,
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "center every column of X and Y",
        "form the within-set covariances Sxx and Syy",
        "form the cross covariance Sxy",
        "factor Sxx and Syy with a Cholesky decomposition",
        "whiten the cross covariance into M",
        "take the largest singular triple of M",
        "the canonical correlation is that singular value",
        "map the singular vectors back through the triangular factors",
        "deflate M and repeat for the next component",
        "done: report correlations and weight vectors",
    ],
};

export default module;
