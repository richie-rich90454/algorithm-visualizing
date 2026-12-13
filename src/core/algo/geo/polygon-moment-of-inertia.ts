/**
 * polygon-moment-of-inertia.ts - Polygon Second Moment of Area
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a simple polygon the second moment of area (the area moment of inertia)
 * is the integral of y^2, x^2, and x*y over the interior. It describes how the
 * area is distributed about an axis and gives the principal axes and radii of
 * gyration used by structural and rigid-body calculations.
 *
 * A fan of signed triangles from the origin turns the surface integrals into a
 * sum over polygon edges. Each edge (a, b) contributes the triangle (0, a, b)
 * whose signed area is cross(a, b) / 2. Summing the triangle moments and then
 * applying the parallel-axis theorem moves the result to the centroid.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n polygon vertices
 *   Space: O(1) beyond the input
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The polygon boundary is drawn as nodes and edges.
 *   - The edge being integrated is highlighted; finished edges are visited.
 *   - The centroid appears as a pivot node once it is known.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface Accumulator {
    area: number;
    ixx: number;
    iyy: number;
    ixy: number;
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

/** Add the signed moments of triangle (origin, a, b) to the accumulator. */
function addTriangle(acc: Accumulator, a: Point, b: Point): void {
    const c = cross(a, b);
    acc.area += c / 2;
    acc.ixx += (c * (a[1] * a[1] + a[1] * b[1] + b[1] * b[1])) / 12;
    acc.iyy += (c * (a[0] * a[0] + a[0] * b[0] + b[0] * b[0])) / 12;
    acc.ixy +=
        (c * (2 * a[0] * a[1] + 2 * b[0] * b[1] + a[0] * b[1] + b[0] * a[1])) / 24;
}

function polygonEntities(
    points: Point[],
    states: Map<number, EntityState>,
    centroid?: Point,
): VisualEntity[] {
    const entities: VisualEntity[] = points.map(([x, y], index) => ({
        id: `vertex-${index}`,
        type: "node" as const,
        label: `v${index}`,
        value: [x, y],
        state: states.get(index) ?? "unvisited",
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index, x, y },
    }));
    if (centroid) {
        entities.push({
            id: "centroid",
            type: "node",
            label: "C",
            value: [centroid[0], centroid[1]],
            state: "pivot",
            x: centroid[0],
            y: centroid[1],
            width: 0,
            height: 0,
            metadata: { x: centroid[0], y: centroid[1] },
        });
    }
    return entities;
}

function polygonEdges(
    points: Point[],
    currentEdge: number,
    centroid?: Point,
): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 0; i < points.length; i += 1) {
        const j = (i + 1) % points.length;
        edges.push({
            id: `edge-${i}`,
            sourceId: `vertex-${i}`,
            targetId: `vertex-${j}`,
            label: "",
            state: i === currentEdge ? "active" : i < currentEdge ? "visited" : "idle",
            directed: false,
        });
    }
    if (centroid) {
        points.forEach((_, index) => {
            edges.push({
                id: `spoke-${index}`,
                sourceId: "centroid",
                targetId: `vertex-${index}`,
                label: "",
                state: "highlight",
                directed: false,
            });
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Point[] } | null) ?? {};
    const points: Point[] = Array.isArray(task.polygon) && task.polygon.length >= 3
        ? task.polygon.map((p) => [p[0], p[1]] as Point)
        : [
              [80, 90],
              [300, 70],
              [390, 240],
              [240, 350],
              [70, 260],
          ];

    const acc: Accumulator = { area: 0, ixx: 0, iyy: 0, ixy: 0 };
    const rawCentroid: Point = [0, 0];
    let step = 0;

    yield {
        stepNumber: step++,
        entities: polygonEntities(points, new Map()),
        edges: polygonEdges(points, -1),
        description: `Integrate the second moment of area over ${points.length} polygon vertices.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: points.length },
    };

    for (let i = 0; i < points.length; i += 1) {
        const a = points[i] as Point;
        const b = points[(i + 1) % points.length] as Point;
        const states = new Map<number, EntityState>([[i, "active"]]);
        for (let k = 0; k < i; k += 1) {
            states.set(k, "visited");
        }

        yield {
            stepNumber: step++,
            entities: polygonEntities(points, states),
            edges: polygonEdges(points, i),
            description: `Take edge v${i} to v${(i + 1) % points.length}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { edge: i },
        };

        const c = cross(a, b);
        yield {
            stepNumber: step++,
            entities: polygonEntities(points, states),
            edges: polygonEdges(points, i),
            description: `Signed triangle area = cross(v${i}, v${(i + 1) % points.length}) / 2 = ${(c / 2).toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { edge: i, triangleArea: c / 2 },
        };

        addTriangle(acc, a, b);
        rawCentroid[0] += ((a[0] + b[0]) * c) / 6;
        rawCentroid[1] += ((a[1] + b[1]) * c) / 6;

        yield {
            stepNumber: step++,
            entities: polygonEntities(points, states),
            edges: polygonEdges(points, i),
            description: `Running moments: Ixx=${acc.ixx.toFixed(2)}, Iyy=${acc.iyy.toFixed(2)}, Ixy=${acc.ixy.toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                edge: i,
                area: acc.area,
                ixx: acc.ixx,
                iyy: acc.iyy,
                ixy: acc.ixy,
            },
        };
    }

    const area = acc.area;
    const centroid: Point = area === 0
        ? [0, 0]
        : [rawCentroid[0] / area, rawCentroid[1] / area];
    const allVisited = new Map<number, EntityState>(
        points.map((_, index) => [index, "visited"] as [number, EntityState]),
    );

    yield {
        stepNumber: step++,
        entities: polygonEntities(points, allVisited, centroid),
        edges: polygonEdges(points, points.length, centroid),
        description: `Centroid C = (${centroid[0].toFixed(2)}, ${centroid[1].toFixed(2)}) from area ${area.toFixed(2)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { area, centroid },
    };

    const ixx = acc.ixx - area * centroid[1] * centroid[1];
    const iyy = acc.iyy - area * centroid[0] * centroid[0];
    const ixy = acc.ixy - area * centroid[0] * centroid[1];

    yield {
        stepNumber: step++,
        entities: polygonEntities(points, allVisited, centroid),
        edges: polygonEdges(points, points.length, centroid),
        description: `Parallel-axis shift to C: Ixx=${ixx.toFixed(2)}, Iyy=${iyy.toFixed(2)}, Ixy=${ixy.toFixed(2)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ixx, iyy, ixy, area },
    };

    const average = (ixx + iyy) / 2;
    const radius = Math.hypot((ixx - iyy) / 2, ixy);
    const major = average + radius;
    const minor = average - radius;
    const angle = 0.5 * Math.atan2(2 * ixy, ixx - iyy);

    yield {
        stepNumber: step++,
        entities: polygonEntities(points, allVisited, centroid),
        edges: polygonEdges(points, points.length, centroid),
        description: `Principal moments ${major.toFixed(2)} and ${minor.toFixed(2)} at ${((angle * 180) / Math.PI).toFixed(1)} degrees.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { major, minor, angle, ixx, iyy, ixy },
    };

    const gyrationMajor = area > 0 ? Math.sqrt(major / area) : 0;
    const gyrationMinor = area > 0 ? Math.sqrt(minor / area) : 0;

    yield {
        stepNumber: step,
        entities: polygonEntities(points, allVisited, centroid),
        edges: polygonEdges(points, points.length, centroid),
        description: `Radii of gyration ${gyrationMajor.toFixed(3)} and ${gyrationMinor.toFixed(3)} about the principal axes.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { ixx, iyy, ixy, major, minor, angle, gyrationMajor, gyrationMinor, area },
    };
}

const module: AlgorithmModule = {
    id: "polygon-moment-of-inertia",
    name: "Polygon Moment of Inertia",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        polygon: [
            [80, 90],
            [300, 70],
            [390, 240],
            [240, 350],
            [70, 260],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the simple polygon v[0..n-1] in order",
        "for each edge (a, b) = (v[i], v[i+1])",
        "triangleArea <- cross(a, b) / 2",
        "add triangle (0, a, b) to area, Ixx, Iyy, and Ixy",
        "centroid <- (1 / 6A) * sum((a + b) * cross(a, b))",
        "move the moments to the centroid with the parallel-axis theorem",
        "principal moments <- eigenvalues of [[Ixx, Ixy], [Ixy, Iyy]]",
        "report radii of gyration sqrt(principal / area)",
    ],
    education: {
        intuition:
            "The second moment of area measures how far the area sits from an axis. A strip far from the axis contributes its area times the squared distance, so the same shape has a much larger moment about a long axis than about a short one. Splitting the polygon into signed triangles from the origin turns the surface integral into an edge sum, and the parallel-axis theorem then moves the answer to the centroid.",
        invariants: [
            "The running area equals the signed polygon area enclosed so far.",
            "Ixx + Iyy is unchanged by a rotation of the coordinate axes.",
            "After the parallel-axis shift, the product Ixx*Iyy - Ixy^2 equals the product of the principal moments.",
            "For a counterclockwise polygon the accumulated area is positive.",
        ],
        correctness:
            "Each edge contributes the signed integral over triangle (0, a, b). The integrals are additive over a triangulation, and the fan triangles tile the polygon with signed cancellation outside it, so the sum equals the integral over the polygon. The parallel-axis theorem relates moments about the origin to moments about the centroid, and the principal moments are the eigenvalues of the symmetric 2x2 moment matrix, which a rotation diagonalizes.",
        complexityRationale:
            "One pass over the edges performs a constant amount of arithmetic per edge, giving O(n) time. Only a fixed set of accumulators is kept, so space is O(1) beyond the input vertices.",
        uses: [
            "Computing section properties of beams and cross sections in structural engineering",
            "Estimating principal axes and bending directions of a shape",
            "Rigid-body and finite-element mass properties",
            "Shape descriptors in pattern recognition",
        ],
        references: [
            "O'Rourke, Computational Geometry in C, Chapter 1 (polygon area and centroid)",
            "Beer, Johnston, and DeWolf, Mechanics of Materials, Appendix A (area moments of inertia)",
            "Steger, Ulrich, and Wiedemann, Machine Vision Algorithms and Applications (region moments)",
        ],
        workedExample:
            "For a 4-by-2 rectangle centered at the origin, area = 8, Ixx = 4*2^3/12 = 2.67, Iyy = 2*4^3/12 = 10.67, and Ixy = 0. The principal moments are therefore 10.67 and 2.67, so the long axis is the x-axis.",
    },
};

export default module;
