/**
 * radial-tree-layout.ts - Radial Tree Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A radial tree drawing puts the root at the center and every depth on its own
 * concentric circle. Each subtree owns an angular wedge proportional to the
 * number of leaves below it, so big subtrees get more room and no two sibling
 * wedges overlap. Once the wedge of a node is known, its position is just a
 * polar coordinate converted to x and y.
 *
 * The layout is a standard way to show large hierarchies: depth becomes
 * radius, breadth becomes angle, and the drawing uses the plane evenly instead
 * of growing only sideways like a tidy tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one post-order pass for leaf counts, one pre-order pass
 *   Space: O(n) for the child lists, spans, and coordinates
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
 *   - Children wedges partition the parent wedge exactly.
 *   - A node's radius equals its depth times the ring spacing.
 *   - Leaf counts are positive, so no wedge has zero width.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface LayoutInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const TAU = Math.PI * 2;
const RING = 60;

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
    const depth = new Map<string, number>();
    const span = new Map<string, [number, number]>();
    const position = new Map<string, { angle: number; radius: number; x: number; y: number }>();
    const placed = new Set<string>();

    const buildNodes = (active: string | null): VisualFrame["entities"] =>
        nodes.map((node) => {
            const label = String(node.metadata["label"]);
            let state: EntityState = placed.has(label) ? "sorted" : "unvisited";
            if (label === active) {
                state = "comparing";
            }
            return { ...node, state };
        });

    const buildEdges = (active: string | null): VisualFrame["edges"] =>
        edges.map((edge) => {
            const source = edge.sourceId.replace("node-", "");
            const target = edge.targetId.replace("node-", "");
            const touches = active !== null && (source === active || target === active);
            return {
                ...edge,
                state: touches
                    ? "active"
                    : placed.has(source) && placed.has(target)
                      ? "path"
                      : "idle",
            };
        });

    const snap = (
        description: string,
        line: number,
        active: string | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = buildNodes(active).map((node) => {
            const label = String(node.metadata["label"]);
            const pos = position.get(label);
            return pos ? { ...node, x: pos.x, y: pos.y } : node;
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: buildEdges(active),
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                vertices: ids.length,
                placed: placed.size,
                root: root ?? "",
                ...extra,
            },
        };
    };

    if (!root) {
        yield snap("Empty tree: there is nothing to lay out.", 0, null);
        return;
    }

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
        const count =
            kids.length === 0
                ? 1
                : kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);
        leafCount.set(u, count);
        yield snap(`Subtree of ${u} contains ${count} leaf/leaves.`, 0, u, {
            vertex: u,
            leafCount: count,
        });
    }

    span.set(root, [0, TAU]);
    depth.set(root, 0);
    yield snap(`Give the root ${root} the full angular span [0, 2π).`, 1, root, {
        vertex: root,
        spanStart: 0,
        spanEnd: TAU,
    });

    const queue: string[] = [root];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] as string;
        const [start, end] = span.get(u) ?? [0, TAU];
        const kids = children.get(u) ?? [];
        const total = kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);
        let cursor = start;
        const spans: Array<[string, number, number]> = [];
        for (const child of kids) {
            const share = total > 0 ? ((end - start) * (leafCount.get(child) ?? 1)) / total : 0;
            span.set(child, [cursor, cursor + share]);
            depth.set(child, (depth.get(u) ?? 0) + 1);
            spans.push([child, cursor, cursor + share]);
            cursor += share;
            queue.push(child);
        }
        yield snap(
            kids.length === 0
                ? `${u} is a leaf; its wedge is [${start.toFixed(3)}, ${end.toFixed(3)}).`
                : `Split the wedge of ${u} among ${kids.length} child/children by leaf count.`,
            2,
            u,
            {
                vertex: u,
                spanStart: start,
                spanEnd: end,
                childrenSpans: spans
                    .map(([child, lo, hi]) => `${child}:${lo.toFixed(3)}-${hi.toFixed(3)}`)
                    .join(";"),
            },
        );

        const radius = (depth.get(u) ?? 0) * RING;
        yield snap(`Place ${u} at radius ${radius} = depth ${depth.get(u) ?? 0} × ${RING}.`, 3, u, {
            vertex: u,
            depth: depth.get(u) ?? 0,
            radius,
        });

        const angle = (start + end) / 2;
        const x = radius * Math.cos(angle);
        const y = radius * Math.sin(angle);
        position.set(u, { angle, radius, x, y });
        placed.add(u);
        yield snap(
            `Convert polar to Cartesian for ${u}: angle ${angle.toFixed(3)}, x ${x.toFixed(2)}, y ${y.toFixed(2)}.`,
            4,
            u,
            {
                vertex: u,
                angle,
                radius,
                x: Number(x.toFixed(3)),
                y: Number(y.toFixed(3)),
            },
        );
    }

    yield snap("Every node has a wedge and a position; the radial pass is complete.", 5, null);
    yield snap(
        `Done: a radial drawing of ${ids.length} node(s) on ${(Math.max(...[...depth.values()]) || 0) + 1} ring(s).`,
        6,
        null,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the tree as a pie. The root owns the whole pie, and each child takes a slice proportional to how many leaves hang below it. Recursing splits every slice further. Depth decides how far from the center a node sits, so the result is a set of concentric rings with wedges that never overlap.",
        invariants: [
            "The children wedges partition the parent wedge exactly.",
            "A node's radius is its depth times the ring spacing.",
            "Every node lies strictly inside its own wedge.",
        ],
        correctness:
            "Induction on the height of the tree. The root gets the full circle. For a node with wedge W and children with leaf counts c_i, the algorithm gives child i the sub-wedge of W of length proportional to c_i / sum(c). These sub-wedges are disjoint and cover W. The induction hypothesis then places each child subtree inside its own sub-wedge, so no two subtrees overlap and every node has a well-defined angle and radius.",
        complexityRationale:
            "The post-order pass touches each node once to sum leaf counts. The pre-order pass touches each node once more and each parent-child edge once when splitting wedges. Maps and arrays hold O(n) entries, so both time and space are linear.",
        uses: [
            "Visualizing large hierarchies such as file systems and taxonomies",
            "Showing phylogenetic trees with depth as evolutionary time",
            "Drawing radial mind maps and network neighborhoods",
            "Laying out trees on circular displays",
        ],
        references: [
            "P. Eades, Drawing free trees, Bulletin of the Institute for Combinatorics and its Applications 5 (1992)",
            "G. Di Battista, P. Eades, R. Tamassia, and I. G. Tollis, Graph Drawing: Algorithms for the Visualization of Graphs, Prentice Hall, 1999",
            "E. M. Reingold and J. S. Tilford, Tidier drawings of trees, IEEE Transactions on Software Engineering 7 (1981)",
        ],
        workedExample:
            "Root A has children B with two leaves and C with one leaf. A owns [0, 2π). B gets [0, 4π/3) and C gets [4π/3, 2π) because 2/3 of the leaves are under B. At depth 1, both children sit on the radius-60 ring, B at angle 2π/3 and C at angle 5π/3, so their subtrees never overlap.",
    },
    id: "radial-tree-layout",
    name: "Radial Tree Layout",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
    },
    visualType: "point",
    run,
    pseudocode: [
        "root the tree and compute each subtree's leaf count",
        "give the root the full span from 0 to 2π",
        "split each node's span among its children by leaf count",
        "set the radius of a node to its depth times the ring spacing",
        "convert polar coordinates: x = r cos θ, y = r sin θ",
        "repeat until every node has a position",
        "done: a radial drawing of the tree",
    ],
};

export default module;
