/**
 * tree-dp-rerooting.ts – Tree DP with Rerooting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rerooting DP computes a tree DP for *every possible root* in O(V). After a
 * down pass (children → parent), an up pass propagates the "outside" answer
 * into each child. This example solves: for every vertex, the sum of distances
 * from it to all other vertices. The rerooting formula reuses the down-pass
 * values so each new root answer is computed in O(1).
 *
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The down pass is narrated first.
 *   - The up pass is highlighted.
 *   - Each node's final rerooted answer is shown.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The two-pass structure is the universal rerooting template.
 *   - Contrast with the dedicated "rerooting-dp" tree algorithm.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "../tree/tree-util";

/**
 * The Tree DP Rerooting generator.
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
    const ids = (
        Array.isArray(task.ids) ? task.ids : ["A", "B", "C", "D", "E", "F", "G", "H"]
    ).slice(0, 100);
    const totalNodes = ids.length;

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
        description: "Rerooting DP – sum of distances from every possible root.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { step },
    };
    step += 1;

    const buildFrame = (message: string, line = 1): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "tree",
        meta: { step },
    });

    // Down pass: subtree size and internal distance sums.
    const subSize = new Map<string, number>();
    const subDist = new Map<string, number>();

    const down = function* (node: string): Generator<VisualFrame, [number, number], unknown> {
        if (subSize.has(node)) return [0, 0];
        let size = 1;
        let dist = 0;
        for (const child of children.get(node) ?? []) {
            const [childSize, childDist] = yield* down(child);
            dist += childDist + childSize;
            size += childSize;
        }
        subSize.set(node, size);
        subDist.set(node, dist);
        return [size, dist];
    };
    yield buildFrame("First pass: gather subtree sizes and down sums.", 2);
    step += 1;
    yield* down(root);

    yield buildFrame("Down pass complete – subtree sizes and distances.");
    step += 1;

    // Up pass: outside values then final answers.
    const outside = new Map<string, number>();
    const answer = new Map<string, number>();
    outside.set(root, 0);
    answer.set(root, subDist.get(root) ?? 0);

    const upSeen = new Set<string>();
    const up = function* (node: string): Generator<VisualFrame, void, unknown> {
        if (upSeen.has(node)) return;
        upSeen.add(node);
        const nodeSize = subSize.get(node) ?? 0;
        const nodeOutside = outside.get(node) ?? 0;
        const nodeSubDist = subDist.get(node) ?? 0;

        const nodeEntity = nodeById.get(`node-${node}`);
        if (nodeEntity) {
            nodeEntity.state = "active";
            nodeEntity.label = String(answer.get(node) ?? 0);
        }
        yield buildFrame(`${node}: total distance ${answer.get(node)}.`);
        step += 1;

        for (const child of children.get(node) ?? []) {
            const childSize = subSize.get(child) ?? 0;
            const childSubDist = subDist.get(child) ?? 0;
            // outside[child] = (node's other-subtree distances) + node's outside + (#other nodes)·1
            const otherNodes = nodeSize - childSize;
            const childOutside =
                nodeSubDist -
                (childSubDist + childSize) +
                nodeOutside +
                otherNodes +
                (totalNodes - nodeSize);
            outside.set(child, childOutside);
            answer.set(child, childSubDist + childOutside);

            yield* up(child);
        }
    };
    yield buildFrame("Second pass: push parent contributions to each child.", 3);
    step += 1;
    yield* up(root);

    // Mark all answered nodes green.
    for (const node of nodes) {
        if (node.state === "active") {
            node.state = "sorted";
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: "Rerooting complete – each node shows the sum of distances to all others.",
        codeLineNumber: 4,
        layout: "tree",
        meta: { answers: [...answer.values()] },
    };
}

/** The Tree DP Rerooting module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Rerooting DP computes a tree DP answer for every possible root in linear time. The first pass gathers subtree information bottom-up, such as sizes and distance sums. The second pass pushes a parent's full answer into each child, adjusting for the part of the tree that lies outside that child's subtree, so each new root is evaluated in constant time.",
        invariants: [
            "down[v] is the contribution from vertices inside v's subtree.",
            "up[child] is the contribution from all vertices outside the child's subtree.",
            "At the root the full answer equals down[root].",
        ],
        correctness:
            "When the root moves across an edge from parent to child, every node in the child's subtree becomes one hop closer and every other node one hop farther, so the distance sum can be updated from subtree sizes alone. The down pass supplies those sizes and sums, and the up pass applies the shift exactly. By induction every vertex receives the correct total.",
        complexityRationale:
            "Each pass visits every vertex and edge once, giving O(V) time. Storing down values, sizes, and per-node answers uses O(V) space.",
        uses: [
            "Computing eccentricity and distance sums from every node",
            "Facility location on trees",
            "A two-pass template for many tree DP problems",
        ],
        references: [
            "Competitive Programming handbook, rerooting chapter",
            "Cormen et al., Introduction to Algorithms, Section 22.3",
        ],
        workedExample:
            "For the sample tree, the down pass computes subtree distance sums from root A. The up pass shifts those sums across each edge using subtree sizes, so the final table reports the sum of distances from every vertex to all others.",
    },
    id: "tree-dp-rerooting",
    name: "Tree DP (Rerooting)",
    category: "dynamic-programming",
    complexity: { time: "O(V)", space: "O(V)" },
    // The standard tree for a clean two-pass demonstration.
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "set up down[v] <- subtree distance sums via post-order",
        "down[v] holds distances to nodes inside its subtree; up[child] <- full answer of parent adjusted across edge",
        "first pass gathers subtree sizes and down sums",
        "second pass pushes parent contributions to children",
        "each reroot shifts sums by subtree versus rest counts; answer <- per-node totals with every root value reported",
    ],
};

export default module;
