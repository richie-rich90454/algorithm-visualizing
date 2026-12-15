/**
 * sunburst-tree-layout.ts - Sunburst Tree Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sunburst turns a hierarchy into a set of concentric rings. The root owns
 * the whole circle, and each node's angular sector is divided among its
 * children in proportion to the number of leaves below them. Depth fixes the
 * radius: a node at depth d occupies the annulus from d*R to (d+1)*R. The
 * result is a space-filling radial partition in which every leaf gets a
 * non-zero wedge and no two nodes overlap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one post-order pass for leaf counts, one pre-order pass
 *   Space: O(n) for the child lists, sectors, and geometry
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - Nodes already placed are GREEN (sorted).
 *   - Edges of the current node are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Child sectors partition the parent sector exactly.
 *   - A node's inner radius equals its depth times R.
 *   - Angular width is proportional to the subtree leaf count.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface LayoutInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const TAU = Math.PI * 2;
const RING = 55;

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
    const rawIds = task.ids ?? ["A", "B", "C", "D", "E", "F", "G"];
    const ids = [...new Set(rawIds.filter((id): id is string => typeof id === "string"))];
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

    let stepNumber = 0;
    const leafCount = new Map<string, number>();
    const sector = new Map<string, [number, number]>();
    const geometry = new Map<string, { depth: number; inner: number; outer: number; angle: number; x: number; y: number }>();
    const placed = new Set<string>();

    const buildNodes = (active: string | null): VisualFrame["entities"] =>
        nodes.map((node) => {
            const label = node.label;
            let state: EntityState = placed.has(label) ? "sorted" : "unvisited";
            if (label === active) {
                state = "comparing";
            }
            const arc = geometry.get(label);
            return {
                ...node,
                state,
                ...(arc ? { x: arc.x, y: arc.y } : {}),
                metadata: {
                    ...node.metadata,
                    leafCount: leafCount.get(label) ?? 0,
                    depth: arc?.depth ?? 0,
                    innerRadius: arc?.inner ?? 0,
                    outerRadius: arc?.outer ?? 0,
                    startAngle: sector.get(label)?.[0] ?? 0,
                    endAngle: sector.get(label)?.[1] ?? 0,
                },
            };
        });

    const buildEdges = (active: string | null): VisualFrame["edges"] =>
        edges.map((edge) => {
            const source = edge.sourceId.replace("node-", "");
            const target = edge.targetId.replace("node-", "");
            const touches = active !== null && (source === active || target === active);
            return {
                ...edge,
                state: touches ? "active" : placed.has(source) && placed.has(target) ? "path" : "idle",
            };
        });

    const snap = (
        description: string,
        line: number,
        active: string | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: stepNumber++,
        entities: buildNodes(active),
        edges: buildEdges(active),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { vertices: ids.length, placed: placed.size, ...extra },
    });

    if (!root) {
        yield snap("Empty tree: there is nothing to lay out.", 0, null);
        return;
    }

    yield snap(`Read the hierarchy: ${ids.length} nodes rooted at ${root}.`, 0, root, { root });

    const post: string[] = [];
    const seenNodes = new Set<string>();
    const visit = (u: string): void => {
        if (seenNodes.has(u)) {
            return;
        }
        seenNodes.add(u);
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
        const count = kids.length === 0 ? 1 : kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);
        leafCount.set(u, count);
        yield snap(`Subtree of ${u} contains ${count} leaf/leaves.`, 1, u, { vertex: u, leafCount: count });
    }

    sector.set(root, [0, TAU]);
    yield snap(`Give the root ${root} the full circle [0, 2π) at depth 0.`, 2, root, {
        vertex: root,
        spanStart: 0,
        spanEnd: TAU,
    });

    const queue: string[] = [root];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] as string;
        const [start, end] = sector.get(u) ?? [0, TAU];
        const depth = geometry.get(u)?.depth ?? 0;
        const kids = children.get(u) ?? [];
        const total = kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);

        let cursor = start;
        yield snap(
            kids.length === 0
                ? `${u} is a leaf; its wedge [${start.toFixed(3)}, ${end.toFixed(3)}) is final.`
                : `Split the wedge of ${u} among ${kids.length} child/children by leaf count.`,
            3,
            u,
            { vertex: u, spanStart: start, spanEnd: end, children: kids.length },
        );
        for (const child of kids) {
            const share = total > 0 ? ((end - start) * (leafCount.get(child) ?? 1)) / total : 0;
            sector.set(child, [cursor, cursor + share]);
            geometry.set(child, { depth: depth + 1, inner: 0, outer: 0, angle: 0, x: 0, y: 0 });
            queue.push(child);
            cursor += share;
        }

        const inner = depth * RING;
        const outer = (depth + 1) * RING;
        const angle = (start + end) / 2;
        const midRadius = (inner + outer) / 2;
        const x = midRadius * Math.cos(angle);
        const y = midRadius * Math.sin(angle);
        geometry.set(u, { depth, inner, outer, angle, x, y });
        placed.add(u);
        yield snap(`Depth ${depth}: inner radius ${inner}, outer radius ${outer}.`, 4, u, {
            vertex: u,
            depth,
            inner,
            outer,
        });
        yield snap(
            `Place ${u} at the wedge midpoint, angle ${angle.toFixed(3)} and radius ${midRadius.toFixed(2)}: x ${x.toFixed(2)}, y ${y.toFixed(2)}.`,
            5,
            u,
            { vertex: u, angle, x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) },
        );
    }

    yield snap("Every node has a sector and an annulus; the recursion is complete.", 6, null);
    yield snap(
        `Done: a sunburst of ${ids.length} node(s) on ${(Math.max(...[...geometry.values()].map((arc) => arc.depth)) || 0) + 1} ring(s).`,
        7,
        null,
    );
}

const module: AlgorithmModule = {
    id: "sunburst-tree-layout",
    name: "Sunburst Tree Layout",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the tree and its parent pointers",
        "compute the leaf count of every subtree",
        "give the root the full circle [0, 2π) at depth 0",
        "split each sector among the children by leaf count",
        "set inner radius = depth × R and outer radius = (depth + 1) × R",
        "place the node at the sector midpoint on the middle radius",
        "recurse until every node has an arc",
        "done: a sunburst of the hierarchy",
    ],
    education: {
        intuition:
            "A sunburst is a pie chart that keeps splitting. The root is the whole pie, its children carve it up, their children carve up those slices, and so on. Radius encodes depth, so the hierarchy reads outward from the center, and angle encodes how much of the tree each branch contains. Leaves end up as thin outer wedges, which makes the drawing a compact map of the entire hierarchy.",
        invariants: [
            "Child sectors are disjoint and exactly cover the parent sector.",
            "A node's angular width is proportional to its subtree leaf count.",
            "A node at depth d lies between radii d*R and (d+1)*R.",
        ],
        correctness:
            "Induction on depth. The root gets the full circle. Given a node with sector S and children with leaf counts c_i, the children receive sub-intervals of lengths |S| * c_i / sum(c), which partition S. Each child is then processed with its own sub-interval, so by induction every descendant stays inside it. Consequently wedges of different subtrees never overlap, every node has a well-defined sector and annulus, and the angular width of a node equals its share of leaves times the root circle.",
        complexityRationale:
            "The post-order pass touches each node once to accumulate leaf counts. The breadth-first pass touches each node once to split its sector, assign radii, and record its position, and each parent-child edge once. Maps and arrays hold O(n) entries, so time and space are linear.",
        uses: [
            "Displaying disk usage and file-system hierarchies",
            "Exploring taxonomies and organizational structure",
            "Showing phylogenetic or cluster hierarchies by size",
            "Compact dashboards where depth matters more than exact position",
        ],
        references: [
            "J. Stasko and E. Zhang, Focus+context display and navigation techniques for enhancing radial, space-filling hierarchy visualizations, IEEE Symposium on Information Visualization, 2000",
            "M. Burch and S. Diehl, Trees in a radial layout, in Graph Drawing, Springer, 2006",
            "G. Di Battista, P. Eades, R. Tamassia, and I. G. Tollis, Graph Drawing: Algorithms for the Visualization of Graphs, Prentice Hall, 1999",
        ],
        workedExample:
            "Root A has children B and C, where B has two leaves (D, E) and C has two leaves (F, G). The leaf counts are B = 2 and C = 2, so A's circle [0, 2π) is split evenly: B gets [0, π) and C gets [π, 2π). At depth 1 both sit in the annulus from 55 to 110, B at angle π/2 and C at 3π/2. B then splits its half into [0, π/2) for D and [π/2, π) for E, and those leaves occupy the outer annulus from 110 to 165.",
    },
};

export default module;
