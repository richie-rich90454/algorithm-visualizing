/**
 * heat-method.ts – Geodesic Distance by the Heat Method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The heat method computes shortest-path (geodesic) distances in three stages:
 *
 *   1. Heat diffusion. Place a unit source at the start and solve
 *      (I + t·L) u = δ for a short time t. The heat spreads locally.
 *   2. Gradient. On every edge compute ∇u, then normalize it to a unit vector
 *      X pointing downhill. X approximates the direction of shortest travel.
 *   3. Poisson. Solve L·φ = div X. The solution is (up to a constant) the
 *      geodesic distance, because the divergence of the unit direction field
 *      is the Laplacian of the distance function.
 *
 * Finally d(i) = max(φ) − φ(i) makes the source distance zero, and the path is
 * traced from the target by ascending φ.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((k_heat + k_poisson) · V)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The start is YELLOW (comparing) and the target GREEN (sorted).
 *   - Cells touched by the diffusion are BLUE (visited).
 *   - The traced path is CYAN (path).
 *   - Labels show heat, then distance, rounded for readability.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Two sparse linear solves, no priority queue.
 *   - Robust to noisy edge lengths; the gradient normalization is key.
 *   - Accurate when the Jacobi solves have converged.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HeatInput {
    width?: number;
    height?: number;
    start?: [number, number];
    target?: [number, number];
    time?: number;
    heatIterations?: number;
    poissonIterations?: number;
}

/**
 * The heat method generator.
 *
 * @param input `{ width, height, start, target, time, heatIterations, poissonIterations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HeatInput | null) ?? {};
    const width = task.width ?? 7;
    const height = task.height ?? 7;
    const start = task.start ?? [0, 0];
    const target = task.target ?? [6, 6];
    const time = task.time ?? 1;
    const heatIterations = Math.max(1, task.heatIterations ?? 120);
    const poissonIterations = Math.max(1, task.poissonIterations ?? 1000);

    const size = width * height;
    const index = (x: number, y: number): number => y * width + x;
    const startIndex = index(start[0], start[1]);
    const targetIndex = index(target[0], target[1]);

    const neighbors: number[][] = Array.from({ length: size }, () => []);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const here = index(x, y);
            for (const [dx, dy] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
            ]) {
                const nx = x + (dx ?? 0);
                const ny = y + (dy ?? 0);
                if (nx >= 0 && ny >= 0 && nx < width && ny < height) {
                    neighbors[here]?.push(index(nx, ny));
                }
            }
        }
    }
    const degree = neighbors.map((list) => list.length);

    // Directed gradient entries X[i→j], antisymmetric.
    const gradient = new Map<string, number>();

    let step = 0;
    let phase = "heat";
    let iteration = 0;
    let pathCells = new Set<number>();
    let distances = new Array<number>(size).fill(0);
    let path: number[] = [];

    const cells = (values: number[]): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const here = index(x, y);
                const value = values[here] ?? 0;
                let state: EntityState = "unvisited";
                let label = "";
                if (here === startIndex) {
                    state = "comparing";
                    label = "S";
                } else if (here === targetIndex) {
                    state = "sorted";
                    label = "G";
                } else if (pathCells.has(here)) {
                    state = "path";
                    label = "P";
                } else if (phase === "heat" && value > 0.02) {
                    state = "visited";
                    label = value.toFixed(1);
                } else if (phase === "distance") {
                    state = "unvisited";
                    label = value.toFixed(1);
                } else if (phase === "field" && Math.abs(value) > 0.05) {
                    state = "active";
                    label = value.toFixed(1);
                }
                entities.push({
                    id: `cell-${x}-${y}`,
                    type: "cell" as const,
                    label,
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: y, col: x },
                });
            }
        }
        return entities;
    };

    const snapshot = (
        message: string,
        line: number,
        values: number[],
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(values),
        edges: [],
        description: message,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            phase,
            iteration,
            distanceTarget: Number((distances[targetIndex] ?? 0).toFixed(6)),
            distanceStart: Number((distances[startIndex] ?? 0).toFixed(6)),
            path: [...path],
        },
    });

    // ------------------------------------------------------------------
    // 1. Heat diffusion: (I + t·L) u = δ.
    // ------------------------------------------------------------------
    phase = "heat";
    const delta = new Array<number>(size).fill(0);
    delta[startIndex] = 1;
    let heat = new Array<number>(size).fill(0);

    yield snapshot(
        `Unit heat source placed at (${start[0]}, ${start[1]}) – solving (I + t·L)u = δ.`,
        0,
        heat,
    );
    step += 1;

    for (let iter = 0; iter < heatIterations; iter += 1) {
        iteration = iter + 1;
        const next = heat.map((_, here) => {
            let neighborSum = 0;
            for (const other of neighbors[here] ?? []) {
                neighborSum += heat[other] ?? 0;
            }
            return ((delta[here] ?? 0) + time * neighborSum) /
                (1 + time * (degree[here] ?? 0));
        });
        heat = next;
        if (iter % 20 === 19 || iter === heatIterations - 1) {
            yield snapshot(
                `Heat diffusion, Jacobi sweep ${iter + 1}: the source warms its neighborhood.`,
                1,
                heat,
            );
            step += 1;
        }
    }

    // ------------------------------------------------------------------
    // 2. Gradient and divergence of the normalized direction field.
    // ------------------------------------------------------------------
    phase = "field";
    for (let here = 0; here < size; here += 1) {
        for (const other of neighbors[here] ?? []) {
            if (other < here) {
                continue;
            }
            const difference = (heat[other] ?? 0) - (heat[here] ?? 0);
            const magnitude = Math.abs(difference);
            const value = magnitude < 1e-9 ? 0 : -difference / magnitude;
            gradient.set(`${here}-${other}`, value);
            gradient.set(`${other}-${here}`, -value);
        }
    }

    const gradientMagnitudes = new Array<number>(size).fill(0);
    for (let here = 0; here < size; here += 1) {
        let sum = 0;
        for (const other of neighbors[here] ?? []) {
            sum += Math.abs(gradient.get(`${here}-${other}`) ?? 0);
        }
        gradientMagnitudes[here] = sum;
    }

    yield snapshot(
        "Gradient of the heat kernel computed on every edge.",
        2,
        gradientMagnitudes,
    );
    step += 1;

    yield snapshot(
        "Each gradient normalized to unit length, pointing downhill.",
        3,
        gradientMagnitudes,
    );
    step += 1;

    const divergence = new Array<number>(size).fill(0);
    for (let here = 0; here < size; here += 1) {
        let sum = 0;
        for (const other of neighbors[here] ?? []) {
            sum += gradient.get(`${here}-${other}`) ?? 0;
        }
        divergence[here] = sum;
    }

    yield snapshot(
        "Divergence of the unit field at every vertex.",
        4,
        divergence,
    );
    step += 1;

    // ------------------------------------------------------------------
    // 3. Poisson solve: L·φ = div X, with the mean removed each sweep.
    // ------------------------------------------------------------------
    phase = "distance";
    let potential = new Array<number>(size).fill(0);
    for (let iter = 0; iter < poissonIterations; iter += 1) {
        iteration = iter + 1;
        const next = potential.map((_, here) => {
            let neighborSum = 0;
            for (const other of neighbors[here] ?? []) {
                neighborSum += potential[other] ?? 0;
            }
            const deg = degree[here] ?? 1;
            return ((divergence[here] ?? 0) + neighborSum) / deg;
        });
        const mean = next.reduce((sum, value) => sum + value, 0) / size;
        potential = next.map((value) => value - mean);

        if (iter % 100 === 99 || iter === poissonIterations - 1) {
            distances = potential.map((value) => {
                const maximum = Math.max(...potential);
                return maximum - value;
            });
            yield snapshot(
                `Poisson solve, Jacobi sweep ${iter + 1}: the distance field takes shape.`,
                5,
                distances,
            );
            step += 1;
        }
    }

    const maximum = Math.max(...potential);
    distances = potential.map((value) => maximum - value);

    yield snapshot(
        `Distances shift so the source is zero – d(target) = ${(distances[targetIndex] ?? 0).toFixed(2)}.`,
        6,
        distances,
    );
    step += 1;

    // ------------------------------------------------------------------
    // 4. Trace the path from the target by ascending φ.
    // ------------------------------------------------------------------
    const trace: number[] = [targetIndex];
    let cursor = targetIndex;
    while (cursor !== startIndex && trace.length <= size) {
        let best = cursor;
        for (const other of neighbors[cursor] ?? []) {
            if ((potential[other] ?? -Infinity) > (potential[best] ?? -Infinity)) {
                best = other;
            }
        }
        if (best === cursor) {
            break;
        }
        cursor = best;
        trace.push(cursor);
    }
    path = trace;

    for (let index = 0; index < trace.length; index += 1) {
        pathCells = new Set(trace.slice(0, index + 1));
        const here = trace[index] as number;
        yield snapshot(
            `Trace step ${index + 1}: ascend to vertex ${here}.`,
            7,
            distances,
        );
        step += 1;
    }

    yield snapshot(
        `Done – the heat method places the target at distance ${(distances[targetIndex] ?? 0).toFixed(2)} with a ${trace.length - 1}-step path.`,
        8,
        distances,
    );
}

/** The heat method module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Heat radiating from a point spreads along the shortest routes first. If we let a tiny amount of heat diffuse, the direction of steepest decrease of the heat is the direction of travel. Normalizing that direction and taking its divergence turns the problem into a Poisson equation whose solution is distance.",
        invariants: [
            "The heat kernel is positive and decays away from the source.",
            "The normalized gradient has unit length on every non-flat edge.",
            "The distance field differs from φ only by a constant shift.",
        ],
        correctness:
            "For the true distance d, |∇d| = 1 and Δd = div(∇d/|∇d|). The algorithm approximates ∇d by the normalized gradient of a short-time heat kernel, then solves Δφ = div X. Since X approximates the unit direction field of d, φ approximates d up to an additive constant, fixed by shifting so the source is zero.",
        complexityRationale:
            "Each Jacobi sweep touches every vertex and its constant-degree neighbors, so one sweep is O(V). With k_heat + k_poisson sweeps the total is O((k_heat + k_poisson)·V). The heat, potential, divergence and distance arrays each hold V entries, O(V) space.",
        uses: [
            "Geodesic distances on meshes and terrains",
            "Shape analysis and texture mapping",
            "Fast distance fields for path planning on grids",
        ],
        references: [
            "Crane, Weischedel and Wardetzky, Geodesics in Heat: A New Approach to Computing Distance Based on Heat Flow, 2013",
            "Strang, Computational Science and Engineering, 2007",
        ],
        workedExample:
            "On a 7×7 grid with the source at the corner, the heat kernel decays diagonally. The normalized gradient points away from the corner, its divergence is positive at the source and negative at the far corner, and the Poisson solution decreases smoothly toward the opposite corner. Shifting by the maximum gives a distance of about 12 at (6,6), matching the Manhattan distance.",
    },
    id: "heat-method",
    name: "Heat Method for Geodesic Distance",
    category: "shortest-path",
    complexity: { time: "O((k_heat + k_poisson) · V)", space: "O(V)" },
    defaultInput: {
        width: 7,
        height: 7,
        start: [0, 0],
        target: [6, 6],
        time: 1,
        heatIterations: 120,
        poissonIterations: 1000,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "place a unit heat source at the start vertex",
        "solve (I + t·L) u = δ by Jacobi iterations",
        "compute the gradient of u on every edge",
        "normalize each gradient to unit length pointing downhill",
        "compute the divergence of that unit field at each vertex",
        "solve L·φ = divergence by Jacobi iterations",
        "shift φ so its maximum is zero at the source: d = max φ − φ",
        "trace the path from the target by ascending φ",
        "done: report the distance and the path",
    ],
};

export default module;
