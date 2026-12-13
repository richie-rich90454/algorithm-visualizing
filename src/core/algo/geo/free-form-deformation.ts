/**
 * free-form-deformation.ts - Free-Form Deformation with a Bezier Lattice
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Free-form deformation (FFD) embeds a shape in a smooth control lattice.
 * Moving lattice points warps everything inside the lattice smoothly. With a
 * rectangular lattice P[i][j] of (m+1) by (n+1) points, a sample p is first
 * mapped to parameters (u, v) in the unit square, then displaced by
 *
 *   F(u, v) = sum over i, j of B(i, n, v) * B(j, m, u) * P[i][j]
 *
 * where B is the Bernstein polynomial. The weights are a partition of unity,
 * so a regular lattice reproduces the identity map and the corners of the
 * lattice map exactly to the corner control points.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sampleCount * latticePoints)
 *   Space: O(latticePoints)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Control points are nodes joined by the lattice edges.
 *   - The control point whose basis weight is being accumulated is active.
 *   - Each sample point is linked to its deformed image by a path edge.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function binomial(n: number, k: number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return result;
}

function bernstein(degree: number, index: number, t: number): number {
    return binomial(degree, index) * Math.pow(t, index) * Math.pow(1 - t, degree - index);
}

function latticeBounds(grid: Point[][]): { minX: number; maxX: number; minY: number; maxY: number } {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const row of grid) {
        for (const [x, y] of row) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
        }
    }
    return { minX, maxX, minY, maxY };
}

function makeEntities(
    grid: Point[][],
    samples: Point[],
    deformed: Point[],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    grid.forEach((row, i) => {
        row.forEach(([x, y], j) => {
            const id = `control-${i}-${j}`;
            entities.push({
                id,
                type: "node",
                label: `P${i}${j}`,
                value: [x, y],
                state: states.get(id) ?? "unvisited",
                x,
                y,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, x, y },
            });
        });
    });
    samples.forEach(([x, y], index) => {
        entities.push({
            id: `sample-${index}`,
            type: "node",
            label: `s${index}`,
            value: [x, y],
            state: states.get(`sample-${index}`) ?? "active",
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, x, y },
        });
        const [dx, dy] = deformed[index] ?? [x, y];
        entities.push({
            id: `deformed-${index}`,
            type: "node",
            label: `f${index}`,
            value: [dx, dy],
            state: states.get(`deformed-${index}`) ?? "idle",
            x: dx,
            y: dy,
            width: 0,
            height: 0,
            metadata: { index, x: dx, y: dy },
        });
    });
    return entities;
}

function makeEdges(
    grid: Point[][],
    samples: Point[],
    activeControl: string | null,
    activeSample: number,
): VisualEdge[] {
    const edges: VisualEdge[] = [];
    grid.forEach((row, i) => {
        row.forEach((_, j) => {
            if (j + 1 < row.length) {
                edges.push({
                    id: `lattice-h-${i}-${j}`,
                    sourceId: `control-${i}-${j}`,
                    targetId: `control-${i}-${j + 1}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
            if (i + 1 < grid.length) {
                edges.push({
                    id: `lattice-v-${i}-${j}`,
                    sourceId: `control-${i}-${j}`,
                    targetId: `control-${i + 1}-${j}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        });
    });
    samples.forEach((_, index) => {
        edges.push({
            id: `image-${index}`,
            sourceId: `sample-${index}`,
            targetId: `deformed-${index}`,
            label: "",
            state: index === activeSample ? "path" : "idle",
            directed: true,
        });
        if (index === activeSample && activeControl) {
            edges.push({
                id: `basis-${index}`,
                sourceId: activeControl,
                targetId: `sample-${index}`,
                label: "B",
                state: "highlight",
                directed: false,
            });
        }
    });
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { grid?: Point[][]; points?: Point[] } | null) ?? {};
    const grid: Point[][] = Array.isArray(task.grid) && task.grid.length >= 2
        ? task.grid.map((row) => row.map((p) => [p[0], p[1]] as Point))
        : [
              [
                  [80, 80],
                  [220, 60],
                  [360, 80],
              ],
              [
                  [60, 220],
                  [200, 240],
                  [340, 200],
              ],
              [
                  [80, 360],
                  [220, 380],
                  [360, 360],
              ],
          ];
    const samples: Point[] = Array.isArray(task.points) && task.points.length > 0
        ? task.points.map((p) => [p[0], p[1]] as Point)
        : [
              [150, 150],
              [250, 150],
              [150, 280],
              [250, 280],
          ];
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const degreeV = rows - 1;
    const degreeU = cols - 1;
    const bounds = latticeBounds(grid);
    const spanX = bounds.maxX - bounds.minX || 1;
    const spanY = bounds.maxY - bounds.minY || 1;

    const deformed: Point[] = samples.map((p) => [p[0], p[1]]);
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeEntities(grid, samples, deformed, new Map()),
        edges: makeEdges(grid, samples, null, -1),
        description: `Bezier lattice ${rows} by ${cols} with ${samples.length} sample points.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { rows, cols, samples: samples.length },
    };

    for (let s = 0; s < samples.length; s += 1) {
        const p = samples[s] as Point;
        const states = new Map<string, EntityState>([
            [`sample-${s}`, "active"],
            [`deformed-${s}`, "comparing"],
        ]);
        yield {
            stepNumber: step++,
            entities: makeEntities(grid, samples, deformed, states),
            edges: makeEdges(grid, samples, null, s),
            description: `Process sample ${s} at (${p[0]}, ${p[1]}).`,
            codeLineNumber: 1,
            layout: "point",
            meta: { sample: s },
        };

        const u = Math.max(0, Math.min(1, (p[0] - bounds.minX) / spanX));
        const v = Math.max(0, Math.min(1, (p[1] - bounds.minY) / spanY));
        yield {
            stepNumber: step++,
            entities: makeEntities(grid, samples, deformed, states),
            edges: makeEdges(grid, samples, null, s),
            description: `Normalized parameters u = ${u.toFixed(3)}, v = ${v.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { sample: s, u, v },
        };

        const result: Point = [0, 0];
        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < cols; j += 1) {
                const controlId = `control-${i}-${j}`;
                const activeStates = new Map(states);
                activeStates.set(controlId, "pivot");
                yield {
                    stepNumber: step++,
                    entities: makeEntities(grid, samples, deformed, activeStates),
                    edges: makeEdges(grid, samples, controlId, s),
                    description: `Control point (${i}, ${j}) contributes to sample ${s}.`,
                    codeLineNumber: 3,
                    layout: "point",
                    meta: { sample: s, row: i, col: j },
                };
                const weight = bernstein(degreeV, i, v) * bernstein(degreeU, j, u);
                yield {
                    stepNumber: step++,
                    entities: makeEntities(grid, samples, deformed, activeStates),
                    edges: makeEdges(grid, samples, controlId, s),
                    description: `Basis weight B(${i}, ${degreeV}, v) * B(${j}, ${degreeU}, u) = ${weight.toFixed(4)}.`,
                    codeLineNumber: 4,
                    layout: "point",
                    meta: { sample: s, row: i, col: j, weight },
                };
                const [cx, cy] = grid[i]?.[j] ?? [0, 0];
                result[0] += weight * cx;
                result[1] += weight * cy;
                yield {
                    stepNumber: step++,
                    entities: makeEntities(grid, samples, deformed, activeStates),
                    edges: makeEdges(grid, samples, controlId, s),
                    description: `Running image (${result[0].toFixed(2)}, ${result[1].toFixed(2)}).`,
                    codeLineNumber: 5,
                    layout: "point",
                    meta: { sample: s, x: result[0], y: result[1] },
                };
            }
        }
        deformed[s] = result;
        const doneStates = new Map<string, EntityState>([
            [`sample-${s}`, "visited"],
            [`deformed-${s}`, "sorted"],
        ]);
        yield {
            stepNumber: step++,
            entities: makeEntities(grid, samples, deformed, doneStates),
            edges: makeEdges(grid, samples, null, s),
            description: `Sample ${s} maps to (${result[0].toFixed(2)}, ${result[1].toFixed(2)}).`,
            codeLineNumber: 5,
            layout: "point",
            meta: { sample: s, x: result[0], y: result[1] },
        };
    }

    yield {
        stepNumber: step,
        entities: makeEntities(grid, samples, deformed, new Map()),
        edges: makeEdges(grid, samples, null, -1),
        description: "Return every deformed sample point.",
        codeLineNumber: 6,
        layout: "point",
        meta: { deformed: deformed.map(([x, y]) => [x, y]) },
    };
}

const module: AlgorithmModule = {
    id: "free-form-deformation",
    name: "Free-Form Deformation",
    category: "geometry",
    complexity: { time: "O(s·L)", space: "O(L)" },
    defaultInput: {
        grid: [
            [
                [80, 80],
                [220, 60],
                [360, 80],
            ],
            [
                [60, 220],
                [200, 240],
                [340, 200],
            ],
            [
                [80, 360],
                [220, 380],
                [360, 360],
            ],
        ],
        points: [
            [150, 150],
            [250, 150],
            [150, 280],
            [250, 280],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read control lattice P[i][j] and sample points",
        "for each sample point p",
        "  (u, v) <- normalize p inside the lattice box",
        "  for each control point (i, j)",
        "    weight <- B(i, n, v) * B(j, m, u)",
        "    deformed <- deformed + weight * P[i][j]",
        "return the deformed sample points",
    ],
    education: {
        intuition:
            "Think of the sample points as printed on a rubber sheet whose shape is controlled by a coarse grid of handles. Moving a handle pulls nearby points smoothly, and the influence falls off with distance according to the Bernstein basis. Because the basis functions sum to one, the deformation is a weighted average of the control points, which keeps it stable and predictable.",
        invariants: [
            "The basis weights are nonnegative and sum to one.",
            "A regular lattice reproduces the identity map.",
            "Lattice corners map exactly to the corresponding corner control points.",
            "The deformed point always lies in the convex hull of the control points.",
        ],
        correctness:
            "The Bernstein basis of degree m is a partition of unity, and its first moment equals u. Applying the tensor product basis to a lattice whose control point (i, j) is at (j/m, i/n) therefore returns (u, v), which proves the identity property. At a corner only one basis function is nonzero, so the corner maps to its control point. For an arbitrary lattice the map is the tensor-product Bezier surface through the control points, and evaluating it at the parameter of each sample is exactly what the accumulation loop computes.",
        complexityRationale:
            "Each sample touches every control point once, and each basis value costs constant time, so the work is the number of samples times the number of lattice points. The lattice is fixed during the run and only one accumulator per sample is needed, so extra space is O(L) for the lattice.",
        uses: [
            "Interactive shape editing in modeling packages",
            "Warping images and volumes in registration pipelines",
            "Lattice-based deformation of meshes in animation",
            "Parameterizing smooth deformations for medical imaging",
        ],
        references: [
            "Sederberg and Parry, Free-Form Deformation of Solid Geometric Models, SIGGRAPH (1986)",
            "Farin, Curves and Surfaces for CAGD, Chapter 5 (Bernstein polynomials)",
            "Gain and Scott, Fast Polynomial Evaluation for Free-Form Deformation (2004)",
        ],
        workedExample:
            "With a 2-by-2 lattice whose corners are (0,0), (1,0), (0,1), and (1,1), the tensor-product Bernstein basis is exactly bilinear interpolation. A sample at (0.25, 0.75) receives weights 0.1875, 0.0625, 0.5625, and 0.1875 on the four corners and maps back to (0.25, 0.75).",
    },
};

export default module;
