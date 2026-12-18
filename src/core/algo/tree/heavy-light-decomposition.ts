/**
 * heavy-light-decomposition.ts – Heavy-Light Decomposition (HLD)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Heavy-light decomposition splits a tree into O(log V) "heavy paths" so that
 * any root-to-leaf route crosses at most O(log V) paths. Each node's heaviest
 * child (the child with the largest subtree) continues its heavy path; the
 * other children start new paths. Path queries then decompose into O(log V)
 * segment-tree-ish range operations, which is why HLD is the standard tool
 * for "path update / path query" tree problems.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V) to decompose; each path query is O(log² V)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - Heavy-path edges are highlighted BLUE (active).
 *   - Nodes on a common heavy path share a color.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The light/heavy split guarantees the O(log V) path bound.
 *   - Often paired with a segment tree for actual queries.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

/**
 * The Heavy-Light Decomposition generator.
 *
 * @param input `{ parentMap, ids }`.
 */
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
    breakParentCycles(parentMap);
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    for (const [child, parent] of parentMap) {
        if (parent) {
            children.get(parent)?.push(child);
        }
    }
    const root = ids.find((id) => parentMap.get(id) === null) ?? ids[0] ?? "A";

    let step = 0;

    // Frame 0: the untouched tree.
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Heavy-light decomposition – routing heavy children into shared paths.",
        codeLineNumber: 0,
        layout: "tree",
        meta: {},
    };
    step += 1;

    const buildFrame = (message: string, line = 3): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "tree",
        meta: { step, paths: pathIndex, nodes: ids.length },
    });

    // ------------------------------------------------------------------
    // Pass 1: compute subtree sizes to identify each node's heavy child.
    // ------------------------------------------------------------------
    const subtreeSize = new Map<string, number>();

    const computeSizes = function* (node: string): Generator<VisualFrame, number, unknown> {
        let total = 1;
        for (const child of children.get(node) ?? []) {
            total += yield* computeSizes(child);
        }
        subtreeSize.set(node, total);
        return total;
    };
    yield* computeSizes(root);
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Subtree sizes computed in one post-order pass.",
        codeLineNumber: 1,
        layout: "tree",
        meta: { step, nodes: ids.length },
    };
    step += 1;

    // Heavy child of each node = the child with the largest subtree.
    const heavyChild = new Map<string, string | null>();
    for (const id of ids) {
        let heaviest: string | null = null;
        let heaviestSize = -1;
        for (const child of children.get(id) ?? []) {
            const childSize = subtreeSize.get(child) ?? 0;
            if (childSize > heaviestSize) {
                heaviestSize = childSize;
                heaviest = child;
            }
        }
        heavyChild.set(id, heaviest);
    }
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Heavy child chosen for each of ${ids.length} node(s).`,
        codeLineNumber: 2,
        layout: "tree",
        meta: { step, nodes: ids.length },
    };
    step += 1;

    // ------------------------------------------------------------------
    // Pass 2: decompose into heavy paths and color them.
    // ------------------------------------------------------------------
    const pathColors = ["active", "path", "highlight", "visited"] as const;
    let pathIndex = 0;
    const pathOf = new Map<string, number>();

    const decompose = function* (node: string): Generator<VisualFrame, void, unknown> {
        // Walk down the chain of heavy children, assigning them to one path.
        let current: string | null = node;
        const pathMembers: string[] = [];
        while (current !== null) {
            pathMembers.push(current);
            current = heavyChild.get(current) ?? null;
        }

        const color = pathColors[pathIndex % pathColors.length] ?? "active";
        pathIndex += 1;

        // Color this heavy path's edges and nodes.
        for (let i = 0; i < pathMembers.length - 1; i += 1) {
            const a = pathMembers[i] as string;
            const b = pathMembers[i + 1] as string;
            pathOf.set(a, pathIndex);
            const edge = edges.find(
                (e) => e.sourceId === `node-${a}` && e.targetId === `node-${b}`,
            );
            if (edge) {
                edge.state = color === "visited" ? "active" : color;
            }
            const nodeEntity = nodeById.get(`node-${a}`);
            if (nodeEntity) {
                nodeEntity.state = color;
            }
        }
        if (pathMembers.length > 0) {
            const last = pathMembers[pathMembers.length - 1] as string;
            const lastEntity = nodeById.get(`node-${last}`);
            if (lastEntity) {
                lastEntity.state = color;
            }
        }

        yield buildFrame(`Heavy path #${pathIndex}: ${pathMembers.join(" → ")}.`);
        step += 1;

        // Recurse on every light child (they start their own paths).
        for (const member of pathMembers) {
            for (const child of children.get(member) ?? []) {
                if (heavyChild.get(member) !== child) {
                    yield* decompose(child);
                }
            }
        }
    };

    yield* decompose(root);

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `HLD complete – the tree is split into ${pathIndex} heavy path(s).`,
        codeLineNumber: 4,
        layout: "tree",
        meta: { paths: pathIndex },
    };
}

/** The Heavy-Light Decomposition module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Heavy-light decomposition breaks a tree into heavy paths by following the child with the largest subtree at each node. Because any step to a light child at least halves the subtree size, a root-to-node path crosses only O(log n) heavy paths, turning path queries into a few range queries on an array.",
        invariants: [
            "A heavy edge leads to the child with the largest subtree.",
            "All other edges are light and lead to a subtree at most half the parent's size.",
            "Nodes on the same heavy path are contiguous in the decomposition order.",
        ],
        correctness:
            "Following heavy edges keeps a path contiguous, so operations along one heavy path can be handled by a segment tree over the flattened array. Each light edge halves the subtree size, so at most O(log n) light edges occur on any root-to-leaf route, meaning a tree path decomposes into O(log n) heavy-path segments. Answering a range query on each segment and combining them gives the correct path answer.",
        complexityRationale:
            "Computing subtree sizes and assigning head pointers takes O(n) time. Each path query touches O(log n) segments with O(log n) work per segment using a segment tree, giving O(log^2 n) per query and O(n) space.",
        uses: [
            "Path sum and path maximum queries on static trees",
            "Supporting updates along root-to-node paths",
            "Competitive programming tree query problems",
        ],
        references: [
            "Sleator and Tarjan, A Data Structure for Dynamic Trees, Journal of Computer and System Sciences 26 (1983)",
            "Competitive Programming 3, Hall and Li, tree chapter",
        ],
        workedExample:
            "In a tree where A has children B with a large subtree and C with a single node, the edge A-B is heavy and A-C is light. The path from a deep node in B's subtree to C crosses just the heavy path ending at A plus the light edge to C.",
    },

    id: "heavy-light-decomposition",
    name: "Heavy-Light Decomposition",
    category: "tree",
    complexity: { time: "O(V)", space: "O(V)" },
    // The standard tree – B, E, G, H form one long heavy path.
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with the rooted tree and empty path assignment",
        "compute subtree sizes with one post-order pass",
        "pick heavy child with largest subtree per node",
        "walk heavy chains down assigning one shared path",
        "return heavy path count as the decomposition",
    ],
};

export default module;
