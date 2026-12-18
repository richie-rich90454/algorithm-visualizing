/**
 * tree-edge-separator.ts - Most Balanced Edge of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Removing one edge of a tree splits it into two components. The most balanced
 * edge is the one whose two sides are as equal as possible, which is the edge
 * version of a centroid. Root the tree, compute every subtree size in one
 * bottom-up pass, and score each edge by |n - 2s| for a side of size s.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V) - one postorder pass and one edge scan
 *   Space: O(V) for the sizes and the tree entities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes being folded into their parent are YELLOW (comparing).
 *   - The edge currently scored is BLUE (active).
 *   - The most balanced edge is CYAN (path) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly one edge is reported (ties keep the first in id order).
 *   - The imbalance is zero exactly when both sides have equal size.
 *   - This is the edge analogue of the vertex centroid.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { parentMap?: Record<string, string | null>; ids?: string[] } | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];
    const idSet = new Set(ids);
    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    if (ids.length === 0) {
        yield snap("Empty tree - there is no edge to separate.", 0);
        return;
    }

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    const roots: string[] = [];
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent && idSet.has(parent)) {
            children.get(parent)?.push(id);
        } else {
            roots.push(id);
        }
    }

    yield snap(`Root the tree at ${roots.join(", ")} and prepare a postorder pass.`, 0, {
        nodes: ids.length,
        roots: roots.length,
    });
    step += 1;

    const post: string[] = [];
    const stack: Array<{ id: string; done: boolean }> = [...roots]
        .reverse()
        .map((id) => ({ id, done: false }));
    const scheduled = new Set<string>(stack.map((entry) => entry.id));
    while (stack.length > 0) {
        const top = stack.pop() as { id: string; done: boolean };
        if (top.done) {
            post.push(top.id);
            continue;
        }
        stack.push({ id: top.id, done: true });
        const kids = children.get(top.id) ?? [];
        for (let i = kids.length - 1; i >= 0; i -= 1) {
            const kid = kids[i] as string;
            if (scheduled.has(kid)) continue;
            scheduled.add(kid);
            stack.push({ id: kid, done: false });
        }
    }

    const size = new Map<string, number>(ids.map((id) => [id, 1]));
    yield snap("Every subtree size starts at one.", 1, { nodes: ids.length });
    step += 1;

    for (const id of post) {
        const parent = parentMap.get(id) ?? null;
        if (parent && idSet.has(parent)) {
            size.set(parent, (size.get(parent) ?? 0) + (size.get(id) ?? 0));
        }
        for (const node of nodes) node.state = "unvisited";
        const current = byId.get(`node-${id}`);
        if (current) current.state = "comparing";
        const parentNode = parent ? byId.get(`node-${parent}`) : undefined;
        if (parentNode) parentNode.state = "active";
        yield snap(
            parent && idSet.has(parent)
                ? `Fold ${id} (size ${size.get(id)}) into ${parent}.`
                : `${id} is a root with subtree size ${size.get(id)}.`,
            2,
            { node: id, subtreeSize: size.get(id) ?? 0, parent: parent ?? "root" },
        );
        step += 1;
    }

    yield snap(
        `All subtree sizes computed: ${ids.map((id) => `${id}=${size.get(id)}`).join(", ")}.`,
        3,
        { nodes: ids.length },
    );
    step += 1;

    let bestEdge = "";
    let bestA = 0;
    let bestB = 0;
    let bestImbalance = Number.POSITIVE_INFINITY;
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (!parent || !idSet.has(parent)) continue;
        const side = size.get(id) ?? 0;
        const other = ids.length - side;
        const imbalance = Math.abs(ids.length - 2 * side);
        for (const edge of edges) edge.state = "idle";
        const visual = edges.find((e) => e.id === `edge-${parent}-${id}`);
        if (visual) visual.state = "active";
        for (const node of nodes) node.state = "unvisited";
        const pa = byId.get(`node-${parent}`);
        const pb = byId.get(`node-${id}`);
        if (pa) pa.state = "comparing";
        if (pb) pb.state = "comparing";
        yield snap(
            `Edge ${parent}-${id} splits the tree into ${side} and ${other}; imbalance ${imbalance}.`,
            4,
            { edge: `${parent}-${id}`, sideA: side, sideB: other, imbalance },
        );
        step += 1;
        if (imbalance < bestImbalance) {
            bestImbalance = imbalance;
            bestEdge = `${parent}-${id}`;
            bestA = side;
            bestB = other;
            yield snap(`New most balanced edge: ${bestEdge} with imbalance ${imbalance}.`, 5, {
                edge: bestEdge,
                imbalance,
            });
            step += 1;
        }
    }

    for (const edge of edges) edge.state = "idle";
    for (const node of nodes) node.state = "unvisited";
    const splitEdge = edges.find((e) => e.id === `edge-${bestEdge}`);
    if (splitEdge) splitEdge.state = "path";
    for (const part of bestEdge.split("-")) {
        const node: VisualEntity | undefined = byId.get(`node-${part}`);
        if (node) node.state = "sorted";
    }
    yield snap(`Most balanced edge is ${bestEdge}: sides of ${bestA} and ${bestB}.`, 6, {
        bestEdge,
        partA: bestA,
        partB: bestB,
        imbalance: bestImbalance,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Cutting an edge of a tree always yields exactly two pieces. The best cut makes them as equal as possible, so root the tree, count each subtree once from the bottom up, and compare s with n - s for every edge.",
        invariants: [
            "A subtree size is the number of nodes below that edge plus the child itself.",
            "The two sides of every edge sum to n.",
            "The recorded imbalance is the smallest seen so far.",
        ],
        correctness:
            "Postorder guarantees that every child is sized before its parent, so each size is final when it is folded upward. For an edge to child c, removing it leaves the subtree of c of size s on one side and all remaining n - s nodes on the other, so |n - 2s| is exactly the imbalance. Scanning every edge and keeping the minimum therefore finds the most balanced edge.",
        complexityRationale:
            "The postorder visits each node once and each edge is scored once, so the time is linear. The size map and the node and edge entities use O(V) space.",
        uses: [
            "Balanced divide-and-conquer on trees",
            "Finding a cheap communication link to cut",
            "A subroutine in tree partition and separator algorithms",
        ],
        references: [
            "Jordan, Sur les assemblages de lignes, 1869 (tree centers)",
            "Harary, Graph Theory, Chapter 4",
        ],
        workedExample:
            "For the path A-B-C-D-E, the middle edge B-C splits it into two and three nodes with imbalance one, while A-B gives imbalance three. The most balanced edge is B-C.",
    },
    id: "tree-edge-separator",
    name: "Tree Edge Separator",
    category: "tree",
    complexity: { time: "O(V)", space: "O(V)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and list nodes in postorder",
        "initialize every subtree size to one",
        "for each node in postorder, add its subtree size to its parent",
        "every edge now splits the tree into s and n minus s nodes",
        "compute the imbalance as the absolute difference of the two parts",
        "keep the edge with the smallest imbalance",
        "report the best edge and the two component sizes",
    ],
};

export default module;
