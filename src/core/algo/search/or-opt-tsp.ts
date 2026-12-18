/**
 * or-opt-tsp.ts – Or-opt Local Search for the Traveling Salesman
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * 2-opt only reverses a stretch of the tour. Or-opt adds a relocation move:
 * lift a short segment of one, two, or three consecutive cities out of the
 * tour and reinsert it somewhere else, in either orientation. Relocating a
 * city is exactly the move that fixes a tour where one city sits between the
 * wrong pair of neighbors, a case 2-opt cannot repair without disturbing the
 * rest of the order. The search tries every segment and every reinsertion gap,
 * applies the best improving move, and restarts until no relocation helps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2 * s) for n cities and maximum segment length s
 *   Space: O(n^2) for the distance matrix and O(n) for the tour
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tour edges are BLUE (path); the lifted segment is GOLD (comparing).
 *   - The reinsertion gap is highlighted before the next scan.
 *   - Meta reports the tour, its length, and the best length change found.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The tour is always a permutation of the cities.
 *   - The length never increases; a move is applied only when its delta < 0.
 *   - The final tour is Or-opt optimal: no segment relocation improves it.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const DEFAULT_CITIES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_DISTANCES: number[][] = [
    [0, 2, 5, 3, 7, 4],
    [2, 0, 3, 4, 5, 6],
    [5, 3, 0, 3, 2, 5],
    [3, 4, 3, 0, 4, 2],
    [7, 5, 2, 4, 0, 4],
    [4, 6, 5, 2, 4, 0],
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
    if (!valid) {
        return { cities: [...DEFAULT_CITIES], distances: DEFAULT_DISTANCES.map((row) => [...row]) };
    }
    const distances = (raw as unknown[][]).map((row) => row.map((x) => Math.max(0, Number(x))));
    for (let i = 0; i < n; i += 1) {
        distances[i]![i] = 0;
        for (let j = i + 1; j < n; j += 1) {
            const mean = ((distances[i]![j] as number) + (distances[j]![i] as number)) / 2;
            distances[i]![j] = mean;
            distances[j]![i] = mean;
        }
    }
    return { cities, distances };
}

function tourLength(tour: number[], distances: number[][]): number {
    let total = 0;
    for (let i = 0; i < tour.length; i += 1) {
        total += distances[tour[i] as number]?.[tour[(i + 1) % tour.length] as number] ?? 0;
    }
    return total;
}

function nearestNeighborTour(distances: number[][]): number[] {
    const n = distances.length;
    const tour = [0];
    const unvisited = new Set(Array.from({ length: n - 1 }, (_, i) => i + 1));
    while (unvisited.size > 0) {
        const last = tour[tour.length - 1] as number;
        let best = -1;
        for (const v of unvisited) {
            if (best === -1 || (distances[last]?.[v] ?? 0) < (distances[last]?.[best] ?? 0))
                best = v;
        }
        tour.push(best);
        unvisited.delete(best);
    }
    return tour;
}

/** The s cities starting at a cyclic index. */
function segmentOf(tour: number[], start: number, size: number): number[] {
    const out: number[] = [];
    for (let k = 0; k < size; k += 1) out.push(tour[(start + k) % tour.length] as number);
    return out;
}

/** The tour with the cyclic segment removed, order preserved. */
function withoutSegment(tour: number[], start: number, size: number): number[] {
    const n = tour.length;
    const removed = new Set<number>();
    for (let k = 0; k < size; k += 1) removed.add((start + k) % n);
    const out: number[] = [];
    for (let k = 0; k < n; k += 1) if (!removed.has(k)) out.push(tour[k] as number);
    return out;
}

/** Reinsert the segment after rest[gap], optionally reversed. */
function withSegment(rest: number[], segment: number[], gap: number, reversed: boolean): number[] {
    const insert = reversed ? [...segment].reverse() : segment;
    return [...rest.slice(0, gap + 1), ...insert, ...rest.slice(gap + 1)];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { cities, distances } = readInput(input);
    const n = cities.length;
    const maxSegment = Math.max(1, Math.min(3, n - 1));

    const nodes: VisualEntity[] = cities.map((city, index) => {
        const angle = (2 * Math.PI * index) / Math.max(1, n);
        return {
            id: `node-${city}`,
            type: "node" as const,
            label: city,
            value: index,
            state: "idle" as EntityState,
            x: 200 + 150 * Math.cos(angle),
            y: 200 + 150 * Math.sin(angle),
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            edges.push({
                id: `edge-${cities[i]}-${cities[j]}`,
                sourceId: `node-${cities[i]}`,
                targetId: `node-${cities[j]}`,
                label: String(distances[i]?.[j] ?? 0),
                state: "idle",
                directed: false,
            });
        }
    }

    let tour: number[] = [];
    let step = 0;
    let iteration = 0;
    let segmentStart = -1;
    let segmentLength = 0;
    let bestDelta = 0;

    const paint = (segment: number[] = []): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const index of tour) {
            const node = byId.get(`node-${cities[index]}`);
            if (node) node.state = "visited";
        }
        for (const city of segment) {
            const node = byId.get(`node-${cities[city]}`);
            if (node) node.state = "comparing";
        }
        for (const edge of edges) edge.state = "idle";
        for (let i = 0; i < tour.length; i += 1) {
            const a = Math.min(tour[i] as number, tour[(i + 1) % tour.length] as number);
            const b = Math.max(tour[i] as number, tour[(i + 1) % tour.length] as number);
            const edge = edges.find((e) => e.id === `edge-${cities[a]}-${cities[b]}`);
            if (edge) edge.state = "path";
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
            segmentStart,
            segmentLength,
            bestDelta: Math.round(bestDelta * 1000) / 1000,
            ...meta,
        },
    });

    paint();
    yield snap(`Or-opt on ${n} cities; no tour yet.`, 0);

    tour = nearestNeighborTour(distances);
    paint();
    yield snap(
        `Nearest-neighbor tour ${tour.map((i) => cities[i]).join("→")} has length ${tourLength(tour, distances)}.`,
        0,
    );

    let guard = 0;
    while (guard < 1000) {
        guard += 1;
        iteration += 1;
        let currentLength = tourLength(tour, distances);
        let best: {
            delta: number;
            size: number;
            start: number;
            gap: number;
            reversed: boolean;
        } | null = null;

        for (let size = 1; size <= maxSegment; size += 1) {
            segmentLength = size;
            paint();
            yield snap(`Try relocating segments of length ${size}.`, 1);

            for (let start = 0; start < n; start += 1) {
                segmentStart = start;
                const segment = segmentOf(tour, start, size);
                const rest = withoutSegment(tour, start, size);
                paint(segment);
                yield snap(
                    `Lift segment ${segment.map((i) => cities[i]).join("–")} out of the tour.`,
                    2,
                );

                let segmentDelta = 0;
                let segmentGap = 0;
                let segmentReversed = false;
                for (let gap = 0; gap < rest.length; gap += 1) {
                    for (const reversed of [false, true]) {
                        const candidate = withSegment(rest, segment, gap, reversed);
                        const delta = tourLength(candidate, distances) - currentLength;
                        if (delta < segmentDelta - 1e-9) {
                            segmentDelta = delta;
                            segmentGap = gap;
                            segmentReversed = reversed;
                        }
                        if (!best || delta < best.delta - 1e-9) {
                            best = { delta, size, start, gap, reversed };
                        }
                    }
                }
                bestDelta = segmentDelta;
                yield snap(
                    `Tried every gap for this segment; its best change is ${segmentDelta.toFixed(3)}.`,
                    3,
                    { gap: segmentGap, reversed: segmentReversed },
                );
                yield snap(
                    segmentDelta < -1e-9
                        ? `Reinsert after ${cities[rest[segmentGap] ?? 0]}${segmentReversed ? " reversed" : ""} for ${segmentDelta.toFixed(3)}.`
                        : `No reinsertion of this segment shortens the tour.`,
                    4,
                    { gap: segmentGap, reversed: segmentReversed },
                );
            }
        }

        if (best && best.delta < -1e-9) {
            const move = best as {
                delta: number;
                size: number;
                start: number;
                gap: number;
                reversed: boolean;
            };
            const segment = segmentOf(tour, move.start, move.size);
            const rest = withoutSegment(tour, move.start, move.size);
            tour = withSegment(rest, segment, move.gap, move.reversed);
            currentLength = tourLength(tour, distances);
            bestDelta = move.delta;
            segmentStart = move.start;
            segmentLength = move.size;
            paint(segment);
            yield snap(
                `Apply the best relocation; the tour is now ${tour.map((i) => cities[i]).join("→")} with length ${currentLength}.`,
                5,
                { applied: true, gap: move.gap, reversed: move.reversed },
            );
            continue;
        }

        yield snap("No relocation shortens the tour, so it is Or-opt optimal.", 6, {
            localOptimum: true,
        });
        break;
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: tour ${tour.map((i) => cities[i]).join("→")} with length ${tourLength(tour, distances)}.`,
        7,
        { final: true },
    );
}

/** The Or-opt module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A tour can be wrong even when every stretch is in the right order: one city may sit between the wrong neighbors. Relocating a short block of cities, rather than reversing a stretch, fixes exactly that. Trying every block length up to three and every landing spot, then keeping the best move, is a cheap and surprisingly strong improvement over 2-opt.",
        invariants: [
            "The tour always contains every city exactly once.",
            "The tour length never increases across an applied move.",
            "The final scan finds no segment and gap with a negative length change.",
        ],
        correctness:
            "Every candidate is a tour because it is built from the same cities with the segment reinserted, so no city is lost or duplicated. The delta is the exact difference between the candidate and current lengths, so applying a negative delta strictly decreases length. A nonnegative lower bound on tour length and the strict decrease on each move guarantee termination, and the loop only stops when a full scan finds no improving relocation.",
        complexityRationale:
            "For each of O(n) segment starts and O(n) gaps, both orientations are rebuilt and measured in O(n), so a scan costs O(n^3 · s) in this straightforward implementation, with s ≤ 3. The distance matrix dominates storage at O(n^2), and the tour is O(n).",
        uses: [
            "A polishing pass after 2-opt or a construction heuristic",
            "A neighborhood inside iterated local search for routing",
            "Repairing schedules where one item is assigned to the wrong interval",
        ],
        references: [
            "Or, Traveling Salesman-Type Combinatorial Problems and Their Relation to the Logistics of Regional Blood Banking, PhD thesis, Northwestern University, 1976",
            "Applegate, Bixby, Chvatal, and Cook, The Traveling Salesman Problem: A Computational Study, Princeton University Press, 2006",
        ],
        workedExample:
            "On the six-city instance, nearest neighbor gives A→B→C→E→D→F→A with length 17. Lifting city D out and reinserting it after F gives A→B→C→E→F→D→A with length 16, so the −1 relocation is kept and the scan restarts from the shorter tour.",
    },
    id: "or-opt-tsp",
    name: "Or-opt TSP Local Search",
    category: "searching",
    complexity: { time: "O(iterations * n^3)", space: "O(n^2)" },
    defaultInput: { cities: DEFAULT_CITIES, distances: DEFAULT_DISTANCES },
    visualType: "graph",
    run,
    pseudocode: [
        "start: build an initial tour with the nearest-neighbor rule",
        "repeat: for each segment length s ← 1 to 3",
        "   for each segment of s consecutive cities in the tour",
        "      remove the segment and try every reinsertion gap",
        "      compute the length change for each candidate (both orientations)",
        "      if the best candidate has negative change, apply it and restart",
        "   if no segment improves the tour, stop",
        "done: report the locally optimal tour and its length",
    ],
};

export default module;
