/**
 * two-opt-tsp.ts – 2-Opt Local Search for the Traveling Salesman
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start from a nearest-neighbor tour, then repeatedly try to shorten it by
 * removing two edges and reconnecting the four endpoints the other way. In a
 * tour this is exactly reversing one contiguous segment: if the tour visits
 * a, b, ..., c, d and we cut a-b and c-d, reconnecting as a-c and b-d is the
 * same as flipping the segment b, ..., c. The move is kept only when it lowers
 * the total length, and the scan repeats until no pair improves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2) for the pair scan, O(n^2) per improvement pass
 *   Space: O(n^2) for the distance matrix and O(n) for the tour
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tour edges are BLUE (path); the candidate cut edges are GOLD (comparing).
 *   - The reversed segment is highlighted before the next scan.
 *   - Meta reports the tour, its length, and the best delta found.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The tour is always a permutation of the cities.
 *   - The length never increases; a move is applied only when its delta < 0.
 *   - The final tour is 2-opt optimal: no single reversal improves it.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_CITIES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_DISTANCES: number[][] = [
    [0, 4, 8, 9, 12, 5],
    [4, 0, 5, 7, 9, 6],
    [8, 5, 0, 3, 5, 10],
    [9, 7, 3, 0, 4, 11],
    [12, 9, 5, 4, 0, 7],
    [5, 6, 10, 11, 7, 0],
];

function readInput(input: unknown): { cities: string[]; distances: number[][] } {
    const task = (input as { cities?: unknown; distances?: unknown } | null) ?? {};
    const cities =
        Array.isArray(task.cities) && task.cities.length >= 2
            ? task.cities.map(String)
            : DEFAULT_CITIES;
    const n = cities.length;
    const raw = task.distances;
    const valid =
        Array.isArray(raw) &&
        raw.length === n &&
        raw.every(
            (row) =>
                Array.isArray(row) &&
                row.length === n &&
                row.every((x) => Number.isFinite(Number(x))),
        );
    if (!valid)
        return { cities: [...DEFAULT_CITIES], distances: DEFAULT_DISTANCES.map((row) => [...row]) };
    const distances = (raw as unknown[][]).map((row) => row.map((x) => Math.max(0, Number(x))));
    for (let i = 0; i < n; i++) {
        distances[i][i] = 0;
        for (let j = i + 1; j < n; j++) {
            const mean = (distances[i][j] + distances[j][i]) / 2;
            distances[i][j] = mean;
            distances[j][i] = mean;
        }
    }
    return { cities, distances };
}

function tourLength(tour: number[], distances: number[][]): number {
    let total = 0;
    for (let i = 0; i < tour.length; i++) total += distances[tour[i]][tour[(i + 1) % tour.length]];
    return total;
}

function nearestNeighborTour(distances: number[][]): number[] {
    const n = distances.length;
    const tour = [0];
    const unvisited = new Set(Array.from({ length: n - 1 }, (_, i) => i + 1));
    while (unvisited.size > 0) {
        const last = tour[tour.length - 1];
        let best = -1;
        for (const v of unvisited) {
            if (best === -1 || distances[last][v] < distances[last][best]) best = v;
        }
        tour.push(best);
        unvisited.delete(best);
    }
    return tour;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { cities, distances } = readInput(input);
    const n = cities.length;
    const nodes = makeGraphNodes(cities);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = [];
    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            edges.push({
                id: `edge-${cities[i]}-${cities[j]}`,
                sourceId: `node-${cities[i]}`,
                targetId: `node-${cities[j]}`,
                label: String(distances[i][j]),
                state: "idle",
                directed: false,
            });
        }
    }
    let tour: number[] = [];
    let step = 0;
    let iteration = 0;

    const paint = (candidate: [number, number] | null): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const index of tour) {
            const node = byId.get(`node-${cities[index]}`);
            if (node) node.state = "visited";
        }
        if (candidate) {
            for (const index of candidate) {
                const node = byId.get(`node-${cities[index]}`);
                if (node) node.state = "comparing";
            }
        }
        for (const edge of edges) edge.state = "idle";
        for (let i = 0; i < tour.length; i++) {
            const a = Math.min(tour[i], tour[(i + 1) % tour.length]);
            const b = Math.max(tour[i], tour[(i + 1) % tour.length]);
            const edge = edges.find((e) => e.id === `edge-${cities[a]}-${cities[b]}`);
            if (edge) edge.state = "path";
        }
        if (candidate) {
            const [i, j] = candidate;
            for (const [a, b] of [
                [tour[i], tour[(i + 1) % tour.length]],
                [tour[j], tour[(j + 1) % tour.length]],
            ]) {
                const lo = Math.min(a, b);
                const hi = Math.max(a, b);
                const edge = edges.find((e) => e.id === `edge-${cities[lo]}-${cities[hi]}`);
                if (edge) edge.state = "comparing";
            }
        }
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            cities: cities.join(","),
            tour: tour.map((i) => cities[i]).join("→"),
            length: tour.length === n ? Math.round(tourLength(tour, distances) * 1000) / 1000 : 0,
            iteration,
            ...meta,
        },
    });

    paint(null);
    yield snap(`2-opt on ${n} cities; no tour yet.`, 0);

    tour = nearestNeighborTour(distances);
    paint(null);
    yield snap(
        `Nearest-neighbor tour ${tour.map((i) => cities[i]).join("→")} has length ${tourLength(tour, distances)}.`,
        1,
    );

    for (;;) {
        iteration += 1;
        paint(null);
        yield snap(`Iteration ${iteration}: scan every pair of tour edges.`, 2);

        let bestDelta = 0;
        let bestPair: [number, number] | null = null;
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                if (j === i + 1 || (i === 0 && j === n - 1)) continue;
                const a = tour[i];
                const b = tour[(i + 1) % n];
                const c = tour[j];
                const d = tour[(j + 1) % n];
                const delta = distances[a][c] + distances[b][d] - distances[a][b] - distances[c][d];
                if (delta < bestDelta - 1e-9) {
                    bestDelta = delta;
                    bestPair = [i, j];
                }
            }
        }

        paint(bestPair);
        yield snap(
            bestPair
                ? `Best reversal cuts ${cities[tour[bestPair[0]]]}–${cities[tour[(bestPair[0] + 1) % n]]} and ${cities[tour[bestPair[1]]]}–${cities[tour[(bestPair[1] + 1) % n]]} for delta ${bestDelta.toFixed(3)}.`
                : `No pair lowers the length; the best delta is ${bestDelta.toFixed(3)}.`,
            3,
            {
                bestDelta: Math.round(bestDelta * 1000) / 1000,
                candidate: bestPair ? bestPair.join(",") : "",
            },
        );

        if (bestPair && bestDelta < -1e-9) {
            const [i, j] = bestPair;
            const segment = tour.slice(i + 1, j + 1).reverse();
            tour.splice(i + 1, j - i, ...segment);
            paint(null);
            yield snap(
                `Apply the reversal; the tour is now ${tour.map((k) => cities[k]).join("→")} with length ${tourLength(tour, distances)}.`,
                4,
                { applied: true },
            );
        } else {
            yield snap("No improving 2-opt move remains, so this tour is 2-opt optimal.", 4, {
                localOptimum: true,
            });
            break;
        }
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: tour ${tour.map((i) => cities[i]).join("→")} with length ${tourLength(tour, distances)}.`,
        5,
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "two-opt-tsp",
    name: "2-Opt TSP Local Search",
    category: "graph",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: { cities: DEFAULT_CITIES, distances: DEFAULT_DISTANCES },
    visualType: "graph",
    run,
    pseudocode: [
        "build a tour with the nearest-neighbor rule",
        "repeat the improvement loop",
        "for every pair of nonadjacent tour edges (a, b) and (c, d)",
        "compute delta = d(a, c) + d(b, d) - d(a, b) - d(c, d)",
        "if the best delta is negative, reverse the segment between the cuts; otherwise stop: no reversal improves the tour",
        "done: report the 2-opt optimal tour and its length",
    ],
    education: {
        intuition:
            "A tour is a loop, and a bad tour usually crosses itself or makes a long detour. Cutting two edges and reconnecting the pieces the other way untangles that detour. Because the reconnection is just a reversal of one stretch of the tour, trying every pair of cuts is cheap, and repeating until nothing helps settles into a local optimum that is usually far better than nearest neighbor alone.",
        invariants: [
            "The tour always contains every city exactly once.",
            "The tour length never increases across an applied move.",
            "The final scan finds no pair of cuts with negative delta.",
        ],
        correctness:
            "For cuts after positions i and j, the old edges are (t_i, t_{i+1}) and (t_j, t_{j+1}) and the only way to keep a single tour after removing them is to reconnect as (t_i, t_j) and (t_{i+1}, t_{j+1}), which is exactly reversing the segment between the cuts. The delta formula is the exact change in length for that reconnection, so accepting only negative deltas cannot increase the length. Lengths are bounded below by zero and strictly decrease on each accepted move, so the process terminates at a tour with no improving reversal.",
        complexityRationale:
            "A scan examines O(n^2) pairs of cuts, each in constant time, and rebuilding the tour after a move costs O(n). There are at most O(n^2) accepted moves in the worst case if each move reduces the discrete length by at least one, giving O(iterations * n^2) time. The distance matrix dominates storage at O(n^2), with O(n) for the tour.",
        uses: [
            "Post-processing heuristic tours from nearest neighbor or greedy construction",
            "A building block inside Lin–Kernighan and iterated local search",
            "Quick routing improvements for delivery and circuit layouts",
        ],
        references: [
            "Croes, A Method for Solving Traveling-Salesman Problems, Operations Research (1958)",
            "Lin and Kernighan, An Effective Heuristic Algorithm for the Traveling-Salesman Problem, Operations Research (1973)",
            "Applegate, Bixby, Chvatal, and Cook, The Traveling Salesman Problem: A Computational Study, Princeton University Press (2006)",
        ],
        workedExample:
            "Put four cities on the corners of a unit square, so the sides are 1 and the diagonals are sqrt(2). The tour A→C→B→D→A has length 2 + 2 sqrt(2) ≈ 4.828. Cutting A–C and B–D and reversing the middle segment gives A→B→C→D→A, with delta 1 + 1 - sqrt(2) - sqrt(2) ≈ -0.828, so the square's perimeter tour of length 4 is accepted.",
    },
};

export default module;
