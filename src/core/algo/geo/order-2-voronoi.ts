/**
 * order-2-voronoi.ts - Order-2 Voronoi Diagram
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The order-k Voronoi diagram partitions the plane by the set of k nearest
 * sites rather than by the single nearest one. For k = 2, a point belongs to
 * the cell of pair {i, j} when i and j are exactly its two closest sites:
 *
 *   dist(p, i) <= dist(p, k)  and  dist(p, j) <= dist(p, k)  for every k not in {i, j}
 *
 * Each inequality is a half-plane, so every cell is the intersection of
 * half-planes and can be built by starting from a large box and clipping it
 * against each constraint (Sutherland-Hodgman clipping for a convex window).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³ · v) for n sites and polygon size v
 *   Space: O(n² · v)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sites are nodes labeled by index.
 *   - The cell being clipped is a closed polygon.
 *   - The constraint currently applied is YELLOW (comparing).
 *   - Finished cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Order-2 cells are disjoint in their interiors.
 *   - Every point of the plane belongs to the cell of its two nearest sites.
 *   - Each cell is convex because it is an intersection of half-planes.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/**
 * Build one node entity.
 *
 * @param id Stable entity id.
 * @param p Position.
 * @param state Visual state.
 * @param label Short label.
 * @returns Node entity.
 */
function node(id: string, p: Pt, state: EntityState, label: string): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * 4,
        y: -p[1] * 4 + 400,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

/**
 * Remove consecutive duplicate points.
 *
 * @param poly Input polygon.
 * @returns Polygon without repeated neighbors.
 */
function dedupe(poly: Pt[]): Pt[] {
    const out: Pt[] = [];
    for (const point of poly) {
        const last = out[out.length - 1];
        if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 1e-9) out.push(point);
    }
    if (out.length > 1) {
        const first = out[0]!;
        const last = out[out.length - 1]!;
        if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 1e-9) out.pop();
    }
    return out;
}

/**
 * Clip a convex polygon by the half-plane a·x + b·y <= c.
 *
 * @param poly Convex polygon.
 * @param a Half-plane coefficient of x.
 * @param b Half-plane coefficient of y.
 * @param c Half-plane bound.
 * @returns The clipped polygon.
 */
function clip(poly: Pt[], a: number, b: number, c: number): Pt[] {
    if (poly.length === 0) return poly;
    const out: Pt[] = [];
    for (let i = 0; i < poly.length; i += 1) {
        const p = poly[i]!;
        const q = poly[(i + 1) % poly.length]!;
        const fp = a * p[0] + b * p[1] - c;
        const fq = a * q[0] + b * q[1] - c;
        const pIn = fp <= 1e-9;
        const qIn = fq <= 1e-9;
        if (pIn) out.push(p);
        if (pIn !== qIn) {
            const denominator = fp - fq;
            const t = Math.abs(denominator) < 1e-12 ? 0 : fp / denominator;
            out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
        }
    }
    return dedupe(out);
}

/**
 * Signed area of a polygon.
 *
 * @param poly Polygon vertices.
 * @returns Twice the signed area divided by two.
 */
function area(poly: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i]!;
        const b = poly[(i + 1) % poly.length]!;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
}

/**
 * The order-2 Voronoi generator.
 *
 * @param input `{ sites }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sites?: Pt[] } | null) ?? {};
    const sites: Pt[] = task.sites ?? [
        [10, 10],
        [90, 20],
        [40, 80],
        [120, 70],
        [20, 110],
        [100, 110],
    ];
    const n = sites.length;
    const box: Pt[] = [
        [-30, -30],
        [160, -30],
        [160, 160],
        [-30, 160],
    ];
    let step = 0;

    const siteNodes = (states: Map<number, EntityState> = new Map()): VisualEntity[] =>
        sites.map((p, i) => node(`s-${i}`, p, states.get(i) ?? "unvisited", String(i)));

    const drawing = (
        poly: Pt[],
        prefix: string,
        states: Map<number, EntityState> = new Map(),
    ): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const entities = siteNodes(states);
        const edges: VisualEdge[] = [];
        poly.forEach((p, index) => {
            entities.push(node(`${prefix}-${index}`, p, "comparing", ""));
            edges.push({
                id: `${prefix}-e-${index}`,
                sourceId: `${prefix}-${index}`,
                targetId: `${prefix}-${(index + 1) % poly.length}`,
                label: "",
                state: "comparing",
                directed: false,
            });
        });
        return { entities, edges };
    };

    const frame = (
        poly: Pt[],
        prefix: string,
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | number[] | number[][] | number[][][]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        ...drawing(poly, prefix, states),
        description,
        codeLineNumber,
        layout: "point",
        meta: { sites: n, ...meta },
    });

    yield frame(box, "cell-0", 0, `${n} sites; each pair starts from a bounding box.`, new Map(), {
        area: area(box),
    });

    const keptPairs: number[][] = [];
    const keptPolygons: number[][][] = [];
    const keptAreas: number[] = [];
    let pairIndex = 0;

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            pairIndex += 1;
            let poly: Pt[] = box.map((p) => [p[0], p[1]] as Pt);
            const pairStates = new Map<number, EntityState>([
                [i, "highlight"],
                [j, "highlight"],
            ]);

            yield frame(
                poly,
                `pair-${pairIndex}`,
                1,
                `Building the cell for pair {${i}, ${j}}.`,
                pairStates,
            );

            for (let k = 0; k < n; k += 1) {
                if (k === i || k === j) continue;

                yield frame(
                    poly,
                    `pair-${pairIndex}`,
                    1,
                    `Next constraint: exclude site ${k}.`,
                    pairStates,
                    {
                        pair: [i, j],
                        other: k,
                    },
                );

                const ai = 2 * ((sites[k]?.[0] ?? 0) - (sites[i]?.[0] ?? 0));
                const bi = 2 * ((sites[k]?.[1] ?? 0) - (sites[i]?.[1] ?? 0));
                const ci =
                    (sites[k]?.[0] ?? 0) ** 2 +
                    (sites[k]?.[1] ?? 0) ** 2 -
                    (sites[i]?.[0] ?? 0) ** 2 -
                    (sites[i]?.[1] ?? 0) ** 2;
                poly = clip(poly, ai, bi, ci);
                yield frame(
                    poly,
                    `pair-${pairIndex}`,
                    2,
                    `Keep points closer to ${i} than to ${k}.`,
                    new Map([...pairStates, [k, "comparing"]]),
                    { pair: [i, j], other: k, area: area(poly) },
                );

                const aj = 2 * ((sites[k]?.[0] ?? 0) - (sites[j]?.[0] ?? 0));
                const bj = 2 * ((sites[k]?.[1] ?? 0) - (sites[j]?.[1] ?? 0));
                const cj =
                    (sites[k]?.[0] ?? 0) ** 2 +
                    (sites[k]?.[1] ?? 0) ** 2 -
                    (sites[j]?.[0] ?? 0) ** 2 -
                    (sites[j]?.[1] ?? 0) ** 2;
                poly = clip(poly, aj, bj, cj);
                yield frame(
                    poly,
                    `pair-${pairIndex}`,
                    3,
                    `Keep points closer to ${j} than to ${k}.`,
                    new Map([...pairStates, [k, "comparing"]]),
                    { pair: [i, j], other: k, area: area(poly) },
                );
            }

            if (poly.length >= 3) {
                keptPairs.push([i, j]);
                keptPolygons.push(poly.map((p) => [p[0], p[1]]));
                keptAreas.push(area(poly));
                yield frame(
                    poly,
                    `pair-${pairIndex}`,
                    4,
                    `Pair {${i}, ${j}} has a nonempty cell of area ${area(poly).toFixed(3)}.`,
                    new Map([
                        [i, "sorted"],
                        [j, "sorted"],
                    ]),
                    { pair: [i, j], area: area(poly) },
                );
            }
        }
    }

    const entities: VisualEntity[] = siteNodes();
    const edges: VisualEdge[] = [];
    keptPolygons.forEach((poly, index) => {
        poly.forEach((p, k) => {
            entities.push(node(`cell-${index}-${k}`, p as Pt, "sorted", ""));
            edges.push({
                id: `cell-${index}-e-${k}`,
                sourceId: `cell-${index}-${k}`,
                targetId: `cell-${index}-${(k + 1) % poly.length}`,
                label: "",
                state: "sorted",
                directed: false,
            });
        });
    });

    yield {
        stepNumber: step,
        entities,
        edges,
        description: `Done: ${keptPairs.length} nonempty order-2 cells.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            sites: n,
            pairs: keptPairs,
            polygons: keptPolygons,
            areas: keptAreas,
        },
    };
}

/** The order-2 Voronoi module, registered with the engine. */
const module: AlgorithmModule = {
    id: "order-2-voronoi",
    name: "Order-2 Voronoi Diagram",
    category: "geometry",
    complexity: { time: "O(n³ · v)", space: "O(n² · v)" },
    defaultInput: {
        sites: [
            [10, 10],
            [90, 20],
            [40, 80],
            [120, 70],
            [20, 110],
            [100, 110],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read sites and start each pair's cell as a large bounding box",
        "for every pair of sites {i, j}, for every other site k",
        "  clip the cell to points closer to i than k",
        "  clip the cell to points closer to j than k",
        "  if the cell is nonempty, keep its polygon",
        "done: order-2 Voronoi cells, each point belongs to its two nearest sites",
    ],
    education: {
        intuition:
            "The ordinary Voronoi diagram asks which site is nearest. Order-2 asks which two sites are nearest, so a point is labeled by a pair. The set of points where i and j beat every other site is an intersection of half-planes, one per competitor, which makes each cell a convex polygon.",
        invariants: [
            "Every cell is the intersection of half-planes, hence convex.",
            "A point in the cell of {i, j} has i and j as its two nearest sites.",
            "Cells of different pairs have disjoint interiors.",
        ],
        correctness:
            "For a fixed pair {i, j}, the condition that both i and j are closer than an outsider k is dist(p,i) <= dist(p,k) and dist(p,j) <= dist(p,k), each a half-plane. Intersecting them over all k gives exactly the points whose two nearest sites are i and j. Sutherland-Hodgman clipping computes the intersection of a convex polygon with a half-plane exactly, so the retained polygon is the order-2 cell. Distinct pairs cannot both satisfy the two-nearest condition at an interior point, which gives disjointness.",
        complexityRationale:
            "There are O(n²) pairs, each constrained by O(n) other sites, and each clip scans O(v) polygon vertices, for O(n³·v) time. Storing O(n²) cells of O(v) vertices takes O(n²·v) space.",
        uses: [
            "Nearest-neighbor analysis in facility location",
            "Clustering and spatial data analysis",
            "Understanding higher-order Voronoi structure",
        ],
        references: [
            "Lee, On k-Nearest Neighbor Voronoi Diagrams in the Plane, IEEE Transactions on Computers 1982",
            "Aurenhammer, Voronoi Diagrams - A Survey, ACM Computing Surveys 1991",
        ],
        workedExample:
            "With three sites forming a triangle, the order-2 cells are three regions meeting at the circumcenter. Each region is bounded by two perpendicular bisectors and contains points whose two nearest sites are the corresponding pair.",
    },
};

export default module;
