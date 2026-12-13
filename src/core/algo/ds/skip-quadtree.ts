/**
 * skip-quadtree.ts - Skip Quadtree for Point Location
 *
 * A skip quadtree stacks several compressed quadtrees over the same points.
 * The top level holds only a random few points, the next level holds more, and
 * the bottom level holds all of them. A query descends the sparse top level
 * first, which resolves most of the square quickly, then refines the answer on
 * denser levels. Each level is a compressed quadtree: a square stops splitting
 * as soon as it holds a single point.
 *
 * Time:  O(log n) expected location, O(n) build
 * Space: O(n) expected across all levels
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface QuadNode {
    x0: number;
    y0: number;
    size: number;
    point: number | null;
    children: Array<QuadNode | null>;
    count: number;
}

const GRID = 16;
const LEVELS = 4;

/** Deterministic pseudo-random level for a point, spread over 0..3. */
function pointLevel(x: number, y: number): number {
    return ((x * 31 + y * 17) >>> 1) % LEVELS;
}

/** Build a compressed quadtree over the given global point indices. */
function buildNode(
    x0: number,
    y0: number,
    size: number,
    indices: number[],
    points: Point[],
): QuadNode | null {
    if (indices.length === 0) {
        return null;
    }
    if (indices.length === 1 || size === 1) {
        return {
            x0,
            y0,
            size,
            point: indices[0] ?? null,
            children: [null, null, null, null],
            count: indices.length,
        };
    }
    const half = size / 2;
    const buckets: number[][] = [[], [], [], []];
    for (const index of indices) {
        const [px, py] = points[index] ?? [0, 0];
        const qx = px >= x0 + half ? 1 : 0;
        const qy = py >= y0 + half ? 1 : 0;
        buckets[qy * 2 + qx]?.push(index);
    }
    const children: Array<QuadNode | null> = [null, null, null, null];
    for (let qy = 0; qy < 2; qy += 1) {
        for (let qx = 0; qx < 2; qx += 1) {
            children[qy * 2 + qx] = buildNode(
                x0 + qx * half,
                y0 + qy * half,
                half,
                buckets[qy * 2 + qx] ?? [],
                points,
            );
        }
    }
    return { x0, y0, size, point: null, children, count: indices.length };
}

/** Walk down one level toward the query, returning the path of visited nodes. */
function descend(root: QuadNode, query: Point): QuadNode[] {
    const path: QuadNode[] = [root];
    let node = root;
    while (node.children.some((child) => child !== null)) {
        const half = node.size / 2;
        const qx = query[0] >= node.x0 + half ? 1 : 0;
        const qy = query[1] >= node.y0 + half ? 1 : 0;
        const child = node.children[qy * 2 + qx];
        if (!child) {
            break;
        }
        node = child;
        path.push(node);
    }
    return path;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; query?: Point } | null) ?? {};
    const points: Point[] = task.points ?? [
        [2, 2],
        [5, 1],
        [10, 3],
        [3, 9],
        [12, 11],
        [7, 7],
        [14, 5],
        [9, 13],
    ];
    const query: Point = task.query ?? [6, 6];

    const levels = points.map(([x, y]) => pointLevel(x, y));
    const levelSets: number[][] = [];
    for (let level = LEVELS - 1; level >= 0; level -= 1) {
        const indices: number[] = [];
        levels.forEach((value, index) => {
            if (value >= level) {
                indices.push(index);
            }
        });
        levelSets.push(indices);
    }
    const roots = levelSets.map((indices) => buildNode(0, 0, GRID, indices, points));

    let step = 0;
    const makeEntities = (
        level: number,
        path: QuadNode[],
        leaf: QuadNode | null,
    ): VisualEntity[] => {
        const entities: VisualEntity[] = points.map(([x, y], index) => {
            let state: EntityState = "unvisited";
            if (levels[index]! >= level) {
                state = "idle";
            }
            if (leaf && leaf.point === index) {
                state = "sorted";
            }
            return {
                id: `point-${index}`,
                type: "node" as const,
                label: `${x},${y}`,
                value: index,
                state,
                x,
                y,
                width: 0,
                height: 0,
                metadata: { level: levels[index] ?? 0 },
            };
        });
        entities.push({
            id: "query",
            type: "node" as const,
            label: `Q ${query[0]},${query[1]}`,
            value: "query",
            state: "comparing",
            x: query[0],
            y: query[1],
            width: 0,
            height: 0,
            metadata: { role: "query" },
        });
        path.forEach((node, depth) => {
            entities.push({
                id: `cell-${depth}`,
                type: "cell" as const,
                label: `${node.size}×${node.size} · ${node.count}`,
                value: node.count,
                state: depth === path.length - 1 ? "active" : "highlight",
                x: node.x0,
                y: node.y0,
                width: node.size,
                height: node.size,
                metadata: {
                    level,
                    depth,
                    x0: node.x0,
                    y0: node.y0,
                    size: node.size,
                    count: node.count,
                },
            });
        });
        return entities;
    };

    const push = (
        level: number,
        path: QuadNode[],
        leaf: QuadNode | null,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(level, path, leaf),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                level,
                levels: [...levels],
                query: `${query[0]},${query[1]}`,
                pathSizes: path.map((node) => node.size),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield push(
        LEVELS - 1,
        [],
        null,
        `Skip quadtree over ${points.length} points; levels are ${levels.join(", ")}.`,
        0,
    );

    let finalSize = GRID;
    let finalPoint = -1;
    let finalCount = 0;
    let finalX0 = 0;
    let finalY0 = 0;
    for (let index = 0; index < roots.length; index += 1) {
        const level = LEVELS - 1 - index;
        const root = roots[index];
        if (!root) {
            continue;
        }
        yield push(level, [], null, `Entering level ${level} with ${root.count} point(s).`, 1);
        const path = descend(root, query);
        for (let depth = 0; depth < path.length; depth += 1) {
            const node = path[depth]!;
            const isLeaf = depth === path.length - 1;
            yield push(
                level,
                path.slice(0, depth + 1),
                isLeaf ? node : null,
                isLeaf
                    ? `Level ${level} leaf ${node.size}×${node.size} at (${node.x0},${node.y0}) holds ${node.count} point(s).`
                    : `Query lies in the ${node.size}×${node.size} cell at (${node.x0},${node.y0}); ${node.count} point(s) inside.`,
                isLeaf ? 3 : 2,
                { cellSize: node.size, x0: node.x0, y0: node.y0, count: node.count },
            );
        }
        const leaf = path[path.length - 1]!;
        if (leaf.point !== null) {
            yield push(
                level,
                path,
                leaf,
                `Level ${level}: point ${leaf.point} is isolated in a ${leaf.size}×${leaf.size} cell; refine below.`,
                4,
                { cellSize: leaf.size, pointId: leaf.point },
            );
        }
        finalSize = leaf.size;
        finalPoint = leaf.point ?? -1;
        finalCount = leaf.count;
        finalX0 = leaf.x0;
        finalY0 = leaf.y0;
    }

    if (finalPoint < 0 && finalCount > 0) {
        const half = finalSize;
        const inside = points.findIndex(
            ([x, y]) => x >= finalX0 && x < finalX0 + half && y >= finalY0 && y < finalY0 + half,
        );
        finalPoint = inside;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(0, [], null).map((entity) =>
            entity.id === `point-${finalPoint}`
                ? { ...entity, state: "sorted" as EntityState }
                : entity,
        ),
        edges: [],
        description:
            finalCount === 1
                ? `Located query in a ${finalSize}×${finalSize} cell isolating point ${finalPoint}.`
                : finalCount > 0
                  ? `Located query in a ${finalSize}×${finalSize} cell holding ${finalCount} points, e.g. ${finalPoint}.`
                  : `Query falls in an empty ${finalSize}×${finalSize} region.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            levels: [...levels],
            query: `${query[0]},${query[1]}`,
            cellSize: finalSize,
            pointId: finalPoint,
            count: finalCount,
        },
    };
}

const module: AlgorithmModule = {
    id: "skip-quadtree",
    name: "Skip Quadtree",
    category: "data-structures",
    complexity: { time: "O(log n) expected", space: "O(n) expected" },
    defaultInput: {
        points: [
            [2, 2],
            [5, 1],
            [10, 3],
            [3, 9],
            [12, 11],
            [7, 7],
            [14, 5],
            [9, 13],
        ],
        query: [6, 6],
    },
    visualType: "point",
    run,
    pseudocode: [
        "assign each point a random level; level 0 holds every point",
        "for level L from the top down to 0:",
        "descend the level-L quadtree toward the query",
        "stop at the leaf that contains the query",
        "if the leaf isolates a point, remember it and narrow the search",
        "done: report the point in the smallest located cell",
    ],
    education: {
        intuition:
            "A quadtree splits a square into four until each cell holds at most one point. The skip quadtree builds several such trees over random subsets, so the top tree is tiny and the bottom tree has everything. The query starts where points are sparse, settles into a small square quickly, and then refines inside that square using denser levels.",
        invariants: [
            "Every point appears on level L exactly when its assigned level is at least L.",
            "A compressed quadtree node is a leaf as soon as it holds a single point.",
            "The query path at each level stays inside the cell already located at the level above.",
        ],
        correctness:
            "Each level is an independent compressed quadtree over a subset of the points, and descent always follows the unique quadrant containing the query. The bottom level contains every point, so its leaf is the finest located cell. Random promotion of points keeps each level sparse with high probability, which is what bounds the expected depth of work.",
        complexityRationale:
            "A point is promoted to level L with probability 4 to the minus L, so the expected number of points on a level decays geometrically. Location visits O(1) levels of O(log n) depth in expectation, and every point is stored once per level it reaches, for O(n) expected space.",
        uses: [
            "Collision detection and particle simulation in two dimensions",
            "Nearest-neighbor lookups in image and geometry pipelines",
            "Dynamic spatial indexes for games and mesh processing",
        ],
        references: [
            "Eppstein, Goodrich, and Sun, The Skip Quadtree: A Simple Dynamic Data Structure for Multidimensional Data, 2005",
            "Samet, Foundations of Multidimensional and Metric Data Structures, 2006",
        ],
        workedExample:
            "With the default points, the query (6,6) enters a 16×16 cell holding eight points. The cell shrinks to 8×8 with three points and then to 4×4 with one point, where the single occupant (7,7) is isolated and reported.",
    },
};

export default module;
