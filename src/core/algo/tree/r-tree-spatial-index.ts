/**
 * r-tree-spatial-index.ts - R-Tree Construction and Range Query
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An R-tree indexes rectangles. Leaves hold the data objects, and every
 * internal entry stores the minimum bounding rectangle of its child, so a
 * query can discard a whole subtree as soon as its box misses the search
 * rectangle. This module inserts points one at a time: it descends choosing the
 * child whose box needs the least area enlargement, inserts at the leaf, and
 * repairs overflow with the quadratic split, which picks seeds with maximum
 * dead space and then assigns the rest to the group that grows least. Splits
 * propagate upward and a split root grows a new root, keeping all leaves at
 * the same level. Finally a range query reports the points inside a rectangle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log_M n) expected per insert, O(sqrt(n) + k) for a range query
 *   Space: O(n / M) nodes for n points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The leaf receiving a point is YELLOW (active).
 *   - Nodes on the insertion path are ORANGE (comparing).
 *   - A split pair is BLUE (swapped).
 *   - Leaves returned by the query are GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Point {
    id: string;
    x: number;
    y: number;
}

interface Box {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

interface Entry {
    key: string;
    box: Box;
    child?: TreeNode;
    point?: Point;
}

interface TreeNode {
    id: string;
    level: number;
    entries: Entry[];
    parent: TreeNode | null;
}

const DEFAULT_POINTS: Point[] = [
    { id: "p1", x: 1, y: 1 },
    { id: "p2", x: 2, y: 8 },
    { id: "p3", x: 3, y: 3 },
    { id: "p4", x: 6, y: 2 },
    { id: "p5", x: 7, y: 7 },
    { id: "p6", x: 8, y: 4 },
    { id: "p7", x: 9, y: 9 },
];

const DEFAULT_QUERY = { minX: 2, minY: 2, maxX: 7, maxY: 8 };
const MAX_ENTRIES = 3;
const MIN_ENTRIES = 2;

function pointBox(point: Point): Box {
    return { minX: point.x, minY: point.y, maxX: point.x, maxY: point.y };
}

function unionBox(a: Box, b: Box): Box {
    return {
        minX: Math.min(a.minX, b.minX),
        minY: Math.min(a.minY, b.minY),
        maxX: Math.max(a.maxX, b.maxX),
        maxY: Math.max(a.maxY, b.maxY),
    };
}

function area(box: Box): number {
    return (box.maxX - box.minX) * (box.maxY - box.minY);
}

function entryBox(entry: Entry): Box {
    return entry.child ? nodeBox(entry.child) : entry.box;
}

function nodeBox(node: TreeNode): Box {
    if (node.entries.length === 0) {
        return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    }
    let box = entryBox(node.entries[0] as Entry);
    for (const entry of node.entries.slice(1)) box = unionBox(box, entryBox(entry));
    return box;
}

function enlargement(box: Box, add: Box): number {
    return area(unionBox(box, add)) - area(box);
}

function boxText(box: Box): string {
    return `(${box.minX},${box.minY})-(${box.maxX},${box.maxY})`;
}

function normalize(
    input: unknown,
): { points: Point[]; query: Box } {
    const task =
        (input as { points?: Point[]; query?: Box } | null) ?? {};
    const points = (task.points ?? DEFAULT_POINTS)
        .filter(
            (point) =>
                typeof point?.id === "string" &&
                Number.isFinite(point.x) &&
                Number.isFinite(point.y),
        )
        .map((point) => ({ id: point.id, x: point.x, y: point.y }));
    const query = task.query ?? DEFAULT_QUERY;
    return {
        points,
        query: {
            minX: Math.min(query.minX, query.maxX),
            minY: Math.min(query.minY, query.maxY),
            maxX: Math.max(query.minX, query.maxX),
            maxY: Math.max(query.minY, query.maxY),
        },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { points, query } = normalize(input);
    let nextId = 0;
    let root: TreeNode = { id: `R${nextId++}`, level: 0, entries: [], parent: null };
    let step = 0;
    let activeId: string | null = null;
    let splitIds: string[] = [];
    const path = new Set<string>();
    let queryResult: Set<string> = new Set();
    let queryVisited = new Set<string>();

    const collect = (node: TreeNode): TreeNode[] => {
        const result: TreeNode[] = [node];
        for (const entry of node.entries) {
            if (entry.child) result.push(...collect(entry.child));
        }
        return result;
    };

    const leaves = (): TreeNode[] => collect(root).filter((node) => node.level === 0);

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const all = collect(root);
        const entities: VisualEntity[] = all.map((node) => {
            const box = nodeBox(node);
            const pointText = node.entries
                .filter((entry) => entry.point)
                .map((entry) => entry.point?.id)
                .join(",");
            return {
                id: `node-${node.id}`,
                type: "node",
                label:
                    node.level === 0
                        ? `${node.id}{${pointText || "-"}}`
                        : `${node.id}[${node.entries.length}]`,
                value: node.id,
                state: (queryResult.has(node.id)
                    ? "sorted"
                    : splitIds.includes(node.id)
                      ? "swapped"
                      : node.id === activeId
                        ? "active"
                        : path.has(node.id)
                          ? "comparing"
                          : "unvisited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: node.parent ? `node-${node.parent.id}` : "root",
                    level: node.level,
                    entries: node.entries.length,
                    box: boxText(box),
                    points: pointText,
                },
            };
        });
        const edges: VisualEdge[] = [];
        for (const node of all) {
            for (const entry of node.entries) {
                if (!entry.child) continue;
                edges.push({
                    id: `edge-${node.id}-${entry.child.id}`,
                    sourceId: `node-${node.id}`,
                    targetId: `node-${entry.child.id}`,
                    label: "",
                    state: path.has(entry.child.id) ? "active" : "idle",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                maxEntries: MAX_ENTRIES,
                minEntries: MIN_ENTRIES,
                height: Math.max(...all.map((node) => node.level)) + 1,
                nodes: all.length,
                pointCount: leaves().reduce(
                    (total, leaf) => total + leaf.entries.filter((entry) => entry.point).length,
                    0,
                ),
                query: boxText(query),
                queryResult: [...queryResult].sort().join(","),
                queryVisited: queryVisited.size,
                ...extra,
            },
        };
    };

    yield snapshot("Start with a single empty root leaf.", 0, { root: root.id });

    for (const point of points) {
        yield snapshot(`Insert ${point.id} at (${point.x}, ${point.y}).`, 1);
        const target = pointBox(point);

        let node = root;
        path.clear();
        path.add(node.id);
        while (node.level > 0) {
            let pick: Entry | null = null;
            for (const entry of node.entries) {
                if (!entry.child) continue;
                if (pick === null) {
                    pick = entry;
                    continue;
                }
                const grow = enlargement(entryBox(entry), target);
                const bestGrow = enlargement(entryBox(pick), target);
                if (
                    grow < bestGrow ||
                    (grow === bestGrow && area(entryBox(entry)) < area(entryBox(pick))) ||
                    (grow === bestGrow &&
                        area(entryBox(entry)) === area(entryBox(pick)) &&
                        entry.key < pick.key)
                ) {
                    pick = entry;
                }
            }
            if (!pick || !pick.child) break;
            node = pick.child;
            path.add(node.id);
        }
        activeId = node.id;
        yield snapshot(
            `Choose leaf ${node.id}: it needs the least area enlargement for ${point.id}.`,
            2,
            { chosen: node.id },
        );

        node.entries.push({ key: `p-${point.id}`, box: target, point });
        yield snapshot(`Insert ${point.id} into leaf ${node.id}.`, 3, {
            leaf: node.id,
            leafEntries: node.entries.length,
        });

        while (node.entries.length > MAX_ENTRIES) {
            const entries = node.entries.slice();
            let seedA = 0;
            let seedB = 1;
            let worst = -Infinity;
            for (let i = 0; i < entries.length; i += 1) {
                for (let j = i + 1; j < entries.length; j += 1) {
                    const a = entries[i] as Entry;
                    const b = entries[j] as Entry;
                    const dead = area(unionBox(entryBox(a), entryBox(b))) - area(entryBox(a)) - area(entryBox(b));
                    if (dead > worst) {
                        worst = dead;
                        seedA = i;
                        seedB = j;
                    }
                }
            }
            const first = entries[seedA] as Entry;
            const second = entries[seedB] as Entry;
            const groupA: Entry[] = [first];
            const groupB: Entry[] = [second];
            const rest = entries.filter((_, index) => index !== seedA && index !== seedB);
            let boxA = entryBox(first);
            let boxB = entryBox(second);
            while (rest.length > 0) {
                if (groupA.length + rest.length === MIN_ENTRIES) {
                    for (const entry of rest) {
                        groupA.push(entry);
                        boxA = unionBox(boxA, entryBox(entry));
                    }
                    break;
                }
                if (groupB.length + rest.length === MIN_ENTRIES) {
                    for (const entry of rest) {
                        groupB.push(entry);
                        boxB = unionBox(boxB, entryBox(entry));
                    }
                    break;
                }
                let pick = 0;
                let pickScore = -1;
                for (let index = 0; index < rest.length; index += 1) {
                    const entry = rest[index] as Entry;
                    const score = Math.abs(
                        enlargement(boxA, entryBox(entry)) - enlargement(boxB, entryBox(entry)),
                    );
                    if (score > pickScore) {
                        pickScore = score;
                        pick = index;
                    }
                }
                const entry = rest.splice(pick, 1)[0] as Entry;
                const growA = enlargement(boxA, entryBox(entry));
                const growB = enlargement(boxB, entryBox(entry));
                if (growA < growB || (growA === growB && area(boxA) <= area(boxB))) {
                    groupA.push(entry);
                    boxA = unionBox(boxA, entryBox(entry));
                } else {
                    groupB.push(entry);
                    boxB = unionBox(boxB, entryBox(entry));
                }
            }

            const sibling: TreeNode = {
                id: `R${nextId++}`,
                level: node.level,
                entries: groupB,
                parent: node.parent,
            };
            for (const entry of groupB) if (entry.child) entry.child.parent = sibling;
            node.entries = groupA;
            for (const entry of groupA) if (entry.child) entry.child.parent = node;
            splitIds = [node.id, sibling.id];
            yield snapshot(
                `Node ${node.id} overflows: quadratic split into ${node.id} and ${sibling.id}.`,
                4,
                { split: `${node.id},${sibling.id}` },
            );

            if (node.parent === null) {
                const newRoot: TreeNode = {
                    id: `R${nextId++}`,
                    level: node.level + 1,
                    entries: [
                        { key: `n-${node.id}`, box: nodeBox(node), child: node },
                        { key: `n-${sibling.id}`, box: nodeBox(sibling), child: sibling },
                    ],
                    parent: null,
                };
                node.parent = newRoot;
                sibling.parent = newRoot;
                root = newRoot;
                yield snapshot(`The root split, so grow a new root ${newRoot.id}.`, 5, {
                    root: newRoot.id,
                });
                break;
            }

            const parent = node.parent;
            parent.entries.push({ key: `n-${sibling.id}`, box: nodeBox(sibling), child: sibling });
            node = parent;
            path.add(node.id);
        }
        activeId = null;
        splitIds = [];
    }

    path.clear();
    yield snapshot("The R-tree is built: every parent box contains its children.", 6, {
        height: Math.max(...collect(root).map((node) => node.level)) + 1,
    });

    // Range query.
    const inside = (point: Point): boolean =>
        point.x >= query.minX &&
        point.x <= query.maxX &&
        point.y >= query.minY &&
        point.y <= query.maxY;
    const hit = new Set<string>();
    const visited = new Set<string>();
    const visit = (node: TreeNode): void => {
        visited.add(node.id);
        const box = nodeBox(node);
        const misses =
            box.maxX < query.minX ||
            box.minX > query.maxX ||
            box.maxY < query.minY ||
            box.minY > query.maxY;
        if (misses) return;
        if (node.level === 0) {
            for (const entry of node.entries) {
                if (entry.point && inside(entry.point)) hit.add(entry.point.id);
            }
            return;
        }
        for (const entry of node.entries) if (entry.child) visit(entry.child);
    };
    visit(root);
    queryResult = new Set(
        collect(root)
            .filter((node) =>
                node.entries.some((entry) => entry.point && hit.has(entry.point.id)),
            )
            .map((node) => node.id),
    );
    queryVisited = visited;
    yield snapshot(
        `Range query ${boxText(query)} visited ${visited.size} node(s) and found ${[...hit].sort().join(", ") || "nothing"}.`,
        7,
        { result: [...hit].sort().join(","), answer: [...hit].length },
    );
}

const module: AlgorithmModule = {
    id: "r-tree-spatial-index",
    name: "R-Tree Spatial Index",
    category: "tree",
    complexity: { time: "O(log n) insert, O(√n + k) query", space: "O(n / M)" },
    defaultInput: { points: DEFAULT_POINTS, query: DEFAULT_QUERY },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty root leaf",
        "for each point:",
        "  descend to the leaf whose box grows least",
        "  insert the point into that leaf",
        "  split an overflowing node with the quadratic split",
        "  propagate the split upward, growing a new root if needed",
        "the tree is built: every parent box contains its children",
        "answer a range query by pruning boxes that miss the rectangle",
    ],
    education: {
        intuition:
            "Think of each subtree as a rubber band stretched around everything below it. To insert a point, walk down the band that has to stretch the least, then drop the point at the bottom. When a node holds too many entries, two groups are formed that are as far apart as possible and the rest joins whichever group grows less. A query only opens a band that overlaps the search rectangle, so whole subtrees are discarded at once.",
        invariants: [
            "Every non-root node holds between the minimum and maximum number of entries, and the root holds at least two unless it is a leaf.",
            "Each entry's box is exactly the bounding box of the child it points to, so a parent box contains all descendant boxes.",
            "All leaves sit at the same level, because splits propagate upward and only a split root adds a level.",
        ],
        correctness:
            "Insertion always places the point in exactly one leaf and repairs overflow by partitioning the entries into two nonempty groups, so no point is lost or duplicated. The bounding boxes are recomputed from the entries, so containment holds by construction. For the query, a subtree whose box misses the rectangle cannot contain a point inside it, so pruning it is safe; every remaining leaf is checked point by point, which makes the reported set exactly the points in the rectangle.",
        complexityRationale:
            "The tree height is logarithmic in the number of points for a balanced R-tree, and each insertion touches one path plus the splits on it, giving expected O(log n) work. A range query visits O(sqrt(n)) nodes in the worst case for 2D data plus one unit per reported point. Each node stores at most M entries, so n points occupy O(n / M) nodes.",
        uses: [
            "Spatial databases and geographic information systems",
            "Collision detection and nearest-neighbor queries",
            "Indexing rectangles for map overlays and CAD",
        ],
        references: [
            "Guttman, R-Trees: A Dynamic Index Structure for Spatial Searching, SIGMOD, 1984",
            "Beckmann, Kriegel, Schneider, and Seeger, The R*-tree, SIGMOD, 1990",
            "Samet, Foundations of Multidimensional and Metric Data Structures, Morgan Kaufmann, 2006",
        ],
        workedExample:
            "With M = 3, the first three points fill the root leaf. The fourth point overflows it, so the quadratic split partitions the entries into two leaves and the root becomes an internal node with two children. Further overflows split leaves or the root again, and all leaves stay at the same level.",
    },
};

export default module;
