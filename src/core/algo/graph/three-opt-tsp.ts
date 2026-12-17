/**
 * three-opt-tsp.ts – 3-Opt TSP Local Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * 3-opt generalizes 2-opt by cutting three tour edges at once. Three cuts
 * split the tour into four segments, and there are seven ways to stitch them
 * back together besides the original. Two of those are ordinary 2-opt moves;
 * the rest can escape local optima that 2-opt cannot, because they rearrange
 * two segments instead of merely reversing one. The search scans every triple
 * of cuts, applies the best improving reconnection, and repeats until none is
 * left.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^4) – O(n^3) triples times O(n) per tour check
 *   Space: O(n^2) for the distance matrix and O(n) for the tour
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tour edges are BLUE (path); the three cut edges are RED (swapped).
 *   - Rewired edges flash YELLOW (active) before the tour is updated.
 *   - Meta reports the tour, its length, and the best delta of each pass.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The tour stays a permutation of the cities.
 *   - The length never increases; a move is applied only when its delta < 0.
 *   - The final tour admits no improving move in the array formulation.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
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
    for (let i = 0; i < n; i += 1) {
        distances[i]![i] = 0;
        for (let j = i + 1; j < n; j += 1) {
            const mean = (distances[i]![j]! + distances[j]![i]!) / 2;
            distances[i]![j] = mean;
            distances[j]![i] = mean;
        }
    }
    return { cities, distances };
}

function tourLength(tour: number[], distances: number[][]): number {
    let total = 0;
    for (let i = 0; i < tour.length; i += 1)
        total += distances[tour[i]!]![tour[(i + 1) % tour.length]!]!;
    return total;
}

const reversed = (list: number[]): number[] => [...list].reverse();

interface Candidate {
    tour: number[];
    delta: number;
    cuts: [number, number, number];
    variant: number;
}

function bestThreeOpt(tour: number[], distances: number[][]): Candidate | null {
    const n = tour.length;
    const current = tourLength(tour, distances);
    let best: Candidate | null = null;
    for (let a = 0; a < n - 3; a += 1) {
        for (let b = a + 1; b < n - 2; b += 1) {
            for (let c = b + 1; c < n - 1; c += 1) {
                const A = tour.slice(0, a + 1);
                const B = tour.slice(a + 1, b + 1);
                const C = tour.slice(b + 1, c + 1);
                const D = tour.slice(c + 1);
                let variant = 0;
                for (const order of ["BC", "CB"] as const) {
                    for (const flipB of [false, true]) {
                        for (const flipC of [false, true]) {
                            variant += 1;
                            if (order === "BC" && !flipB && !flipC) continue;
                            const segB = flipB ? reversed(B) : B;
                            const segC = flipC ? reversed(C) : C;
                            const candidate =
                                order === "BC"
                                    ? [...A, ...segB, ...segC, ...D]
                                    : [...A, ...segC, ...segB, ...D];
                            const delta = tourLength(candidate, distances) - current;
                            if (best === null || delta < best.delta) {
                                best = { tour: candidate, delta, cuts: [a, b, c], variant };
                            }
                        }
                    }
                }
            }
        }
    }
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { cities, distances } = readInput(input);
    const n = cities.length;
    const nodes = makeGraphNodes(cities);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    interface TourEdge {
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }
    const edges: TourEdge[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            edges.push({
                id: `edge-${cities[i]}-${cities[j]}`,
                sourceId: `node-${cities[i]}`,
                targetId: `node-${cities[j]}`,
                label: String(distances[i]![j]),
                state: "idle",
                directed: false,
            });
        }
    }
    const edgeId = (a: number, b: number): string => {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        return `edge-${cities[lo]}-${cities[hi]}`;
    };

    const nearestNeighbor = (): number[] => {
        const tour = [0];
        const unvisited = new Set(Array.from({ length: n - 1 }, (_, i) => i + 1));
        while (unvisited.size > 0) {
            const last = tour[tour.length - 1] as number;
            let pick = -1;
            for (const v of [...unvisited].sort((x, y) => x - y)) {
                if (pick === -1 || distances[last]![v]! < distances[last]![pick]!) pick = v;
            }
            tour.push(pick);
            unvisited.delete(pick);
        }
        return tour;
    };

    let tour = nearestNeighbor();
    let iteration = 0;
    let improvements = 0;
    let step = 0;

    const snap = (
        message: string,
        line: number,
        cutEdges: string[] = [],
        activeEdges: string[] = [],
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) node.state = "unvisited";
        for (const city of tour) {
            const node = byId.get(`node-${cities[city]}`);
            if (node) node.state = "visited";
        }
        for (const edge of edges) edge.state = "idle";
        for (let i = 0; i < tour.length; i += 1) {
            const id = edgeId(tour[i]!, tour[(i + 1) % tour.length]!);
            const edge = edges.find((e) => e.id === id);
            if (edge) edge.state = "path";
        }
        for (const id of cutEdges) {
            const edge = edges.find((e) => e.id === id);
            if (edge) edge.state = "swapped";
        }
        for (const id of activeEdges) {
            const edge = edges.find((e) => e.id === id);
            if (edge) edge.state = "active";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                iteration,
                tour: tour.map((v) => cities[v]!),
                tourLength: tourLength(tour, distances),
                improvements,
                ...extra,
            },
        };
    };

    yield snap(
        `Nearest-neighbor tour ${tour.map((v) => cities[v]).join(" -> ")} (length ${tourLength(tour, distances)}).`,
        0,
    );
    step += 1;

    for (;;) {
        iteration += 1;
        yield snap(`Pass ${iteration}: scan all triples of tour edges.`, 1);
        step += 1;

        const best = bestThreeOpt(tour, distances);
        if (!best) {
            break;
        }

        const cutEdges = [
            edgeId(tour[best.cuts[0]]!, tour[best.cuts[0] + 1]!),
            edgeId(tour[best.cuts[1]]!, tour[best.cuts[1] + 1]!),
            edgeId(tour[best.cuts[2]]!, tour[best.cuts[2] + 1]!),
        ];
        yield snap(
            `Best triple cuts after positions ${best.cuts.join(", ")}, splitting the tour into four segments.`,
            2,
            cutEdges,
        );
        step += 1;
        yield snap(
            `Evaluated 7 reconnections for this triple; variant ${best.variant} wins.`,
            3,
            cutEdges,
        );
        step += 1;
        yield snap(
            `Best delta is ${best.delta.toFixed(2)} (length ${tourLength(best.tour, distances)}).`,
            4,
            cutEdges,
        );
        step += 1;

        if (best.delta >= -1e-9) {
            yield snap(
                "Best delta is non-negative, so the tour is already locally optimal.",
                5,
                cutEdges,
                [],
                {
                    bestDelta: best.delta,
                },
            );
            step += 1;
            break;
        }

        const nextEdges: string[] = [];
        for (let i = 0; i < best.tour.length; i += 1) {
            const id = edgeId(best.tour[i]!, best.tour[(i + 1) % best.tour.length]!);
            if (!cutEdges.includes(id)) nextEdges.push(id);
        }
        tour = best.tour;
        improvements += 1;
        yield snap(
            `Apply the move; tour length drops to ${tourLength(tour, distances)}.`,
            5,
            [],
            nextEdges,
            {
                bestDelta: best.delta,
            },
        );
        step += 1;
    }

    yield snap(
        `3-opt local optimum: ${tour.map((v) => cities[v]).join(" -> ")} (length ${tourLength(tour, distances)}).`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "three-opt-tsp",
    name: "3-Opt TSP Local Search",
    category: "graph",
    complexity: { time: "O(n^4) per pass", space: "O(n^2)" },
    defaultInput: {
        cities: DEFAULT_CITIES,
        distances: DEFAULT_DISTANCES,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from a nearest-neighbor tour",
        "for each triple of tour edges (a, b, c):",
        "  remove the three edges, splitting the tour into four segments",
        "  try all 7 ways to reconnect the segments",
        "  keep the reconnection with the best negative delta",
        "apply the best improving move and repeat",
        "done: no 3-opt move improves the tour",
    ],
    education: {
        intuition:
            "2-opt only reverses one segment, so it can get stuck when the improving change needs two segments moved at once. 3-opt removes three edges and reconnects the pieces in any of seven non-original ways, which subsumes 2-opt and adds genuinely new rearrangements. The price is a much larger neighborhood to scan.",
        invariants: [
            "The candidate tour is always a permutation of the cities.",
            "A move is applied only when its length delta is strictly negative.",
            "Tour length is non-increasing across passes.",
            "Every 2-opt move appears among the seven 3-opt reconnections.",
        ],
        correctness:
            "Cutting three edges of a cycle yields four paths, and any reconnection must join their endpoints into one cycle again. The seven non-original pairings enumerate exactly those joins, so the scan considers every 3-opt move in the array formulation. Since only negative deltas are kept and each move strictly decreases length, the process cannot cycle. A finite number of tours means it halts, and it halts only when no triple yields an improvement, which is the definition of a 3-opt local optimum.",
        complexityRationale:
            "There are O(n^3) triples of cut positions and each of the seven candidates costs O(n) to build and measure, so one pass is O(n^4). The number of passes is bounded by the number of distinct tour lengths that can occur. The distance matrix is the dominant O(n^2) storage.",
        uses: [
            "Improving tours when 2-opt stalls",
            "The inner loop of iterated local search and Lin-Kernighan-style solvers",
            "Teaching the trade-off between neighborhood size and solution quality",
            "Vehicle routing and circuit layout post-processing",
        ],
        references: [
            "Lin, Computer Solutions of the Traveling Salesman Problem, 1965",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, local search",
            "Applegate, Bixby, Chvatal, and Cook, The Traveling Salesman Problem: A Computational Study, 2006",
        ],
        workedExample:
            "Starting from a nearest-neighbor tour, one pass may cut edges A-B, C-D, E-F and rejoin them as A-D, C-E, B-F. That single move can be better than any pair reversal, which is exactly the case 2-opt cannot fix. The next pass evaluates every triple again and finds no negative delta, so the tour is reported as a 3-opt local optimum.",
    },
};

export default module;
