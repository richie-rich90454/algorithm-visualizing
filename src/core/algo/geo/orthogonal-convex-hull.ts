/**
 * orthogonal-convex-hull.ts – Orthogonal (rectilinear) convex hull.
 *
 * The orthogonal convex hull is the smallest set containing the points whose
 * intersection with every horizontal and vertical line is a single interval.
 * Its complement is the union of all empty axis-aligned open quadrants, so a
 * query point lies in the hull exactly when each of its four closed quadrants
 * still contains an input point.
 *
 * The visualization samples that rule on an integer grid and intersects the
 * four quadrant regions one orientation at a time.
 *
 * Complexity: time O(cells · points), space O(cells).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POINTS: Pt[] = [
    [1, 1],
    [3, 4],
    [5, 2],
    [2, 5],
    [6, 5],
    [4, 1],
];

/** The four closed quadrant tests, in the order they are intersected. */
const ORIENTATIONS: Array<{ name: string; test: (p: Pt, q: Pt) => boolean }> = [
    { name: "NE", test: (p, q) => q[0] >= p[0] && q[1] >= p[1] },
    { name: "NW", test: (p, q) => q[0] <= p[0] && q[1] >= p[1] },
    { name: "SW", test: (p, q) => q[0] <= p[0] && q[1] <= p[1] },
    { name: "SE", test: (p, q) => q[0] >= p[0] && q[1] <= p[1] },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] =
        Array.isArray(task.points) && task.points.length > 0 ? task.points : DEFAULT_POINTS;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of points) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
    }
    const x0 = minX - 1;
    const y0 = minY - 1;
    const cols = maxX - minX + 3;
    const rows = maxY - minY + 3;

    let accepted: boolean[] = new Array(cols * rows).fill(true);
    let satNow: boolean[] = new Array(cols * rows).fill(false);
    const pointKeys = new Set(points.map(([x, y]) => `${x},${y}`));

    let step = 0;
    const acceptedCount = (): number => accepted.reduce((n, ok) => (ok ? n + 1 : n), 0);

    const cells = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const idx = row * cols + col;
                const px = x0 + col;
                const py = y0 + row;
                const isPoint = pointKeys.has(`${px},${py}`);
                const ok = accepted[idx] ?? false;
                const now = satNow[idx] ?? false;
                let state: EntityState = "unvisited";
                if (ok) state = "sorted";
                else if (now) state = "comparing";
                out.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: isPoint ? "*" : "",
                    value: ok ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        x: px,
                        y: py,
                        accepted: ok,
                        inQuadrant: now,
                        point: isPoint,
                    },
                });
            }
        }
        return out;
    };

    const baseMeta = () => ({
        cols,
        rows,
        minX: x0,
        minY: y0,
        accepted: acceptedCount(),
        points: points.length,
    });

    yield {
        stepNumber: step,
        entities: cells(),
        edges: [],
        description: `Place the ${points.length} points on an integer sampling grid (marked *).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: cells(),
        edges: [],
        description: "Every cell starts accepted; each orientation can only remove cells.",
        codeLineNumber: 1,
        layout: "grid",
        meta: baseMeta(),
    };
    step += 1;

    for (let o = 0; o < ORIENTATIONS.length; o += 1) {
        const orientation = ORIENTATIONS[o];
        if (!orientation) continue;
        const { name, test } = orientation;
        satNow = new Array(cols * rows).fill(false);
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const p: Pt = [x0 + col, y0 + row];
                satNow[row * cols + col] = points.some((q) => test(p, q));
            }
        }

        yield {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description: `${name} region: cells that see some point in that quadrant are marked.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                ...baseMeta(),
                orientation: name,
                marked: satNow.filter(Boolean).length,
            },
        };
        step += 1;

        accepted = accepted.map((ok, i) => ok && (satNow[i] ?? false));

        if (o < ORIENTATIONS.length - 1) {
            yield {
                stepNumber: step,
                entities: cells(),
                edges: [],
                description: `Intersect with ${name}: ${acceptedCount()} cells remain.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { ...baseMeta(), orientation: name },
            };
            step += 1;
        }
    }

    satNow = new Array(cols * rows).fill(false);

    yield {
        stepNumber: step,
        entities: cells(),
        edges: [],
        description: "All four orientations processed.",
        codeLineNumber: 4,
        layout: "grid",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: cells(),
        edges: [],
        description: `Four-way intersection: ${acceptedCount()} cells form the staircase region.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: baseMeta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: cells(),
        edges: [],
        description: "Done: the orthogonal convex hull is the accepted staircase region.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...baseMeta(), hullCells: acceptedCount() },
    };
}

const module: AlgorithmModule = {
    id: "orthogonal-convex-hull",
    name: "Orthogonal Convex Hull",
    category: "geometry",
    complexity: { time: "O(cells · points)", space: "O(cells)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "grid",
    run,
    pseudocode: [
        "start: read the point set and lay out a sampling grid",
        "for each of the four quadrant orientations NE, NW, SW, SE",
        "  mark every cell that is dominated by some point in that quadrant",
        "  keep only cells accepted by all orientations seen so far",
        "end for (continue with the next item)",
        "the orthogonal convex hull is the four-way intersection",
        "done: report the hull cells and their staircase boundary",
    ],
    education: {
        intuition:
            "A set is orthogonally convex when every horizontal and vertical line cuts it in one interval. The smallest such set around a point cloud is the orthogonal convex hull. Equivalently, a point is outside the hull exactly when one of its four axis-aligned quadrants is empty of input points, so membership is decided by four independent quadrant checks that must all succeed.",
        invariants: [
            "After processing k orientations, a cell is accepted only if it passed all k of them.",
            "Every input point lies in all four of its closed quadrants, so it is always accepted.",
            "An accepted cell has a nonempty quadrant of points in each of the four directions.",
        ],
        correctness:
            "The complement of the orthogonal convex hull is the union of empty open axis-aligned quadrants. A cell fails exactly when one of its closed quadrants contains no point, which means a slightly shifted empty quadrant covers it. Intersecting the four nonempty-quadrant regions therefore yields exactly the hull, and the intersection is itself orthogonally convex.",
        complexityRationale:
            "The grid holds O(cells) samples and each orientation checks every cell against every point for O(cells · points) time. The accepted and marked arrays use O(cells) space.",
        uses: [
            "Summarizing spatial data with an axis-aligned footprint",
            "Robot workspace bounds in grid maps",
            "Visualizing dominance and Pareto frontiers",
        ],
        references: [
            "Ottmann, Soisalon-Soininen, Wood, On the definition and computation of rectilinear convex hulls, Information Sciences (1984)",
            "Preparata and Shamos, Computational Geometry: An Introduction, Chapter 4",
        ],
        workedExample:
            "For the points (1,1), (3,4), (5,2), (2,5), (6,5), (4,1) a cell at (3,3) sees a point in each closed quadrant and stays in the hull, while a cell far above the cloud has an empty southern quadrant and is removed.",
    },
};

export default module;
