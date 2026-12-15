/**
 * binary-tree-cameras-dp.ts - Binary Tree Cameras (Tree DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Place the fewest cameras on the nodes of a binary tree so that every node is
 * either a camera or adjacent to one. A camera watches its own node, its
 * parent, and its children.
 *
 * The post-order DP returns one of three states for each node:
 *
 *   NEED    - not covered by itself or its children, so the parent must help
 *   COVERED - covered, but without a camera on this node
 *   CAMERA  - a camera sits on this node
 *
 * If any child NEEDs coverage the node must take a camera. Otherwise a camera
 * in a child covers the node. If neither happens the parent has to cover it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) for the tree and the recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are drawn by the tree layout.
 *   - The node being decided is YELLOW (comparing).
 *   - Camera nodes are PINK (highlight) and covered nodes are BLUE (visited).
 *   - Nodes still waiting for their parent are ORANGE (active).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "../tree/tree-util";

type Input = { tree?: unknown[] };

const NEED = 0;
const COVERED = 1;
const CAMERA = 2;

interface ParsedTree {
    ids: string[];
    parentMap: Map<string, string | null>;
    leftOf: Map<string, string | null>;
    rightOf: Map<string, string | null>;
    valueOf: Map<string, number>;
}

/** Parse a level-order array, keeping only nodes whose parent is present. */
function parseTree(raw: unknown[]): ParsedTree {
    const exists = new Set<number>();
    for (let index = 0; index < raw.length; index += 1) {
        const value = raw[index];
        if (value === null || value === undefined) continue;
        if (!Number.isFinite(Number(value))) continue;
        exists.add(index);
    }

    const valid = new Set<number>();
    for (let index = 0; index < raw.length; index += 1) {
        if (!exists.has(index)) continue;
        if (index === 0 || valid.has(Math.floor((index - 1) / 2))) {
            valid.add(index);
        }
    }

    const sorted = [...valid].sort((a, b) => a - b);
    const ids = sorted.map((index) => `n${index}`);
    const parentMap = new Map<string, string | null>();
    const leftOf = new Map<string, string | null>();
    const rightOf = new Map<string, string | null>();
    const valueOf = new Map<string, number>();

    for (const index of sorted) {
        const id = `n${index}`;
        parentMap.set(id, index === 0 ? null : `n${Math.floor((index - 1) / 2)}`);
        leftOf.set(id, valid.has(2 * index + 1) ? `n${2 * index + 1}` : null);
        rightOf.set(id, valid.has(2 * index + 2) ? `n${2 * index + 2}` : null);
        valueOf.set(id, Number(raw[index]));
    }

    return { ids, parentMap, leftOf, rightOf, valueOf };
}

function stateName(value: number | undefined): string {
    if (value === NEED) return "NEED";
    if (value === COVERED) return "COVERED";
    if (value === CAMERA) return "CAMERA";
    return "-";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const raw = Array.isArray(task.tree) ? task.tree : [1, 2, 3, 4, null, 5, null, 6, null, null, null, 7];
    const { ids, parentMap, leftOf, rightOf, valueOf } = parseTree(raw);

    const baseNodes: VisualEntity[] = makeTreeNodes(parentMap, ids).map((node) => {
        const id = node.id.replace(/^node-/, "");
        const value = valueOf.get(id) ?? 0;
        return { ...node, label: String(value), value };
    });
    const edges = makeTreeEdges(parentMap, ids);
    const root = ids.find((id) => parentMap.get(id) === null) ?? ids[0] ?? "";

    const state = new Map<string, number>();
    const cameras = new Set<string>();
    let count = 0;
    let current: string | null = null;
    let finished = false;
    let step = 0;

    const makeFrame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: baseNodes.map((node) => {
            const id = node.id.replace(/^node-/, "");
            let visual: EntityState = "unvisited";
            if (finished && cameras.has(id)) {
                visual = "sorted";
            } else if (cameras.has(id)) {
                visual = id === current ? "pivot" : "highlight";
            } else if (id === current) {
                visual = "comparing";
            } else if (state.get(id) === COVERED) {
                visual = "visited";
            } else if (state.get(id) === NEED) {
                visual = "active";
            }
            return {
                ...node,
                state: visual,
                metadata: {
                    ...node.metadata,
                    dpState: stateName(state.get(id)),
                    cameras: count,
                },
            };
        }),
        edges: edges.map((edge) => ({
            ...edge,
            state:
                current !== null &&
                (edge.sourceId === `node-${current}` || edge.targetId === `node-${current}`)
                    ? "active"
                    : "idle",
        })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: { node: current ?? "", cameras: count, ...extra },
    });

    if (ids.length === 0) {
        yield makeFrame(0, "The level-order array has no nodes, so there is nothing to cover.");
        yield makeFrame(7, "Answer: 0 cameras for an empty tree.", { answer: 0 });
        return;
    }

    yield makeFrame(0, "Place the fewest cameras so every node is watched.");

    function* solve(id: string): Generator<VisualFrame, void, unknown> {
        current = id;
        yield makeFrame(2, `Solve the children of ${id} before deciding ${id}.`);

        const results: number[] = [];
        for (const child of [leftOf.get(id) ?? null, rightOf.get(id) ?? null]) {
            if (child === null) {
                yield makeFrame(1, `An empty child of ${id} counts as covered.`);
                results.push(COVERED);
            } else {
                yield* solve(child);
                results.push(state.get(child) ?? COVERED);
            }
        }

        current = id;
        if (results.includes(NEED)) {
            count += 1;
            cameras.add(id);
            state.set(id, CAMERA);
            yield makeFrame(
                3,
                `${id} has an uncovered child, so place a camera here (total ${count}).`,
            );
        } else if (results.includes(CAMERA)) {
            state.set(id, COVERED);
            yield makeFrame(4, `${id} is covered by a camera in a child.`);
        } else {
            state.set(id, NEED);
            yield makeFrame(5, `${id} is not covered yet; its parent must cover it.`);
        }
    }

    yield* solve(root);

    if (state.get(root) === NEED) {
        count += 1;
        cameras.add(root);
        state.set(root, CAMERA);
        yield makeFrame(6, `The root is still uncovered, so place one final camera (total ${count}).`);
    }

    current = null;
    finished = true;
    yield makeFrame(7, `Answer: ${count} camera(s) cover every node.`, { answer: count });
}

const module: AlgorithmModule = {
    id: "binary-tree-cameras-dp",
    name: "Binary Tree Cameras (Tree DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { tree: [1, 2, 3, 4, null, 5, null, 6, null, null, null, 7] },
    visualType: "tree",
    run,
    pseudocode: [
        "post-order the tree and return NEED, COVERED, or CAMERA for each node",
        "an empty child returns COVERED (nothing to cover)",
        "solve the left and right children first",
        "if either child returns NEED: place a camera here, count it, return CAMERA",
        "else if either child returns CAMERA: return COVERED",
        "else return NEED, so the parent must cover this node",
        "after the root, place one more camera if the root returns NEED",
        "answer <- total number of cameras",
    ],
    education: {
        intuition:
            "A camera is expensive, so place one only when a child cannot be covered any other way. Leaves are the greediest case: a leaf cannot cover itself, so its parent must hold a camera, and that camera may as well cover the parent and every sibling too. Processing bottom-up lets each node tell its parent exactly what it still needs.",
        invariants: [
            "Every finished subtree is fully covered except possibly its root when the state is NEED.",
            "A node returns NEED only when it has no camera and no child camera.",
            "A node returns CAMERA only after a camera was counted at that node.",
        ],
        correctness:
            "For a node with children, if any child is NEED then no camera below that child exists and its parent is the only remaining watcher, so a camera at the node is forced in every feasible solution. If no child NEEDs coverage but some child has a camera, the node is already watched and adding another camera cannot reduce the total, so marking it COVERED is safe. Otherwise all children are covered without cameras and the node is uncovered, which only its parent can fix. These cases are exhaustive, and induction on the tree shows the returned count is minimal for the subtree given its root state. The final root check covers the one state no parent can handle.",
        complexityRationale:
            "Each node is visited once and combines two child states with constant work, so the time is O(n). The node map, state map, and recursion stack each hold at most n entries.",
        uses: [
            "Placing the fewest sensors in a tree-shaped network",
            "Minimum dominating set on trees",
            "Guarding galleries or facilities arranged hierarchically",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Addison-Wesley",
            "Kleinberg and Tardos, Algorithm Design, Pearson",
            "Haynes, Hedetniemi, and Slater, Fundamentals of Domination in Graphs, Marcel Dekker",
        ],
        workedExample:
            "For the small tree where two leaves hang below separate chains, each leaf forces a camera on its parent. Those cameras cover the chain roots, which then return COVERED to the root. The root is left uncovered and takes one last camera, for a total of three.",
    },
};

export default module;
