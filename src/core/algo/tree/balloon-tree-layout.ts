/**
 * balloon-tree-layout.ts - Balloon Tree Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A balloon drawing places the root at the center and hangs every child on a
 * small circle around its own parent, so the tree grows as a set of nested
 * balloons instead of a single set of concentric rings. Each node owns an
 * angular sector, and that sector is split among its children in proportion to
 * the number of leaves below them. Disjoint sectors keep sibling subtrees from
 * overlapping, while the radius step keeps every level visually separate.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one post-order pass for leaf counts, one pre-order pass
 *   Space: O(n) for the child lists, sectors, and coordinates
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
 *   - Children sectors partition the parent sector exactly.
 *   - Every child sits at the fixed radius from its own parent.
 *   - A subtree stays inside the sector assigned to its root.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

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
                D: "A",
                E: "B",
                F: "B",
                G: "C",
                H: "C",
            },
        ),
    );
    const rawIds = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];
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
    const position = new Map<string, { x: number; y: number; angle: number; depth: number }>();
    const placed = new Set<string>();

    const buildNodes = (active: string | null): VisualFrame["entities"] =>
        nodes.map((node) => {
            const label = node.label;
            let state: EntityState = placed.has(label) ? "sorted" : "unvisited";
            if (label === active) {
                state = "comparing";
            }
            const pos = position.get(label);
            return {
                ...node,
                state,
                ...(pos ? { x: pos.x, y: pos.y } : {}),
                metadata: {
                    ...node.metadata,
                    leafCount: leafCount.get(label) ?? 0,
                    depth: pos?.depth ?? 0,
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

    yield snap(`Read the tree: ${ids.length} nodes rooted at ${root}.`, 0, root, { root });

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
        yield snap(`Subtree of ${u} contains ${count} leaf/leaves.`, 1, u, {
            vertex: u,
            leafCount: count,
        });
    }

    sector.set(root, [0, TAU]);
    position.set(root, { x: 0, y: 0, angle: 0, depth: 0 });
    placed.add(root);
    yield snap(
        `Place the root ${root} at the center and give it the full circle [0, 2π).`,
        2,
        root,
        {
            vertex: root,
            spanStart: 0,
            spanEnd: TAU,
        },
    );

    const queue: string[] = [root];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head] as string;
        const [start, end] = sector.get(u) ?? [0, TAU];
        const kids = children.get(u) ?? [];
        const total = kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 1), 0);
        let cursor = start;
        yield snap(
            kids.length === 0
                ? `${u} is a leaf; its sector [${start.toFixed(3)}, ${end.toFixed(3)}) stays whole.`
                : `Split the sector of ${u} among ${kids.length} child/children by leaf count.`,
            3,
            u,
            { vertex: u, spanStart: start, spanEnd: end, children: kids.length },
        );
        const parentPos = position.get(u) ?? { x: 0, y: 0, angle: 0, depth: 0 };
        for (const child of kids) {
            if (placed.has(child)) {
                // Cyclic or shared parent links would otherwise loop forever.
                continue;
            }
            const share = total > 0 ? ((end - start) * (leafCount.get(child) ?? 1)) / total : 0;
            sector.set(child, [cursor, cursor + share]);
            const angle = cursor + share / 2;
            const x = parentPos.x + RING * Math.cos(angle);
            const y = parentPos.y + RING * Math.sin(angle);
            position.set(child, { x, y, angle, depth: parentPos.depth + 1 });
            placed.add(child);
            queue.push(child);
            cursor += share;
            yield snap(
                `Place ${child} at radius ${RING} from ${u}, angle ${angle.toFixed(3)}: x ${x.toFixed(2)}, y ${y.toFixed(2)}.`,
                4,
                child,
                {
                    vertex: child,
                    parent: u,
                    angle,
                    x: Number(x.toFixed(3)),
                    y: Number(y.toFixed(3)),
                },
            );
        }
    }

    yield snap("The queue is empty: every node has a balloon position.", 5, null);
    yield snap(`Done: a balloon drawing of ${ids.length} node(s).`, 6, null);
}

const module: AlgorithmModule = {
    id: "balloon-tree-layout",
    name: "Balloon Tree Layout",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "A", E: "B", F: "B", G: "C", H: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the tree and its parent pointers",
        "compute the leaf count of every subtree",
        "place the root at the center with the full circle [0, 2π)",
        "split a node's sector among its children by leaf count",
        "place each child at radius R from its parent at the sector midpoint",
        "recurse until every node has a position",
        "done: a balloon drawing of the tree",
    ],
    education: {
        intuition:
            "Picture the root holding a balloon, with one smaller balloon tied to it for every child. Each child gets a slice of its parent's slice, sized by how many leaves hang below it, and sits on a small circle around the parent rather than on a global ring. Because slices never overlap, subtrees never collide, and because each generation is one radius further from its own parent, the drawing reads as a set of nested circles.",
        invariants: [
            "The sectors of sibling subtrees are disjoint and together cover the parent sector.",
            "Every child is exactly one radius step from its parent.",
            "A node's angle is the midpoint of the sector assigned to it.",
        ],
        correctness:
            "By induction on the height of the tree, the root is placed at the center with the full circle. For a node with sector S and children whose leaf counts are c_i, the child sectors are the sub-intervals of S proportional to c_i / sum(c), so they partition S and are disjoint. Each child is placed at the midpoint of its own sub-interval, and the induction hypothesis keeps its whole subtree inside that sub-interval. Therefore no two subtrees overlap and every node receives a well-defined position.",
        complexityRationale:
            "The post-order pass visits each node once to sum leaf counts, and the breadth-first pass visits each node once and each parent-child edge once. The maps for children, sectors, and positions each hold O(n) entries, so both time and space are linear.",
        uses: [
            "Drawing taxonomies and file hierarchies in a compact radial form",
            "Visualizing phylogenetic trees and organizational charts",
            "Laying out trees on circular or space-limited displays",
            "Teaching how angular allocation prevents subtree overlap",
        ],
        references: [
            "G. Di Battista, P. Eades, R. Tamassia, and I. G. Tollis, Graph Drawing: Algorithms for the Visualization of Graphs, Prentice Hall, 1999",
            "P. Eades, Drawing free trees, Bulletin of the Institute for Combinatorics and its Applications 5 (1992)",
            "G. Melancon and I. Herman, DAG drawing algorithms, in Drawing Graphs, Lecture Notes in Computer Science 2025, Springer, 2001",
        ],
        workedExample:
            "Root A has children B with two leaves (E and F) and C with two leaves (G and H), plus a leaf child D. The leaf counts are B = 2, C = 2, D = 1, for a total of 5. A's circle [0, 2π) is cut into B: [0, 0.8π), C: [0.8π, 1.6π), D: [1.6π, 2π). B is placed at angle 0.4π, C at 1.2π, and D at 1.8π, each at radius 60 from A, and then each child splits its own sector the same way.",
    },
};

export default module;
