/**
 * simplex-range-searching.ts – Simplex Range Searching (Partition Tree)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Preprocess a point set into a partition tree so that a triangular (simplex)
 * query can be answered without scanning every point. Each node stores a
 * bounding triangle and a disjoint subset of the points. A query triangle is
 * compared with the node's bounding triangle: if they are disjoint the whole
 * subtree is pruned, if the bound lies entirely inside the query every point is
 * reported at once, and otherwise the node is split and its children visited.
 * Leaves test their points directly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to build, roughly O(sqrt n) per query for balanced splits
 *   Space: O(n) for the tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are drawn at their coordinates (layout "point").
 *   - Points in a node being split are YELLOW (comparing).
 *   - Points reported wholesale or added at a leaf are GREEN (path).
 *   - Pruned subtrees stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The bounding triangle always contains its node's points.
 *   - Pruning is safe because a disjoint bound cannot contain a query point.
 *   - Wholesale reporting is safe because the bound lies inside the query.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Triangle = [Point, Point, Point];

interface IndexedPoint {
    x: number;
    y: number;
    index: number;
}

interface PartitionNode {
    id: number;
    depth: number;
    points: IndexedPoint[];
    bounds: Triangle;
    children: PartitionNode[];
}

interface SimplexTask {
    points?: Point[];
    query?: Triangle;
    leafSize?: number;
}

function cross(a: Point, b: Point, c: Point): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(p: Point, a: Point, b: Point): boolean {
    const area = cross(a, b, p);
    if (Math.abs(area) > 1e-9) return false;
    return (
        p[0] >= Math.min(a[0], b[0]) - 1e-9 &&
        p[0] <= Math.max(a[0], b[0]) + 1e-9 &&
        p[1] >= Math.min(a[1], b[1]) - 1e-9 &&
        p[1] <= Math.max(a[1], b[1]) + 1e-9
    );
}

function pointInTriangle(p: Point, triangle: Triangle): boolean {
    const [a, b, c] = triangle;
    if (Math.abs(cross(a, b, c)) < 1e-9) {
        return onSegment(p, a, b) || onSegment(p, b, c) || onSegment(p, c, a);
    }
    const d1 = cross(a, b, p);
    const d2 = cross(b, c, p);
    const d3 = cross(c, a, p);
    const hasNegative = d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9;
    const hasPositive = d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9;
    return !(hasNegative && hasPositive);
}

function triangleInside(inner: Triangle, outer: Triangle): boolean {
    return inner.every((vertex) => pointInTriangle(vertex, outer));
}

function project(triangle: Triangle, axis: Point): [number, number] {
    const values = triangle.map((vertex) => vertex[0] * axis[0] + vertex[1] * axis[1]);
    return [Math.min(...values), Math.max(...values)];
}

function triangleDisjoint(a: Triangle, b: Triangle): boolean {
    for (const triangle of [a, b]) {
        for (let i = 0; i < 3; i += 1) {
            const p = triangle[i] as Point;
            const q = triangle[(i + 1) % 3] as Point;
            const axis: Point = [-(q[1] - p[1]), q[0] - p[0]];
            const [aMin, aMax] = project(a, axis);
            const [bMin, bMax] = project(b, axis);
            if (aMax < bMin - 1e-9 || bMax < aMin - 1e-9) return true;
        }
    }
    return false;
}

function boundingTriangle(points: IndexedPoint[]): Triangle {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const radius = Math.max(1, ...points.map((p) => Math.hypot(p.x - cx, p.y - cy))) * 1.05;
    const vertices = [90, 210, 330].map((degrees) => {
        const angle = (degrees * Math.PI) / 180;
        return [cx + 2 * radius * Math.cos(angle), cy + 2 * radius * Math.sin(angle)] as Point;
    });
    return vertices as Triangle;
}

function buildTree(
    points: IndexedPoint[],
    depth: number,
    leafSize: number,
    counter: { next: number },
): PartitionNode {
    const id = counter.next;
    counter.next += 1;
    const node: PartitionNode = {
        id,
        depth,
        points,
        bounds: boundingTriangle(points),
        children: [],
    };
    if (points.length <= leafSize) return node;
    const axis = depth % 2;
    const sorted = [...points].sort((a, b) => {
        const primary = axis === 0 ? a.x - b.x : a.y - b.y;
        const secondary = axis === 0 ? a.y - b.y : a.x - b.x;
        return primary || secondary || a.index - b.index;
    });
    const third = Math.ceil(sorted.length / 3);
    const groups = [
        sorted.slice(0, third),
        sorted.slice(third, 2 * third),
        sorted.slice(2 * third),
    ].filter((group) => group.length > 0);
    node.children = groups.map((group) => buildTree(group, depth + 1, leafSize, counter));
    return node;
}

function pointNodes(points: IndexedPoint[], states: Map<number, EntityState>): VisualEntity[] {
    return points.map((point) => ({
        id: `point-${point.index}`,
        type: "node" as const,
        label: String(point.index),
        value: [point.x, point.y],
        state: states.get(point.index) ?? "unvisited",
        x: point.x * 50,
        y: -point.y * 50,
        width: 0,
        height: 0,
        metadata: { index: point.index, px: point.x, py: point.y },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SimplexTask | null) ?? {};
    const filteredPoints: Point[] = Array.isArray(task.points)
        ? task.points.filter(
              (p) =>
                  Array.isArray(p) &&
                  p.length >= 2 &&
                  Number.isFinite(p[0]) &&
                  Number.isFinite(p[1]),
          )
        : [];
    const rawPoints: Point[] =
        filteredPoints.length > 0
            ? filteredPoints
            : [
                  [1, 1],
                  [2, 4],
                  [3, 2],
                  [5, 5],
                  [6, 1],
                  [7, 4],
                  [8, 2],
                  [4, 7],
                  [9, 6],
                  [2, 8],
                  [6, 8],
                  [10, 3],
              ];
    const validQuery =
        Array.isArray(task.query) &&
        task.query.length === 3 &&
        task.query.every(
            (point) =>
                Array.isArray(point) &&
                point.length >= 2 &&
                Number.isFinite(point[0]) &&
                Number.isFinite(point[1]),
        );
    const query: Triangle = validQuery
        ? (task.query!.map((p) => [p[0], p[1]] as Point) as Triangle)
        : [
              [-6, -6],
              [7, -4],
              [0, 10],
          ];
    const leafSize = typeof task.leafSize === "number" ? Math.max(1, Math.trunc(task.leafSize)) : 3;

    const indexed: IndexedPoint[] = rawPoints.map(([x, y], index) => ({ x, y, index }));
    const root = buildTree(indexed, 0, leafSize, { next: 0 });

    const states = new Map<number, EntityState>();
    const answer: number[] = [];
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: pointNodes(indexed, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "point",
            meta: {
                points: indexed.length,
                reported: answer.length,
                answer: [...answer].sort((a, b) => a - b).join(","),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        "Build a partition tree: every node stores a bounding triangle around its points.",
        0,
    );
    yield emit(
        `Query with triangle ${query.map((p) => `(${p[0]},${p[1]})`).join(" ")} from the root.`,
        1,
    );

    function* search(node: PartitionNode): Generator<VisualFrame, void, unknown> {
        if (triangleDisjoint(node.bounds, query)) {
            for (const point of node.points) states.set(point.index, "unvisited");
            yield emit(
                `Node ${node.id} at depth ${node.depth}: bound is disjoint, prune ${node.points.length} point(s).`,
                2,
                {
                    node: node.id,
                    depth: node.depth,
                    action: "prune",
                },
            );
            return;
        }
        if (triangleInside(node.bounds, query)) {
            for (const point of node.points) {
                states.set(point.index, "sorted");
                answer.push(point.index);
            }
            yield emit(
                `Node ${node.id}: bound lies inside the query, report all ${node.points.length} point(s).`,
                3,
                {
                    node: node.id,
                    depth: node.depth,
                    action: "take",
                },
            );
            return;
        }
        if (node.children.length === 0) {
            for (const point of node.points) {
                const inside = pointInTriangle([point.x, point.y], query);
                states.set(point.index, inside ? "path" : "idle");
                yield emit(
                    `Leaf ${node.id}: point ${point.index} at (${point.x},${point.y}) is ${inside ? "inside" : "outside"}.`,
                    5,
                    { node: node.id, depth: node.depth, point: point.index, inside },
                );
                if (inside) {
                    answer.push(point.index);
                    yield emit(`Add point ${point.index} to the answer.`, 6, {
                        node: node.id,
                        point: point.index,
                    });
                }
            }
            return;
        }
        for (const point of node.points) states.set(point.index, "comparing");
        yield emit(
            `Node ${node.id}: bound crosses the query, so split into ${node.children.length} children.`,
            4,
            {
                node: node.id,
                depth: node.depth,
                action: "split",
            },
        );
        for (const child of node.children) yield* search(child);
    }

    yield* search(root);

    for (const point of indexed) {
        if (answer.includes(point.index)) states.set(point.index, "sorted");
    }
    yield emit(
        `Done: ${answer.length} point(s) inside the triangle: ${[...answer].sort((a, b) => a - b).join(", ") || "none"}.`,
        7,
        { done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Build a tree whose nodes hold shrinking groups of points, each wrapped in a triangle. For a query triangle, a node's wrapper is either completely outside (throw the whole subtree away), completely inside (count every point at once), or straddling (open it up). Only straddling nodes cost real work, which is what makes the query sublinear.",
        invariants: [
            "Every point of a node lies inside that node's bounding triangle.",
            "Points in a parent are partitioned among its children with no overlap.",
            "Pruned subtrees contain no point inside the query triangle.",
        ],
        correctness:
            "If a node's bounding triangle is disjoint from the query, no point in the node can be inside the query, so pruning loses nothing. If the bounding triangle is contained in the query, every point of the node is inside, so reporting all of them is exact. Otherwise the node is split and the argument repeats on each child; at a leaf every point is tested directly. Induction on the tree depth proves that the final answer is exactly the set of points inside the query.",
        complexityRationale:
            "Balanced three-way splits give a tree of depth O(log n) with O(n) total storage. A simplex query intersects only O(sqrt n) canonical subsets in the planar worst case, giving roughly O(sqrt n) query time; loose bounding triangles add a constant factor. Building sorts each level, O(n log n) overall.",
        uses: [
            "Range counting and reporting in computational geometry",
            "Spatial databases and collision broad phases",
            "Preprocessing for halfspace and simplex queries",
        ],
        references: [
            "Matousek, Efficient Partition Trees, Discrete and Computational Geometry, 1992",
            "de Berg, Cheong, van Kreveld, and Overmars, Computational Geometry: Algorithms and Applications, Chapter 7",
            "Agarwal and Erickson, Geometric Range Searching and Its Relatives, Advances in Discrete and Computational Geometry, 1999",
        ],
        workedExample:
            "With points forming a rough diagonal and a large triangle covering the lower half, the root bound straddles the query and splits. The left child's bound is disjoint and is pruned in one step, while the right child's bound lies inside and all its points are reported together.",
    },
    id: "simplex-range-searching",
    name: "Simplex Range Searching",
    category: "searching",
    complexity: { time: "O(n log n) build, ~O(√n) query", space: "O(n)" },
    defaultInput: {
        points: [
            [1, 1],
            [2, 4],
            [3, 2],
            [5, 5],
            [6, 1],
            [7, 4],
            [8, 2],
            [4, 7],
            [9, 6],
            [2, 8],
            [6, 8],
            [10, 3],
        ],
        query: [
            [-6, -6],
            [7, -4],
            [0, 10],
        ],
        leafSize: 3,
    },
    visualType: "point",
    run,
    pseudocode: [
        "build a partition tree over the points, each node storing a bounding simplex",
        "start the query at the root with an empty answer",
        "if the node's simplex is outside the query simplex, prune it",
        "if the node's simplex is inside the query simplex, report all its points",
        "otherwise recurse into each child",
        "at a leaf, test every point against the query simplex",
        "add the points that fall inside",
        "done: return the reported points",
    ],
};

export default module;
