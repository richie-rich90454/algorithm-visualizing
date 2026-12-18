/**
 * farthest-insertion-tsp.ts – Farthest Insertion Construction for the TSP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Farthest insertion grows a tour by repeatedly adding the unvisited city that
 * lies farthest from the current tour, then splicing it into the tour edge
 * where the detour costs the least. Starting from the two most distant cities
 * keeps the tour spread out early, and inserting far-away cities first tends to
 * produce shorter tours than nearest-neighbor or nearest-insertion. It is a
 * heuristic: it returns a valid tour quickly but does not guarantee optimality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) – n insertions, each scanning O(n) cities and O(n) edges
 *   Space: O(n^2) for the distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cities already in the tour are ORANGE (path); the candidate is BLUE
 *     (active).
 *   - The tour edge being evaluated for insertion is YELLOW (comparing).
 *   - The final closed tour is GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Point = [number, number];

interface Task {
    points?: Point[];
}

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [4, 0],
    [4, 3],
    [0, 3],
    [2, 5],
    [-2, 2],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.points) ? task.points : [];
    const cleaned: Point[] = [];
    for (const item of raw) {
        if (
            Array.isArray(item) &&
            item.length >= 2 &&
            Number.isFinite(item[0]) &&
            Number.isFinite(item[1])
        ) {
            cleaned.push([Number(item[0]), Number(item[1])]);
        }
    }
    const points = cleaned.length >= 2 ? cleaned : DEFAULT_POINTS;
    const n = points.length;
    const distance = points.map((p, i) =>
        points.map((q, j) => (i === j ? 0 : Math.hypot(p[0] - q[0], p[1] - q[1]))),
    );

    const tourLength = (tour: number[]): number => {
        let total = 0;
        for (let i = 0; i < tour.length; i += 1) {
            const a = tour[i] as number;
            const b = tour[(i + 1) % tour.length] as number;
            total += distance[a]?.[b] ?? 0;
        }
        return total;
    };

    let step = 0;
    const nodes = (tour: number[], current: number): VisualEntity[] =>
        points.map((point, index) => {
            let state: EntityState = "unvisited";
            if (tour.includes(index)) {
                state = "path";
            }
            if (index === current) {
                state = "active";
            }
            return {
                id: `node-${index}`,
                type: "node" as const,
                label: `${index}`,
                value: { x: point[0], y: point[1] },
                state,
                x: point[0],
                y: point[1],
                width: 0,
                height: 0,
                metadata: { index, x: point[0], y: point[1] },
            };
        });

    const edges = (tour: number[], highlighted: number): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (let i = 0; i < tour.length; i += 1) {
            const a = tour[i] as number;
            const b = tour[(i + 1) % tour.length] as number;
            out.push({
                id: `tour-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: (distance[a]?.[b] ?? 0).toFixed(2),
                state: i === highlighted ? "comparing" : "path",
                directed: false,
            });
        }
        return out;
    };

    const snap = (
        description: string,
        line: number,
        tour: number[],
        current: number,
        highlighted: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes(tour, current),
        edges: edges(tour, highlighted),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { tour: [...tour], tourLength: Number(tourLength(tour).toFixed(4)), ...meta },
    });

    yield snap("Read the city coordinates and build the distance matrix.", 0, [], -1, -1, {
        cities: n,
    });
    step += 1;

    if (n === 1) {
        yield snap("A single city: the tour is a point of zero length.", 6, [0], 0, -1, {
            cities: 1,
        });
        return;
    }

    let farthest = 0;
    for (let index = 1; index < n; index += 1) {
        if ((distance[0]?.[index] ?? 0) > (distance[0]?.[farthest] ?? 0)) {
            farthest = index;
        }
    }
    const tour: number[] = [0, farthest];
    yield snap(
        `Start with city 0 and its farthest city ${farthest} (distance ${(distance[0]?.[farthest] ?? 0).toFixed(2)}).`,
        1,
        tour,
        farthest,
        0,
        { cities: n, inserted: 2 },
    );
    step += 1;

    while (tour.length < n) {
        yield snap(`${n - tour.length} city(ies) remain outside the tour.`, 2, tour, -1, -1, {
            cities: n,
            inserted: tour.length,
        });
        step += 1;

        let candidate = -1;
        let bestDistance = -1;
        for (let index = 0; index < n; index += 1) {
            if (tour.includes(index)) {
                continue;
            }
            let nearest = Number.POSITIVE_INFINITY;
            for (const member of tour) {
                nearest = Math.min(nearest, distance[index]?.[member] ?? Number.POSITIVE_INFINITY);
            }
            if (nearest > bestDistance + 1e-9) {
                bestDistance = nearest;
                candidate = index;
            }
        }
        yield snap(
            `City ${candidate} is farthest from the tour: its nearest tour city is ${bestDistance.toFixed(2)} away.`,
            3,
            tour,
            candidate,
            -1,
            { cities: n, farthest: bestDistance, candidate },
        );
        step += 1;

        let bestEdge = 0;
        let bestDelta = Number.POSITIVE_INFINITY;
        for (let i = 0; i < tour.length; i += 1) {
            const a = tour[i] as number;
            const b = tour[(i + 1) % tour.length] as number;
            const delta =
                (distance[a]?.[candidate] ?? 0) +
                (distance[candidate]?.[b] ?? 0) -
                (distance[a]?.[b] ?? 0);
            yield snap(
                `Inserting ${candidate} into edge ${a}-${b} costs ${delta.toFixed(2)} extra.`,
                4,
                tour,
                candidate,
                i,
                { cities: n, edge: `${a}-${b}`, delta },
            );
            step += 1;
            if (delta < bestDelta - 1e-9) {
                bestDelta = delta;
                bestEdge = i;
            }
        }

        tour.splice(bestEdge + 1, 0, candidate);
        yield snap(
            `Insert ${candidate} after city ${tour[bestEdge]} with the smallest extra length ${bestDelta.toFixed(2)}.`,
            5,
            tour,
            candidate,
            bestEdge,
            { cities: n, inserted: tour.length, delta: bestDelta },
        );
        step += 1;
    }

    const finalTour = [...tour];
    const finalLength = tourLength(finalTour);
    const finalNodes = nodes(finalTour, -1);
    for (const node of finalNodes) {
        node.state = "sorted";
    }
    const finalEdges = edges(finalTour, -1);
    for (const edge of finalEdges) {
        edge.state = "sorted";
    }
    yield {
        stepNumber: step,
        entities: finalNodes,
        edges: finalEdges,
        description: `Closed tour ${[...finalTour, finalTour[0]].join(" -> ")} has length ${finalLength.toFixed(2)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            tour: finalTour,
            tourLength: Number(finalLength.toFixed(4)),
            cities: n,
        },
    };
}

const module: AlgorithmModule = {
    id: "farthest-insertion-tsp",
    name: "Farthest Insertion TSP",
    category: "graph",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "point",
    run,
    pseudocode: [
        "read the city coordinates and compute all pairwise distances",
        "start the tour with city 0 and the city farthest from it",
        "while some city is still outside the tour:",
        "  pick the outside city farthest from the tour",
        "  for each tour edge (a,b), compute d(a,v) + d(v,b) - d(a,b)",
        "  insert the city into the edge with the smallest extra length",
        "report the closed tour and its total length",
    ],
    education: {
        intuition:
            "A good tour tends to connect nearby cities, so the awkward cities are the ones far from everything already in the tour. Farthest insertion handles those first, while the tour is short and flexible, and splices each one into the edge where it causes the least detour. The result is a fast, deterministic tour that is usually much better than a random order.",
        invariants: [
            "The tour is always a simple cycle through a subset of the cities.",
            "Each iteration inserts exactly one new city, so the loop ends after n - 2 insertions.",
            "The chosen edge minimizes the increase in tour length among all current edges.",
        ],
        correctness:
            "The algorithm always terminates with a permutation of all cities: it starts with two distinct cities and inserts a city not yet in the tour until none remain, so the final tour visits every city exactly once and returns to the start. The reported length is the exact length of that cycle. The construction is a heuristic, so the tour is valid but not necessarily optimal; its length is always at least the optimum and depends on the geometric arrangement of the cities.",
        complexityRationale:
            "Each of the n - 2 insertions scans n cities for the farthest one and then scans at most n tour edges, so one insertion costs O(n); over all insertions this is O(n^2), and rebuilding the displayed tour each frame adds the O(n^3) term quoted for the framed version. The distance matrix uses O(n^2) space.",
        uses: [
            "Fast initial tours for TSP local search and branch and bound",
            "Route sketching for delivery and inspection planning",
            "A baseline when comparing insertion heuristics",
        ],
        references: [
            "Rosenkrantz, Stearns, and Lewis, An analysis of several heuristics for the traveling salesman problem, SIAM Journal on Computing, 1977",
            "Lawler, Lenstra, Rinnooy Kan, and Shmoys, The Traveling Salesman Problem, Wiley 1985",
            "Applegate, Bixby, Chvatal, and Cook, The Traveling Salesman Problem: A Computational Study, Princeton 2006",
        ],
        workedExample:
            "With cities at (0,0), (4,0), (4,3), (0,3), the two farthest cities are (4,0) and (0,3). Inserting (0,0) is cheapest between them or next to the long edge; then (4,3) fills the remaining gap. The final tour follows the square and has length 14, while the diagonal-crossing tour would be longer.",
    },
};

export default module;
