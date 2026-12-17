/**
 * fast-marching-method.ts - Fast Marching Method for the Eikonal Equation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The fast marching method computes the arrival time of a front that moves
 * with unit speed, i.e. it solves |grad T| = 1 on a grid with T = 0 at the
 * source. It is Dijkstra's idea applied to a continuous distance function:
 * cells are finalized in increasing order of tentative time, and a finalized
 * cell updates its neighbors by solving the local Eikonal quadratic using the
 * already-known distances on its row and column. Unlike graph shortest paths,
 * the result approximates Euclidean distance instead of Manhattan distance.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This is a first-order (Godunov) upwind discretization on a uniform square
 * grid with unit speed and a single point source. It does not model obstacles,
 * anisotropic speeds, higher-order stencils, or a fast sweeping alternative.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2 log N) with a heap, O(N^4) here with a linear front scan
 *   Space: O(N^2) for the distance field
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per grid point, labeled with its tentative or final distance.
 *   - Finalized cells are green, the active cell is yellow, the front is blue.
 *   - meta tracks the number of settled cells and the front size.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface FmmInput {
    size?: number;
    source?: [number, number];
    spacing?: number;
}

interface FrontCell {
    row: number;
    col: number;
    distance: number;
}

function makeCells(
    size: number,
    distances: number[][],
    known: boolean[][],
    front: FrontCell[],
    active: [number, number] | null,
): VisualEntity[] {
    const frontKeys = new Set(front.map((cell) => `${cell.row}:${cell.col}`));
    const entities: VisualEntity[] = [];
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const distance = distances[row]?.[col] ?? Infinity;
            const isKnown = known[row]?.[col] ?? false;
            let state: EntityState = "idle";
            if (active && active[0] === row && active[1] === col) state = "active";
            else if (isKnown) state = "sorted";
            else if (frontKeys.has(`${row}:${col}`)) state = "comparing";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: Number.isFinite(distance) ? distance.toFixed(3) : "inf",
                value: Number.isFinite(distance) ? distance : 0,
                state,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    distance: Number.isFinite(distance) ? distance : -1,
                    known: isKnown,
                    onFront: frontKeys.has(`${row}:${col}`),
                },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FmmInput | null) ?? {};
    const size = Math.max(3, Math.min(14, Math.floor(Number(task.size ?? 9)) || 9));
    const spacing =
        Number.isFinite(task.spacing) && (task.spacing as number) > 0
            ? (task.spacing as number)
            : 1;
    const source: [number, number] = Array.isArray(task.source)
        ? [
              Math.max(0, Math.min(size - 1, Math.floor(Number(task.source[0] ?? 0)))),
              Math.max(0, Math.min(size - 1, Math.floor(Number(task.source[1] ?? 0)))),
          ]
        : [Math.floor(size / 2), Math.floor(size / 2)];

    const distances: number[][] = Array.from({ length: size }, () =>
        Array.from({ length: size }, () => Infinity),
    );
    const known: boolean[][] = Array.from({ length: size }, () =>
        Array.from({ length: size }, () => false),
    );
    (distances[source[0]] as number[])[source[1]] = 0;

    const front: FrontCell[] = [{ row: source[0], col: source[1], distance: 0 }];
    let step = 0;
    let settled = 0;

    const meta = (
        active: [number, number] | null,
        extra: Record<string, number | boolean> = {},
    ) => ({
        size,
        spacing,
        sourceRow: source[0],
        sourceCol: source[1],
        settled,
        frontSize: front.length,
        activeRow: active ? active[0] : -1,
        activeCol: active ? active[1] : -1,
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeCells(size, distances, known, front, null),
        edges: [],
        description: `Initializing a ${size} by ${size} grid with the source at (${source[0]}, ${source[1]}) set to distance zero.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(null),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(size, distances, known, front, source),
        edges: [],
        description: `Inserting the source into the narrow-band front; every other cell starts at infinity.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(source),
    };
    step += 1;

    while (front.length > 0) {
        let bestIndex = 0;
        for (let i = 1; i < front.length; i += 1) {
            const candidate = front[i]!;
            const current = front[bestIndex]!;
            if (
                candidate.distance < current.distance ||
                (candidate.distance === current.distance &&
                    (candidate.row < current.row ||
                        (candidate.row === current.row && candidate.col < current.col)))
            ) {
                bestIndex = i;
            }
        }
        const popped = front.splice(bestIndex, 1)[0]!;
        if (known[popped.row]?.[popped.col]) continue;

        (known[popped.row] as boolean[])[popped.col] = true;
        settled += 1;
        const settledDistance = distances[popped.row]?.[popped.col] ?? 0;

        yield {
            stepNumber: step,
            entities: makeCells(size, distances, known, front, [popped.row, popped.col]),
            edges: [],
            description: `Pop the smallest tentative cell (${popped.row}, ${popped.col}) with distance ${settledDistance.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta([popped.row, popped.col]),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(size, distances, known, front, null),
            edges: [],
            description: `Settle (${popped.row}, ${popped.col}); its distance ${settledDistance.toFixed(3)} is now final.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(null, { settledDistance }),
        };
        step += 1;

        const neighbors: Array<[number, number]> = [
            [popped.row - 1, popped.col],
            [popped.row + 1, popped.col],
            [popped.row, popped.col - 1],
            [popped.row, popped.col + 1],
        ];
        let firstUpdate = true;
        for (const [row, col] of neighbors) {
            if (row < 0 || row >= size || col < 0 || col >= size) continue;
            if (known[row]?.[col]) continue;

            const horizontalKnown: number[] = [];
            const verticalKnown: number[] = [];
            if (known[row]?.[col - 1]) horizontalKnown.push(distances[row]?.[col - 1] ?? Infinity);
            if (known[row]?.[col + 1]) horizontalKnown.push(distances[row]?.[col + 1] ?? Infinity);
            if (known[row - 1]?.[col]) verticalKnown.push(distances[row - 1]?.[col] ?? Infinity);
            if (known[row + 1]?.[col]) verticalKnown.push(distances[row + 1]?.[col] ?? Infinity);
            const a = horizontalKnown.length > 0 ? Math.min(...horizontalKnown) : Infinity;
            const b = verticalKnown.length > 0 ? Math.min(...verticalKnown) : Infinity;
            if (!Number.isFinite(a) && !Number.isFinite(b)) continue;

            let candidate: number;
            let bothKnown = false;
            if (Number.isFinite(a) && Number.isFinite(b)) {
                bothKnown = true;
                const discriminant = 2 * spacing * spacing - (a - b) * (a - b);
                candidate =
                    discriminant >= 0
                        ? (a + b + Math.sqrt(discriminant)) / 2
                        : Math.min(a, b) + spacing;
            } else {
                candidate = (Number.isFinite(a) ? a : b) + spacing;
            }

            const previous = distances[row]?.[col] ?? Infinity;
            if (candidate < previous - 1e-15) {
                (distances[row] as number[])[col] = candidate;
                front.push({ row, col, distance: candidate });
                yield {
                    stepNumber: step,
                    entities: makeCells(size, distances, known, front, [row, col]),
                    edges: [],
                    description: bothKnown
                        ? `Neighbor (${row}, ${col}) solves the two-sided Eikonal quadratic from ${a.toFixed(3)} and ${b.toFixed(3)} to ${candidate.toFixed(3)}.`
                        : `Neighbor (${row}, ${col}) steps one spacing from the single known direction to ${candidate.toFixed(3)}.`,
                    codeLineNumber: firstUpdate ? 4 : 5,
                    layout: "grid",
                    meta: meta([row, col], {
                        a: Number.isFinite(a) ? a : -1,
                        b: Number.isFinite(b) ? b : -1,
                    }),
                };
                step += 1;
                firstUpdate = false;
            }
        }
    }

    let maxDistance = 0;
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const value = distances[row]?.[col] ?? 0;
            if (value > maxDistance) maxDistance = value;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(size, distances, known, front, null),
        edges: [],
        description: `Front exhausted after ${settled} settled cells; the maximum distance is ${maxDistance.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(null, { maxDistance, complete: true }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a fire spreading at a constant speed from one cell. The time a cell ignites is the shortest time any path from the source can reach it, and in the continuous limit that time is the Euclidean distance. The fast marching method processes cells in the order they ignite, exactly like Dijkstra, but when it updates a neighbor it uses the known times above, below, left, and right to estimate the diagonal arrival time instead of adding a fixed edge weight. That local quadratic is what turns a graph search into a solver for the Eikonal equation.",
        invariants: [
            "Every settled cell has its final distance and is never updated again.",
            "Tentative distances never increase; each update only relaxes a cell downward.",
            "Settled distances are popped in nondecreasing order like Dijkstra.",
            "Along a grid axis the update collapses to adding exactly one spacing.",
        ],
        correctness:
            "The Eikonal equation with unit speed has the viscosity solution T(x) = distance to the source. The upwind discretization takes, in each coordinate, the smallest known neighbor value, so information only flows from smaller to larger values. Because the front is processed in increasing order, when a cell is popped every neighbor that could lower it is already settled, which is the same exchange argument that proves Dijkstra's algorithm. Solving the one-sided quadratic gives the exact Euclidean increment on axis-aligned paths and the correct first-order diagonal increment elsewhere. The discrete solution therefore converges to the true distance as the spacing vanishes, and it is never below the true distance because each update is a shortest path in the discrete graph with diagonal cost bounded by the quadratic.",
        complexityRationale:
            "There are N^2 cells and each is settled once. With a binary heap the front operations cost O(log N^2) each, giving O(N^2 log N). This implementation scans the front linearly, which is O(N^2) per pop and O(N^4) overall, but the grid is kept small. Distances and flags each need O(N^2) storage.",
        uses: [
            "Computing signed distance fields for level sets and shape analysis",
            "Seismic first-arrival times and wavefront propagation",
            "Robot path planning and medical image segmentation",
        ],
        references: [
            "Sethian, A fast marching level set method for monotonically advancing fronts, 1996",
            "Sethian and Vladimirsky, Ordered upwind methods for static Hamilton-Jacobi equations, 2001",
            "Osher and Fedkiw, Level Set Methods and Dynamic Implicit Surfaces, Chapter 7",
        ],
        workedExample:
            "On a 5 by 5 grid with the source in the middle, the four cells next to the source get distance one from the single known direction. The diagonal neighbor of the source has two known neighbors, both at distance one, so the quadratic is d^2 - 2d + 0.5 = 0, giving d = 1 + sqrt(1/2) = 1.707, close to the true Euclidean distance sqrt(2) = 1.414 but larger, which is the expected first-order overestimate.",
    },
    id: "fast-marching-method",
    name: "Fast Marching Method",
    category: "numerical-optimization",
    complexity: { time: "O(N^2 log N) with a heap", space: "O(N^2)" },
    defaultInput: { size: 9 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the distance grid with the source at zero and every other cell at infinity",
        "insert the source into the narrow-band front",
        "while the front is not empty, pop its smallest tentative cell",
        "settle that cell and mark its distance final",
        "for each unsettled neighbor gather the known distances on its row and column",
        "solve the local Eikonal equation and keep the smaller tentative distance",
        "done: report the distance field",
    ],
};

export default module;
