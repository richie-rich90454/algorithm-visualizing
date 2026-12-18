/**
 * icicle-tree-layout.ts – Icicle Tree Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An icicle plot turns a rooted hierarchy into a stack of horizontal bars.
 * Depth runs down the picture and breadth runs across it: every leaf owns one
 * unit of horizontal space, and every internal node owns exactly the space of
 * its descendants. Children are packed left to right inside their parent, so
 * the bars tile the root's full span without gaps or overlaps.
 *
 * The layout is the tree equivalent of a partition diagram and is widely used
 * for file systems, call trees, and profile flame graphs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one pass for depths, one for widths, one for offsets
 *   Space: O(n) for children, widths, and positions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being sized or placed is YELLOW (comparing).
 *   - Nodes with a finished width are ORANGE (visited).
 *   - Nodes with a finished offset are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A node's pixel width is its leaf count times the leaf unit.
 *   - Sibling spans tile the parent span exactly.
 *   - Every leaf has the same width, so wide subtrees are the bushy ones.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface LayoutInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const UNIT = 34;
const LEVEL = 62;
const BAR_HEIGHT = 16;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LayoutInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "C",
            },
        ),
    );
    breakParentCycles(parentMap);
    const ids = [...(task.ids ?? ["A", "B", "C", "D", "E", "F", "G"])];
    for (const [child, parent] of parentMap) {
        if (!ids.includes(child)) {
            ids.push(child);
        }
        if (parent !== null && !ids.includes(parent)) {
            ids.push(parent);
        }
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id) ?? null;
            return parent === null || !ids.includes(parent);
        }) ?? ids[0];

    const depth = new Map<string, number>();
    const order: string[] = [];
    if (root) {
        depth.set(root, 0);
        const queue: string[] = [root];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i] as string;
            order.push(u);
            for (const child of children.get(u) ?? []) {
                depth.set(child, (depth.get(u) ?? 0) + 1);
                queue.push(child);
            }
        }
    }

    const leafWidth = new Map<string, number>();
    const xPos = new Map<string, number>();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: string | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const id = node.label;
            const x = xPos.get(id);
            const width = leafWidth.get(id);
            let state: EntityState = "unvisited";
            if (id === active) {
                state = "comparing";
            } else if (x !== undefined) {
                state = "sorted";
            } else if (width !== undefined) {
                state = "visited";
            }
            return {
                ...node,
                state,
                x: x ?? 0,
                y: (depth.get(id) ?? 0) * LEVEL,
                width: width === undefined ? 0 : width * UNIT,
                height: BAR_HEIGHT,
                metadata: {
                    ...node.metadata,
                    depth: depth.get(id) ?? 0,
                    leaves: width ?? 0,
                },
            };
        });
        const placed = new Set(xPos.keys());
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({
                ...edge,
                state:
                    placed.has(edge.sourceId.replace("node-", "")) &&
                    placed.has(edge.targetId.replace("node-", ""))
                        ? "path"
                        : "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "point",
            meta: { nodes: ids.length, placed: xPos.size, ...extra },
        };
    };

    if (!root) {
        yield snap("Empty tree: there is nothing to lay out.", 0, null);
        return;
    }

    yield snap(`Root the tree at ${root} and collect each node's children.`, 0, root, {
        root,
    });

    yield snap(
        `Depth of every node: ${ids.map((id) => `${id}=${depth.get(id) ?? 0}`).join(", ")}.`,
        1,
        root,
        { maxDepth: Math.max(...ids.map((id) => depth.get(id) ?? 0)) },
    );

    const post: string[] = [];
    const visited = new Set<string>();
    const visit = (u: string): void => {
        if (visited.has(u)) {
            return;
        }
        visited.add(u);
        for (const child of children.get(u) ?? []) {
            visit(child);
        }
        post.push(u);
    };
    visit(root);
    for (const id of ids) {
        visit(id);
    }

    for (const u of post) {
        const kids = children.get(u) ?? [];
        if (kids.length === 0) {
            leafWidth.set(u, 1);
            yield snap(`Leaf ${u} gets one unit of width.`, 2, u, { node: u, width: 1 });
        } else {
            const width = kids.reduce((sum, child) => sum + (leafWidth.get(child) ?? 0), 0);
            leafWidth.set(u, width);
            yield snap(`Internal node ${u} sums its children to ${width} unit(s).`, 3, u, {
                node: u,
                width,
            });
        }
    }

    xPos.set(root, 0);
    yield snap(`Place the root ${root} at horizontal offset 0.`, 4, root, { node: root, x: 0 });

    for (const u of order) {
        let cursor = xPos.get(u) ?? 0;
        const kids = children.get(u) ?? [];
        for (const child of kids) {
            xPos.set(child, cursor);
            cursor += (leafWidth.get(child) ?? 0) * UNIT;
        }
        if (kids.length > 0) {
            yield snap(
                `Pack children [${kids.join(", ")}] of ${u} left to right from ${xPos.get(u) ?? 0}.`,
                5,
                u,
                { node: u, firstChild: kids[0] ?? "", lastChild: kids[kids.length - 1] ?? "" },
            );
        }
    }

    yield snap("Icicle layout complete: every bar spans its subtree's leaves.", 6, null, {
        totalWidth: (leafWidth.get(root) ?? 0) * UNIT,
    });
}

const module: AlgorithmModule = {
    id: "icicle-tree-layout",
    name: "Icicle Tree Layout",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and collect children of every node",
        "compute the depth of every node with a preorder walk",
        "give each leaf one unit of partition width",
        "sum child widths bottom-up for every internal node",
        "place the root at horizontal offset zero",
        "pack children left to right inside the parent span",
        "return the finished icicle layout",
    ],
    education: {
        intuition:
            "An icicle plot is a hierarchy drawn as nested horizontal bars. Leaves share the width equally, and each parent is exactly as wide as all of its descendants combined, so the picture reads like a sideways partition of the root.",
        invariants: [
            "Every leaf has the same width, one unit.",
            "A node's width equals the sum of its children's widths.",
            "Sibling spans are disjoint and tile the parent span exactly.",
            "All nodes at the same depth share the same vertical row.",
        ],
        correctness:
            "The bottom-up pass assigns each leaf one unit and each parent the sum of its children, which inductively makes a node's width equal to its leaf count. The top-down pass keeps a cursor starting at the parent's left edge and advances it by each child's width, so consecutive children touch without gaps and the last child ends exactly at the parent's right edge. Every node therefore occupies its own subtree's span.",
        complexityRationale:
            "Each node is visited once to record its depth, once to compute its width, and once to assign an offset, so the total work is linear. The child lists, width table, and offset table each hold one entry per node, giving O(n) space.",
        uses: [
            "Flame graphs for profiler output",
            "Disk usage and file system browsers",
            "Org charts and taxonomic breakdowns",
            "Call-tree exploration in debuggers",
        ],
        references: [
            "Kruskal and Landwehr, Icicle Plots: Better Displays for Hierarchical Clustering, 1983",
            "Bostock, Ogievetsky, and Heer, D3: Data-Driven Documents, 2011",
        ],
        workedExample:
            "For a root with two children, one a leaf and one with two leaves, the first child gets width 1 and the second gets width 2. The root has width 3 and spans offsets 0 to 3; the children occupy 0 to 1 and 1 to 3.",
    },
};

export default module;
