/**
 * ripley-k-function.ts - Ripley's K Function for Spatial Point Patterns
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ripley's K summarizes clustering in a two-dimensional point pattern. For a
 * radius r it counts the ordered pairs of distinct points closer than r,
 * scales by the window area over the squared point count, and compares the
 * result with the Poisson value pi r squared expected under complete spatial
 * randomness. The transformed L(r) = sqrt(K(r)/pi) - r is zero for a random
 * pattern, positive for clustering, and negative for regularity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 R) for n points and R radii, O(n^2) with sorted distances
 *   Space: O(n^2) for the pairwise distances, O(n) for the points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Every point is a node at its coordinates.
 *   - Pairs closer than the current radius are drawn as undirected edges.
 *   - meta carries the radius, pair count, K, L, and the running tables.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function distance(a: Point, b: Point): number {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    return Math.sqrt(dx * dx + dy * dy);
}

/** Nodes for every point, with the endpoints of the current radius marked. */
function makeNodes(points: Point[], involved: Set<number>): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `point-${index}`,
        type: "node",
        label: `${index}`,
        value: [x, y],
        state: involved.has(index) ? "highlight" : "visited",
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Undirected edges for every ordered pair within the radius. */
function makeEdges(points: Point[], radius: number): { edges: VisualEdge[]; involved: Set<number>; count: number } {
    const edges: VisualEdge[] = [];
    const involved = new Set<number>();
    let count = 0;
    for (let i = 0; i < points.length; i += 1) {
        for (let j = 0; j < points.length; j += 1) {
            if (i === j) {
                continue;
            }
            if (distance(points[i]!, points[j]!) <= radius) {
                count += 1;
                involved.add(i);
                involved.add(j);
                if (i < j) {
                    edges.push({
                        id: `edge-${i}-${j}`,
                        sourceId: `point-${i}`,
                        targetId: `point-${j}`,
                        label: "",
                        state: "highlight",
                        directed: false,
                    });
                }
            }
        }
    }
    return { edges, involved, count };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; area?: number; radii?: number[] } | null) ?? {};
    const fallback: Point[] = [
        [3, 3], [3.7, 3.3], [2.5, 3.8], [3.4, 2.4], [2.8, 2.8],
        [6, 6], [6.8, 6.4], [5.6, 6.6], [6.4, 5.5], [5.7, 5.9],
    ];
    const raw = Array.isArray(task.points)
        ? task.points
            .map((point) => [Number(point?.[0]), Number(point?.[1])] as Point)
            .filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]))
        : [];
    const points = raw.length >= 2 ? raw : fallback;
    const n = points.length;
    const area = typeof task.area === "number" && task.area > 0 ? task.area : 100;
    const candidateRadii = Array.isArray(task.radii)
        ? task.radii.map((value) => Number(value)).filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b)
        : [];
    const radii = candidateRadii.length > 0 ? candidateRadii : [1, 2, 3, 4, 5];
    const scale = area / Math.max(1, n * n);
    const kValues: number[] = [];
    const lValues: number[] = [];
    const counts: number[] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(points, new Set()),
        edges: [],
        description: `${n} points in a window of area ${area}; the Poisson expectation is pi r squared.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n, area, radii, counts: [], kValues: [], lValues: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(points, new Set()),
        edges: [],
        description: `Radius grid: ${radii.map((value) => value.toFixed(2)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { n, area, radii, counts: [], kValues: [], lValues: [] },
    };
    step += 1;

    for (let index = 0; index < radii.length; index += 1) {
        const radius = radii[index]!;
        const { edges, involved, count } = makeEdges(points, radius);
        counts.push(count);
        const k = scale * count;
        kValues.push(k);
        const l = Math.sqrt(Math.max(0, k) / Math.PI) - radius;
        lValues.push(l);

        yield {
            stepNumber: step,
            entities: makeNodes(points, involved),
            edges,
            description: `Radius ${radius.toFixed(2)}: ${count} ordered pairs are within range (${count / 2} distinct pairs).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { n, area, radius, pairCount: count, k, l, radii, counts: counts.slice(), kValues: kValues.slice(), lValues: lValues.slice() },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(points, involved),
            edges,
            description: `K(${radius.toFixed(2)}) = ${scale.toFixed(3)} times ${count} = ${k.toFixed(4)}; Poisson expectation ${(Math.PI * radius * radius).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { n, area, radius, pairCount: count, k, l, radii, counts: counts.slice(), kValues: kValues.slice(), lValues: lValues.slice() },
        };
        step += 1;
    }

    const summaryL = radii.map((radius, index) => `L(${radius.toFixed(1)}) = ${lValues[index]!.toFixed(3)}`).join(", ");
    yield {
        stepNumber: step,
        entities: makeNodes(points, new Set()),
        edges: [],
        description: `Transformed values: ${summaryL}. Positive L means clustering, negative means regularity.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { n, area, radii, counts, kValues, lValues },
    };
    step += 1;

    const clustered = lValues.some((value) => value > 0);
    yield {
        stepNumber: step,
        entities: makeNodes(points, new Set()),
        edges: [],
        description: `Done: K and L reported at ${radii.length} radii; the pattern ${clustered ? "shows clustering at some radii" : "shows no clustering"}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { n, area, radii, counts, kValues, lValues, clustered },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Pick a radius and count how many pairs of points fall within it. Divide by the chance a random pair would fall that close, which grows with the squared radius. Clustered points have many close pairs, so K rises faster than the Poisson baseline, while evenly spread points have fewer close pairs than chance.",
        invariants: [
            "K is nondecreasing in the radius because every counted pair stays counted as r grows.",
            "The pair count is even, since every unordered pair contributes two ordered pairs.",
            "L(r) equals zero exactly when K(r) equals pi r squared.",
        ],
        correctness:
            "For a homogeneous Poisson process of intensity lambda in a window of area A, the expected number of ordered pairs within distance r is lambda squared A times pi r squared, up to boundary effects, so the estimator A / n squared times the count estimates K(r) with expectation pi r squared. The count is a direct sum over ordered pairs of the indicator that their distance is at most r, which is exactly the definition, so the reported value equals the empirical K. The L transform only recenters and rescales that estimate.",
        complexityRationale:
            "Each radius scans all n squared ordered pairs, so R radii cost O(n^2 R); sorting distances once would reduce the repeated scans. The edges and node states of the current frame are linear in the number of close pairs, and the distance work is constant extra space per pair.",
        uses: [
            "Detecting clustering of disease cases or crime events in space",
            "Analyzing the spatial distribution of trees, cells, or galaxies",
            "Checking whether a point pattern departs from complete spatial randomness",
        ],
        references: [
            "Ripley, The Second-Order Analysis of Stationary Point Processes, Journal of Applied Probability, 1976",
            "Diggle, Statistical Analysis of Spatial and Spatio-Temporal Point Patterns, Chapter 4",
        ],
        workedExample:
            "Ten points split into two tight clusters of five: at radius one nearly every pair inside a cluster is counted, giving a K well above pi, so L is positive. At radius five the two clusters also connect, the count approaches all ninety ordered pairs, and L shrinks back toward zero.",
    },
    id: "ripley-k-function",
    name: "Ripley's K Function",
    category: "statistics-probability",
    complexity: { time: "O(n^2 R)", space: "O(n^2)" },
    defaultInput: {
        points: [
            [3, 3], [3.7, 3.3], [2.5, 3.8], [3.4, 2.4], [2.8, 2.8],
            [6, 6], [6.8, 6.4], [5.6, 6.6], [6.4, 5.5], [5.7, 5.9],
        ],
        area: 100,
        radii: [1, 2, 3, 4, 5],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read n points in a study window of area A",
        "choose a growing grid of radii r",
        "count every ordered pair of distinct points within distance r",
        "scale the count by A over n squared to get K of r",
        "subtract the Poisson expectation pi r squared as L minus r",
        "done: report K and L at every radius",
    ],
};

export default module;
