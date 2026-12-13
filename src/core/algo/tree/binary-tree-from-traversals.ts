/**
 * binary-tree-from-traversals.ts - Rebuild a binary tree from preorder and inorder.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary tree with distinct labels is determined by its preorder walk
 * (root, left, right) together with its inorder walk (left, root, right). The
 * first preorder value is the root of the whole tree. That root splits the
 * inorder list into a left part and a right part, and the sizes of those parts
 * tell us how to slice the preorder list for the two recursive calls.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - finding the root in the inorder segment is a linear scan
 *   Space: O(n) for the tree, the maps, and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The root of the current segment is YELLOW (comparing).
 *   - Nodes already attached are GREEN (sorted).
 *   - Nodes not yet placed stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Both lists must contain the same distinct labels, or the input is rejected.
 *   - The left segment has exactly as many nodes as the left inorder part.
 *   - The produced postorder is a useful independent check of the result.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Task {
    preorder?: string[];
    inorder?: string[];
}

const DEFAULT_PREORDER = ["A", "B", "D", "E", "C", "F"];
const DEFAULT_INORDER = ["D", "B", "E", "A", "C", "F"];

function cleanList(value: unknown): string[] | null {
    if (!Array.isArray(value)) {
        return null;
    }
    const out: string[] = [];
    for (const item of value) {
        if (typeof item !== "string" || item.length === 0) {
            return null;
        }
        out.push(item);
    }
    return out;
}

function isConsistent(preorder: string[], inorder: string[]): boolean {
    if (preorder.length !== inorder.length || preorder.length === 0) {
        return false;
    }
    if (new Set(preorder).size !== preorder.length) {
        return false;
    }
    return [...preorder].sort().join("\u0000") === [...inorder].sort().join("\u0000");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawPre = cleanList(task.preorder);
    const rawIn = cleanList(task.inorder);
    const valid = rawPre !== null && rawIn !== null && isConsistent(rawPre, rawIn);
    const preorder = valid && rawPre ? rawPre : DEFAULT_PREORDER;
    const inorder = valid && rawIn ? rawIn : DEFAULT_INORDER;

    const ids = [...inorder];
    const parentMap = new Map<string, string | null>(ids.map((id) => [id, null]));
    const placed = new Set<string>();
    const stateOf = new Map<string, EntityState>(ids.map((id) => [id, "unvisited"]));
    const postorder: string[] = [];
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, ids).map((node) => ({
            ...node,
            state: stateOf.get(node.label) ?? "unvisited",
            metadata: { ...node.metadata },
        })),
        edges: makeTreeEdges(parentMap, ids).map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "tree",
        meta,
    });

    function* build(
        preLo: number,
        preHi: number,
        inLo: number,
        inHi: number,
        parent: string | null,
    ): Generator<VisualFrame, string | null, unknown> {
        if (preLo >= preHi) {
            yield snapshot("Empty segment: there is no subtree to build.", 1, {
                segment: [],
            });
            step += 1;
            return null;
        }
        const root = preorder[preLo];
        if (root === undefined) {
            return null;
        }
        yield snapshot(
            `Inorder segment [${inorder.slice(inLo, inHi).join(", ")}]: the first preorder value ${root} is its root.`,
            2,
            { root, segment: inorder.slice(inLo, inHi) },
        );
        step += 1;

        const index = inorder.indexOf(root, inLo);
        if (index < 0 || index >= inHi) {
            return null;
        }
        yield snapshot(
            `${root} sits at inorder index ${index}; the left subtree has ${index - inLo} nodes.`,
            3,
            { root, index, leftSize: index - inLo },
        );
        step += 1;

        parentMap.set(root, parent);
        placed.add(root);
        for (const id of ids) {
            stateOf.set(id, placed.has(id) ? "sorted" : "unvisited");
        }
        stateOf.set(root, "comparing");
        yield snapshot(
            `Attach ${root} under ${parent ?? "the root"} and recurse into its left subtree.`,
            4,
            { root, parent: parent ?? "root" },
        );
        step += 1;

        yield* build(preLo + 1, preLo + 1 + (index - inLo), inLo, index, root);
        yield* build(preLo + 1 + (index - inLo), preHi, index + 1, inHi, root);

        postorder.push(root);
        for (const id of ids) {
            stateOf.set(id, placed.has(id) ? "sorted" : "unvisited");
        }
        yield snapshot(
            `Both subtrees of ${root} are complete; postorder so far [${postorder.join(", ")}].`,
            5,
            { root, postorder: [...postorder] },
        );
        step += 1;
        return root;
    }

    yield snapshot(
        `Read preorder [${preorder.join(", ")}] and inorder [${inorder.join(", ")}].`,
        0,
        { nodes: ids.length },
    );
    step += 1;

    yield* build(0, preorder.length, 0, inorder.length, null);

    for (const id of ids) {
        stateOf.set(id, "sorted");
    }
    yield snapshot(
        `Tree assembled. Postorder is [${postorder.join(", ")}].`,
        6,
        { root: preorder[0] ?? "", postorder: [...postorder] },
    );
}

const module: AlgorithmModule = {
    id: "binary-tree-from-traversals",
    name: "Rebuild Tree from Traversals",
    category: "tree",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { preorder: DEFAULT_PREORDER, inorder: DEFAULT_INORDER },
    visualType: "tree",
    run,
    pseudocode: [
        "read the preorder and inorder lists",
        "if the segment is empty, return no subtree",
        "take the first preorder value as the segment root",
        "find the root position in the inorder segment",
        "build the left subtree, then the right subtree",
        "attach both subtrees and record the postorder",
        "return the assembled tree",
    ],
    education: {
        intuition:
            "Preorder tells you which node is the root first; inorder tells you where that root sits, so everything to its left belongs to the left subtree and everything to its right belongs to the right subtree. Recursing on the matching slices rebuilds the whole tree.",
        invariants: [
            "Every recursive call receives equal-length preorder and inorder segments.",
            "The first element of the preorder segment is the root of that segment.",
            "The left segment size equals the root index minus the segment start.",
        ],
        correctness:
            "For a tree with distinct labels, the first preorder value is its root. In the inorder walk every left-subtree node appears before the root and every right-subtree node after it, so the root index determines both segment sizes exactly. The preorder segment is sliced with the same sizes, and each recursive call therefore receives the correct walks for its subtree. Induction on the segment length gives the original tree, and the postorder push after both calls records each root only once both children are done.",
        complexityRationale:
            "Each call scans its inorder segment to find the root, and the segments shrink by one node per level, which sums to O(n^2) in the worst case for a skewed tree. The maps, the parent pointers, and the frame snapshots each hold O(n) entries. Using a label-to-index map would reduce the time to O(n).",
        uses: [
            "Reconstructing syntax trees from compiler walks",
            "Deserializing trees stored as traversal pairs",
            "Teaching how recursive divide-and-conquer slices input",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 12 (binary search trees and walks)",
            "Knuth, The Art of Computer Programming, Volume 1, Section 2.3 (tree traversal)",
        ],
        workedExample:
            "With preorder A, B, D, E, C, F and inorder D, B, E, A, C, F, the root is A. The inorder index of A is 3, so the left subtree has D, B, E and the right subtree has C, F. The left preorder slice is B, D, E and its root B splits D from E. The right slice C, F has root C with left child F. The postorder of the result is D, E, B, F, C, A.",
    },
};

export default module;
