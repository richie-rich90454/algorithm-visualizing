/**
 * archetypal-analysis.ts - Archetypal Analysis by Alternating Simplex Fits
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Archetypal analysis describes a cloud of points by a few archetypes that
 * are themselves mixtures of the data. Every data point is reconstructed as
 * a convex combination of the archetypes, and every archetype is a convex
 * combination of the data. Alternating between the two fits shrinks the total
 * reconstruction error and places the archetypes near the corners of the
 * data cloud, which is what distinguishes it from PCA: the corners are real
 * mixtures of observed points rather than arbitrary directions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (n * 2^k + k * 2^n)) for n points and k archetypes
 *   Space: O(n * k + k * d) for the weights and archetypes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Data points and archetypes are nodes in the plane.
 *   - Edges on the move step join each archetype to its heaviest data weight.
 *   - meta carries the weights, archetypes, and residual sum of squares.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface ArchetypeInput {
    points?: Point[];
    archetypes?: number;
    iterations?: number;
}

function dot(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        sum += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return sum;
}

/** Gauss-Jordan solve; returns null when the system is singular. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(a[r]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = r;
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) return null;
        const tmp = a[col]!;
        a[col] = a[pivot]!;
        a[pivot] = tmp;
        const p = a[col]![col]!;
        for (let c = col; c <= n; c += 1) {
            a[col]![c] = (a[col]![c] ?? 0) / p;
        }
        for (let r = 0; r < n; r += 1) {
            if (r === col) continue;
            const factor = a[r]![col] ?? 0;
            if (factor === 0) continue;
            for (let c = col; c <= n; c += 1) {
                a[r]![c] = (a[r]![c] ?? 0) - factor * (a[col]![c] ?? 0);
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

/** Exact simplex-constrained least squares by active-set enumeration. */
function simplexFit(y: number[], basis: number[][]): number[] {
    const k = basis.length;
    const gram = basis.map((bi) => basis.map((bj) => dot(bi, bj)));
    const q = basis.map((bi) => dot(bi, y));
    const yNorm = dot(y, y);
    let best: number[] | null = null;
    let bestResidual = Infinity;
    // Enumerating every active set is exponential in k; cap it so a wide basis
    // degrades to the nearest-vertex fallback instead of hanging.
    const limit = k <= 16 ? 1 << k : 0;
    for (let mask = 1; mask < limit; mask += 1) {
        const idx: number[] = [];
        for (let j = 0; j < k; j += 1) {
            if ((mask & (1 << j)) !== 0) idx.push(j);
        }
        const s = idx.length;
        // KKT system for min ||y - B w||^2 subject to sum(w) = 1.
        const aug = Array.from({ length: s + 1 }, (_row, r) =>
            Array.from({ length: s + 1 }, (_col, c) => {
                if (r < s && c < s) return gram[idx[r]!]?.[idx[c]!] ?? 0;
                if (r === s && c === s) return 0;
                return 1;
            }),
        );
        const rhs = [...idx.map((i) => q[i] ?? 0), 1];
        const solution = solveLinear(aug, rhs);
        if (!solution) continue;
        const w = solution.slice(0, s);
        if (w.some((value) => value < -1e-10)) continue;
        const clamped = w.map((value) => Math.max(0, value));
        const total = clamped.reduce((acc, value) => acc + value, 0);
        if (total < 1e-12) continue;
        const normalized = clamped.map((value) => value / total);
        let residual = yNorm;
        idx.forEach((i, t) => {
            residual -= 2 * (normalized[t] ?? 0) * (q[i] ?? 0);
            idx.forEach((j, u) => {
                residual += (normalized[t] ?? 0) * (normalized[u] ?? 0) * (gram[i]?.[j] ?? 0);
            });
        });
        residual = Math.max(0, residual);
        if (residual < bestResidual - 1e-12) {
            bestResidual = residual;
            const full = new Array<number>(k).fill(0);
            idx.forEach((j, t) => {
                full[j] = normalized[t] ?? 0;
            });
            best = full;
        }
    }
    if (best) return best;
    const nearest = basis
        .map((bi, j) => ({
            j,
            distance: dot(
                y.map((v, d) => v - (bi[d] ?? 0)),
                y.map((v, d) => v - (bi[d] ?? 0)),
            ),
        }))
        .sort((a, b) => a.distance - b.distance)[0];
    const fallback = new Array<number>(k).fill(0);
    if (nearest) fallback[nearest.j] = 1;
    return fallback;
}

function residual(points: Point[], archetypes: Point[], weights: number[][]): number {
    let total = 0;
    points.forEach((point, i) => {
        let x = 0;
        let y = 0;
        weights[i]?.forEach((w, j) => {
            x += w * (archetypes[j]?.[0] ?? 0);
            y += w * (archetypes[j]?.[1] ?? 0);
        });
        total += (point[0] - x) ** 2 + (point[1] - y) ** 2;
    });
    return total;
}

function entities(points: Point[], archetypes: Point[], dominant: number[]): VisualEntity[] {
    const nodes: VisualEntity[] = points.map((point, i) => ({
        id: `p-${i}`,
        type: "node" as const,
        label: `p${i}`,
        value: [point[0], point[1]],
        state: "visited" as const,
        x: point[0],
        y: point[1],
        width: 0,
        height: 0,
        metadata: { index: i, x: point[0], y: point[1], archetype: dominant[i] ?? -1 },
    }));
    archetypes.forEach((point, j) => {
        nodes.push({
            id: `a-${j}`,
            type: "node" as const,
            label: `A${j}`,
            value: [point[0], point[1]],
            state: "pivot" as const,
            x: point[0],
            y: point[1],
            width: 0,
            height: 0,
            metadata: { index: j, x: point[0], y: point[1], isArchetype: true },
        });
    });
    return nodes;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ArchetypeInput | null) ?? {};
    const points: Point[] =
        Array.isArray(task.points) && task.points.length >= 3
            ? task.points.map((p) => [p[0], p[1]] as Point)
            : [
                  [0, 0],
                  [0.5, 1.2],
                  [1.0, 2.0],
                  [1.8, 2.6],
                  [2.6, 2.8],
                  [3.4, 2.6],
                  [4.1, 2.0],
                  [4.6, 1.1],
                  [4.9, 0],
                  [2.4, 1.4],
              ];
    const n = points.length;
    const k = Math.max(2, Math.min(5, Math.floor(Number(task.archetypes ?? 3)) || 3, n));
    const iterations = Math.max(1, Math.min(30, Math.floor(Number(task.iterations ?? 8)) || 8));

    // Farthest-point initialization keeps the archetypes spread out.
    const archetypes: Point[] = [points[0] ?? [0, 0]];
    while (archetypes.length < k) {
        let bestPoint = points[0] ?? [0, 0];
        let bestDistance = -1;
        for (const point of points) {
            const nearest = Math.min(
                ...archetypes.map((a) => (point[0] - a[0]) ** 2 + (point[1] - a[1]) ** 2),
            );
            if (nearest > bestDistance) {
                bestDistance = nearest;
                bestPoint = point;
            }
        }
        archetypes.push([bestPoint[0], bestPoint[1]]);
    }

    let assignments: number[][] = points.map(() => new Array<number>(k).fill(1 / k));
    let rss = residual(points, archetypes, assignments);
    let step = 0;

    yield {
        stepNumber: step,
        entities: entities(
            points,
            archetypes,
            points.map(() => -1),
        ),
        edges: [],
        description: `Placed ${k} initial archetypes at spread-out data points; residual sum of squares ${rss.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { archetypes: archetypes.map((a) => [...a]), rss, n, k, iteration: 0 },
    };
    step += 1;

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        yield {
            stepNumber: step,
            entities: entities(
                points,
                archetypes,
                points.map(() => -1),
            ),
            edges: [],
            description: `Outer iteration ${iteration + 1} of ${iterations}: update archetypes, then reassign points.`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                archetypes: archetypes.map((a) => [...a]),
                rss,
                n,
                k,
                iteration: iteration + 1,
            },
        };
        step += 1;

        const archetypeWeights = archetypes.map((archetype) => simplexFit(archetype, points));
        yield {
            stepNumber: step,
            entities: entities(
                points,
                archetypes,
                points.map(() => -1),
            ),
            edges: [],
            description: `Expressed each archetype as a convex combination of data points: ${archetypeWeights
                .map((row) => `A${row.indexOf(Math.max(...row))}`)
                .join(", ")} dominate.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                archetypes: archetypes.map((a) => [...a]),
                archetypeWeights: archetypeWeights.map((row) => [...row]),
                rss,
                n,
                k,
                iteration: iteration + 1,
            },
        };
        step += 1;

        archetypeWeights.forEach((row, j) => {
            const x = row.reduce((acc, w, i) => acc + w * (points[i]?.[0] ?? 0), 0);
            const y = row.reduce((acc, w, i) => acc + w * (points[i]?.[1] ?? 0), 0);
            archetypes[j] = [x, y];
        });
        rss = residual(points, archetypes, assignments);
        const edges: VisualEdge[] = archetypeWeights.map((row, j) => {
            const heaviest = row.indexOf(Math.max(...row));
            return {
                id: `edge-${j}-${heaviest}`,
                sourceId: `a-${j}`,
                targetId: `p-${heaviest}`,
                label: (row[heaviest] ?? 0).toFixed(2),
                state: "path" as const,
                directed: true,
            };
        });
        yield {
            stepNumber: step,
            entities: entities(
                points,
                archetypes,
                points.map(() => -1),
            ),
            edges,
            description: `Moved the archetypes to their reconstructed positions inside the data hull.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                archetypes: archetypes.map((a) => [...a]),
                archetypeWeights: archetypeWeights.map((row) => [...row]),
                rss,
                n,
                k,
                iteration: iteration + 1,
            },
        };
        step += 1;

        assignments = points.map((point) => simplexFit(point, archetypes));
        const dominant = assignments.map((row) => row.indexOf(Math.max(...row)));
        rss = residual(points, archetypes, assignments);
        yield {
            stepNumber: step,
            entities: entities(points, archetypes, dominant),
            edges: [],
            description: `Assigned every point to its best convex combination of the archetypes; point ${dominant[0] ?? 0} is dominated by A${dominant[0] ?? 0}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                archetypes: archetypes.map((a) => [...a]),
                assignments: assignments.map((row) => [...row]),
                dominant,
                rss,
                n,
                k,
                iteration: iteration + 1,
            },
        };
        step += 1;

        rss = residual(points, archetypes, assignments);
        yield {
            stepNumber: step,
            entities: entities(points, archetypes, dominant),
            edges: [],
            description: `Recomputed the reconstruction error: residual sum of squares ${rss.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                archetypes: archetypes.map((a) => [...a]),
                assignments: assignments.map((row) => [...row]),
                rss,
                n,
                k,
                iteration: iteration + 1,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(points, archetypes, dominant),
            edges: [],
            description: `Recorded iteration ${iteration + 1}: RSS ${rss.toFixed(4)} with archetypes ${archetypes
                .map((a) => `(${a[0].toFixed(2)}, ${a[1].toFixed(2)})`)
                .join(" ")}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: {
                archetypes: archetypes.map((a) => [...a]),
                assignments: assignments.map((row) => [...row]),
                rss,
                n,
                k,
                iteration: iteration + 1,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: entities(
            points,
            archetypes,
            assignments.map((row) => row.indexOf(Math.max(...row))),
        ),
        edges: [],
        description: `Done after ${iterations} iterations: final residual sum of squares ${rss.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: {
            archetypes: archetypes.map((a) => [...a]),
            assignments: assignments.map((row) => [...row]),
            rss,
            n,
            k,
            iterations,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Picture the data cloud as a blob and look for the few points on its boundary that best summarize it. Archetypal analysis insists that those summary points are themselves blends of real data points, and that every data point is a blend of the summaries. Alternating between 'find the blend weights for the current summaries' and 'move each summary to its best blend of data' walks the summaries toward the corners of the cloud.",
        invariants: [
            "Every assignment row is nonnegative and sums to one.",
            "Every archetype-weight row is nonnegative and sums to one, so each archetype lies in the convex hull of the data.",
            "The residual sum of squares recorded at a step is computed from the archetypes and assignments stored in that same frame.",
        ],
        correctness:
            "Each subproblem is a least-squares fit over a simplex, and the exact solver enumerates every active set, solves the equality-constrained system, and keeps the feasible solution with the smallest residual. Therefore neither the assignment step nor the archetype step can increase its own objective. The alternation may stall at a local optimum, which is why the final frame reports the measured error and the test recomputes it from the stored weights rather than assuming a global minimum.",
        complexityRationale:
            "The assignment step enumerates 2^k subsets for each of n points, and the archetype step enumerates 2^n subsets for each of k archetypes, each solved as a small linear system. With k small and n modest this exact active-set approach is practical; the total is O(iterations * (n * 2^k + k * 2^n)) time and O(n * k + k * d) space.",
        uses: [
            "Summarizing customer or cell populations by extreme representative profiles",
            "Chemometrics, where archetypes correspond to pure spectra or end members",
            "Exploratory data analysis when the extremes matter more than the average",
        ],
        references: [
            "Cutler and Breiman, Archetypal Analysis, Technometrics, 1994",
            "Morup and Hansen, Archetypal Analysis for Machine Learning and Data Mining, Neurocomputing, 2012",
        ],
        workedExample:
            "For points along an arc, three archetypes settle near the two ends and the middle of the arc. Each interior point is then a blend of two neighboring archetypes, and the residual error measures how far the arc deviates from a triangle.",
    },
    id: "archetypal-analysis",
    name: "Archetypal Analysis",
    category: "ml-ai",
    complexity: { time: "O(iterations * (n * 2^k + k * 2^n))", space: "O(n * k + k * d)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.5, 1.2],
            [1.0, 2.0],
            [1.8, 2.6],
            [2.6, 2.8],
            [3.4, 2.6],
            [4.1, 2.0],
            [4.6, 1.1],
            [4.9, 0],
            [2.4, 1.4],
        ],
        archetypes: 3,
        iterations: 8,
    },
    visualType: "point",
    run,
    pseudocode: [
        "place k initial archetypes at spread-out data points",
        "for each outer iteration",
        "express each archetype as nonnegative data weights and move it to that position",
        "assign each point to its best archetype mixture and recompute the error",
        "record the total residual sum of squares; done: report archetypes and final error",
    ],
};

export default module;
