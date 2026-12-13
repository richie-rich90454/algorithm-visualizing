/**
 * singular-spectrum-analysis.ts - Singular Spectrum Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SSA decomposes a one-dimensional time series into interpretable components
 * without assuming a model. It first embeds the series in a trajectory matrix
 * whose columns are sliding windows of length L. The lag-covariance matrix of
 * that embedding is then diagonalized: each eigenvector describes a recurring
 * temporal pattern and its eigenvalue measures how much energy the pattern
 * carries. Grouping the leading components and averaging each elementary
 * matrix back along its diagonals yields a smooth reconstructed series, while
 * the residual holds the remainder. A slow trend usually lands in the first
 * component and an oscillation in a pair of neighboring ones.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K * L^2 + L^3 * sweeps) for K windows and L lags
 *   Space: O(K * L) for the trajectory matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The lag-covariance matrix is shown as a grid and becomes diagonal.
 *   - The eigenvalue table lists each component with its share and cumulative.
 *   - The reconstructed series is shown as one row of values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SsaInput {
    series?: number[];
    window?: number;
}

const DEFAULT_SERIES = [1.0, 2.0, 1.5, 3.0, 2.2, 3.8, 2.9, 4.1, 3.2, 4.5, 3.8, 5.0, 4.1, 5.2, 4.4, 5.6, 4.8, 6.0, 5.1, 6.2, 5.4, 6.4, 5.6, 6.6];
const COLUMNS = ["index", "eigenvalue", "share", "cumulative"] as const;

function identity(n: number): number[][] {
    return Array.from({ length: n }, (_value, i) => Array.from({ length: n }, (_entry, j) => (i === j ? 1 : 0)));
}

interface JacobiResult {
    values: number[];
    vectors: number[][];
    history: number[][][];
}

/** Cyclic Jacobi diagonalization of a symmetric matrix. */
function jacobi(matrix: number[][], maxSweeps = 60): JacobiResult {
    const n = matrix.length;
    const a = matrix.map((row) => row.slice());
    const vectors = identity(n);
    const history: number[][][] = [];
    for (let sweep = 0; sweep < maxSweeps; sweep += 1) {
        let off = 0;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                off += (a[p]![q] ?? 0) ** 2;
            }
        }
        if (Math.sqrt(off) < 1e-12) {
            break;
        }
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = a[p]![q] ?? 0;
                if (Math.abs(apq) < 1e-15) {
                    continue;
                }
                const theta = ((a[q]![q] ?? 0) - (a[p]![p] ?? 0)) / (2 * apq);
                const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                for (let k = 0; k < n; k += 1) {
                    const akp = a[k]![p] ?? 0;
                    const akq = a[k]![q] ?? 0;
                    a[k]![p] = c * akp - s * akq;
                    a[k]![q] = s * akp + c * akq;
                }
                for (let k = 0; k < n; k += 1) {
                    const apk = a[p]![k] ?? 0;
                    const aqk = a[q]![k] ?? 0;
                    a[p]![k] = c * apk - s * aqk;
                    a[q]![k] = s * apk + c * aqk;
                }
                for (let k = 0; k < n; k += 1) {
                    const vkp = vectors[k]![p] ?? 0;
                    const vkq = vectors[k]![q] ?? 0;
                    vectors[k]![p] = c * vkp - s * vkq;
                    vectors[k]![q] = s * vkp + c * vkq;
                }
            }
        }
        history.push(a.map((row) => row.slice()));
    }
    return { values: a.map((row, i) => row[i] ?? 0), vectors, history };
}

function diagonalAverage(matrix: number[][]): number[] {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    const length = rows + cols - 1;
    const sums = new Array(length).fill(0);
    const counts = new Array(length).fill(0);
    for (let i = 0; i < rows; i += 1) {
        for (let j = 0; j < cols; j += 1) {
            sums[i + j] += matrix[i]![j] ?? 0;
            counts[i + j] += 1;
        }
    }
    return sums.map((value, index) => value / Math.max(1, counts[index]));
}

function matrixCells(matrix: number[][], active: boolean, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            const state: EntityState = done ? "sorted" : active ? "highlight" : "idle";
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value.toFixed(4),
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: "covariance" },
            });
        });
    });
    return entities;
}

function tableCells(eigenvalues: number[], shares: number[], activeRow: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    let cumulative = 0;
    eigenvalues.forEach((eigenvalue, r) => {
        cumulative += shares[r] ?? 0;
        const rowValues = [r, eigenvalue, shares[r] ?? 0, cumulative];
        rowValues.forEach((value, c) => {
            const state: EntityState = done ? "sorted" : r === activeRow ? "highlight" : "idle";
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${COLUMNS[c] ?? "value"}=${value.toFixed(6)}`,
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: COLUMNS[c] ?? "value" },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SsaInput | null) ?? {};
    const series = Array.isArray(task.series) && task.series.length > 4 ? task.series.map(Number) : DEFAULT_SERIES;
    const n = series.length;
    const window = Math.min(Math.max(2, Math.floor(task.window ?? 6)), Math.floor(n / 2));
    const k = n - window + 1;

    const trajectory = Array.from({ length: window }, (_value, i) => Array.from({ length: k }, (_entry, j) => series[j + i] ?? 0));
    const covariance = Array.from({ length: window }, (_value, i) =>
        Array.from({ length: window }, (_entry, j) => {
            let sum = 0;
            for (let col = 0; col < k; col += 1) {
                sum += (trajectory[i]![col] ?? 0) * (trajectory[j]![col] ?? 0);
            }
            return sum / k;
        }),
    );

    let step = 0;
    const emit = (line: number, description: string, entities: VisualEntity[], extra: Record<string, number | number[] | number[][] | boolean> = {}): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { seriesLength: n, window, windows: k, done: line === 7, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Embedded ${n} points into a ${window} by ${k} trajectory matrix.`, [
        { id: "cell-0-0", type: "cell", label: `n=${n}`, value: n, state: "active", x: 0, y: 0, width: 0, height: 0, metadata: { role: "n" } },
        { id: "cell-0-1", type: "cell", label: `L=${window}`, value: window, state: "active", x: 1, y: 0, width: 0, height: 0, metadata: { role: "window" } },
        { id: "cell-0-2", type: "cell", label: `K=${k}`, value: k, state: "active", x: 2, y: 0, width: 0, height: 0, metadata: { role: "windows" } },
    ]);

    yield emit(1, "Computed the lag-covariance matrix S = X X^T / K.", matrixCells(covariance, true, false), { covariance: covariance.map((row) => row.slice()) });

    const jacobiResult = jacobi(covariance);
    const snapshots = jacobiResult.history.length > 0 ? jacobiResult.history : [covariance];
    for (let sweep = 0; sweep < snapshots.length; sweep += 1) {
        const snapshot = snapshots[sweep]!;
        let off = 0;
        for (let p = 0; p < window; p += 1) {
            for (let q = p + 1; q < window; q += 1) {
                off += (snapshot[p]![q] ?? 0) ** 2;
            }
        }
        yield emit(2, `Jacobi sweep ${sweep + 1}: off-diagonal norm ${Math.sqrt(off).toFixed(6)}.`, matrixCells(snapshot, false, false), { offDiagonal: Math.sqrt(off) });
    }

    const order = jacobiResult.values.map((value, index) => ({ value, index })).sort((a, b) => b.value - a.value);
    const eigenvalues = order.map((entry) => Math.max(0, entry.value));
    const total = eigenvalues.reduce((sum, value) => sum + value, 0);
    const shares = eigenvalues.map((value) => (total > 0 ? value / total : 0));
    const eigenvectors = order.map((entry) => jacobiResult.vectors.map((row) => row[entry.index] ?? 0));
    const sortedVectors = eigenvectors.map((vector) => vector.slice());

    for (let i = 0; i < window; i += 1) {
        yield emit(3, `Sorted component ${i}: eigenvalue ${eigenvalues[i]!.toFixed(6)}.`, tableCells(eigenvalues, shares, i, false), { eigenvalues, shares });
        yield emit(4, `Component ${i} explains ${(shares[i]! * 100).toFixed(2)} percent of the variance.`, tableCells(eigenvalues, shares, i, false), { eigenvalues, shares });
    }

    let selected = 0;
    let cumulative = 0;
    while (selected < window && cumulative < 0.8) {
        cumulative += shares[selected] ?? 0;
        selected += 1;
    }
    selected = Math.max(1, selected);
    yield emit(5, `Grouped the leading ${selected} components, covering ${(cumulative * 100).toFixed(2)} percent.`, tableCells(eigenvalues, shares, selected - 1, false), { selected, eigenvalues, shares });

    const reconstruction = new Array(n).fill(0);
    for (let i = 0; i < selected; i += 1) {
        const vector = sortedVectors[i] ?? [];
        const projection = Array.from({ length: k }, (_value, j) => vector.reduce((sum, entry, row) => sum + entry * (trajectory[row]![j] ?? 0), 0));
        const elementary = vector.map((entry) => Array.from({ length: k }, (_value, j) => entry * (projection[j] ?? 0)));
        const component = diagonalAverage(elementary);
        for (let t = 0; t < n; t += 1) {
            reconstruction[t] = (reconstruction[t] ?? 0) + (component[t] ?? 0);
        }
    }
    const residual = series.map((value, index) => value - (reconstruction[index] ?? 0));
    const residualNorm = Math.sqrt(residual.reduce((sum, value) => sum + value * value, 0));
    const reconstructionRow: VisualEntity[] = reconstruction.map((value, index) => ({
        id: `cell-0-${index}`,
        type: "cell" as const,
        label: value.toFixed(4),
        value,
        state: "highlight",
        x: index,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, role: "reconstruction" },
    }));
    yield emit(6, `Reconstructed the series from ${selected} components by diagonal averaging.`, reconstructionRow, {
        reconstruction,
        residualNorm,
        eigenvalues,
        shares,
        eigenvectors: sortedVectors,
    });
    yield emit(6, `Residual after reconstruction has norm ${residualNorm.toFixed(6)}.`, reconstructionRow, {
        reconstruction,
        residualNorm,
        eigenvalues,
        shares,
        eigenvectors: sortedVectors,
    });

    yield emit(7, `Done: leading component carries ${(shares[0]! * 100).toFixed(2)} percent of the variance.`, tableCells(eigenvalues, shares, 0, true), {
        eigenvalues,
        shares,
        eigenvectors: sortedVectors,
        selected,
        residualNorm,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A time series often mixes a slow trend, a repeating cycle, and noise. SSA separates them by looking at short windows of the series and asking which window shapes reappear. Windows of a trend all lean the same way, windows of a cycle rotate systematically, and noise produces many small, unrelated directions. The eigenvectors of the window covariance are those recurring shapes, and the eigenvalues rank how much of the series each shape explains. Averaging the rank-one pieces back onto the time axis produces the separated components.",
        invariants: [
            "The lag-covariance matrix is symmetric and positive semidefinite, so its eigenvalues are nonnegative.",
            "The eigenvalues sum to the trace of the lag-covariance matrix.",
            "The explained-variance shares are nonnegative and sum to one.",
            "Diagonal averaging the full trajectory matrix returns the original series exactly.",
        ],
        correctness:
            "The eigendecomposition writes the lag covariance as a sum of rank-one terms. Because the trajectory matrix satisfies X = sum over components of v_i v_i^T X, each elementary matrix contributes a portion of the embedding, and diagonal averaging each portion maps it back to a series of the original length. Summing all components reproduces X before averaging, so the sum of all reconstructed components equals the original series. Grouping components is a choice of which structured variation to keep, and the eigenvalue shares quantify what that choice retains.",
        complexityRationale:
            "Building the trajectory matrix takes O(K L) entries, and forming the lag covariance costs O(K L^2). Each Jacobi sweep touches all O(L^2) pairs and updates O(L) entries per pair, so diagonalization costs O(L^3) per sweep. The reconstruction is dominated by projecting the trajectory onto each selected eigenvector, which is O(selected K L).",
        uses: [
            "Smoothing and denoising short geophysical or sensor series",
            "Extracting trend and seasonal components before forecasting",
            "Change-point and structure discovery in EEG, climate, and financial data",
        ],
        references: [
            "Broomhead and King, Extracting Qualitative Dynamics from Experimental Data, Physica D 1986",
            "Golyandina, Nekrutkin, and Zhigljavsky, Analysis of Time Series Structure: SSA and Related Techniques, 2001",
        ],
        workedExample:
            "Take a series that climbs steadily while oscillating. With a window of six, the first eigenvector is nearly constant and captures the level, so its reconstructed component is a smooth trend. The next two eigenvectors form a rotating pair that captures the oscillation, and their eigenvalues are nearly equal. Keeping the first three components removes most of the noise, and the residual norm drops sharply compared with keeping only the first.",
    },
    id: "singular-spectrum-analysis",
    name: "Singular Spectrum Analysis",
    category: "statistics-probability",
    complexity: { time: "O(K * L^2 + L^3 * sweeps)", space: "O(K * L)" },
    defaultInput: { series: DEFAULT_SERIES, window: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose the window length L and build the trajectory matrix",
        "compute the lag-covariance matrix S = X X^T / K",
        "diagonalize S to get eigenvalues and eigenvectors",
        "sort the eigenvalues in decreasing order",
        "compute the explained variance share of each component",
        "group the leading components",
        "reconstruct the series by diagonal averaging",
        "done: report the components and the reconstructed series",
    ],
};

export default module;
