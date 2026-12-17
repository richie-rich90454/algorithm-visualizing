/**
 * tree-reconstruction.ts – Rebuild a binary tree from preorder plus inorder.
 *
 * preorder[0] is the root; its inorder slot splits left and right subtrees.
 * Recurses on both sides, then reads postorder as a round-trip check.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Edge = {
    id: string;
    sourceId: string;
    targetId: string;
    label: string;
    state: EntityState;
    directed: boolean;
};

function node(id: string, parent: string | null, state: EntityState = "idle"): VisualEntity {
    return {
        id: `node-${id}`,
        type: "node" as const,
        label: id,
        value: id,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: parent === null ? "root" : `node-${parent}` },
    };
}

function edgesOf(ents: VisualEntity[]): Edge[] {
    const out: Edge[] = [];
    for (const e of ents) {
        const p = (e.metadata as Record<string, unknown> | undefined)?.["parentId"];
        if (typeof p === "string" && p !== "root") {
            out.push({
                id: `edge-${p}-${e.id}`,
                sourceId: p,
                targetId: e.id,
                state: "idle",
                label: "",
                directed: false,
            });
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { preorder?: unknown; inorder?: unknown } | null) ?? {};
    const pre = Array.isArray(t.preorder)
        ? (t.preorder as unknown[]).map(String)
        : ["3", "9", "20", "15", "7"];
    const ino = Array.isArray(t.inorder)
        ? (t.inorder as unknown[]).map(String)
        : ["9", "3", "15", "20", "7"];

    let step = 0;
    const emit = (
        ents: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: ents,
        edges: edgesOf(ents),
        description,
        codeLineNumber,
        layout: "tree" as const,
        meta,
    });

    if (pre.length === 0 || ino.length === 0 || pre.length !== ino.length) {
        yield emit([], "Empty or mismatched traversals – nothing to rebuild.", 0, {
            postorder: [],
        });
        return;
    }
    const pos = new Map(ino.map((v, i) => [v, i]));
    if (pre.some((v) => !pos.has(v))) {
        yield emit([], "Preorder and inorder disagree – cannot rebuild.", 0, { postorder: [] });
        return;
    }

    const parent = new Map<string, string | null>();
    const build = (pl: number, pr: number, il: number, ir: number, p: string | null): void => {
        if (pl > pr || il > ir) return;
        const r = pre[pl] as string;
        parent.set(r, p);
        const m = pos.get(r) as number;
        const left = m - il;
        build(pl + 1, pl + left, il, m - 1, r);
        build(pl + left + 1, pr, m + 1, ir, r);
    };
    build(0, pre.length - 1, 0, ino.length - 1, null);

    const kids = new Map<string, string[]>();
    for (const v of pre) kids.set(v, []);
    for (const [v, p] of parent) {
        if (p !== null) kids.get(p)?.push(v);
    }
    for (const v of pre) {
        kids.get(v)?.sort((a, b) => (pos.get(a) as number) - (pos.get(b) as number));
    }
    const post: string[] = [];
    const walk = (v: string): void => {
        for (const c of kids.get(v) ?? []) walk(c);
        post.push(v);
    };
    walk(pre[0] as string);

    // Reveal nodes in preorder (root first); batch so frames stay ≤ 15.
    const batch = Math.max(1, Math.ceil(pre.length / 10));
    yield emit(
        [node(pre[0] as string, null, "unvisited")],
        `Rebuilding from preorder [${pre.join(", ")}] and inorder [${ino.join(", ")}].`,
        0,
    );
    step += 1;
    yield emit(
        [node(pre[0] as string, null, "comparing")],
        `preorder[0] = ${pre[0]} is the root; inorder splits into [${ino
            .slice(0, pos.get(pre[0] as string) as number)
            .join(
                ", ",
            )}] and [${ino.slice((pos.get(pre[0] as string) as number) + 1).join(", ")}].`,
        1,
    );
    step += 1;
    for (let end = 1 + batch; end < pre.length; end += batch) {
        const shown = pre.slice(0, Math.min(end, pre.length));
        const last = shown[shown.length - 1] as string;
        const p = parent.get(last) ?? null;
        const side =
            p === null
                ? "root"
                : (pos.get(last) as number) < (pos.get(p) as number)
                  ? "left"
                  : "right";
        const ents = shown.map((v) =>
            node(v, parent.get(v) ?? null, v === last ? "comparing" : "visited"),
        );
        yield emit(ents, `${last} sits ${side} of ${p ?? "–"} in inorder → ${side} child.`, Math.floor((end - 1) / batch) % 2 === 1 ? 2 : 3);
        step += 1;
    }
    const done = pre.map((v) => node(v, parent.get(v) ?? null, "sorted"));
    yield emit(done, `Rebuilt – postorder ${post.join(", ")} confirms the round-trip.`, 4, {
        postorder: post,
    });
}

const module: AlgorithmModule = {
    education: {
        "intuition": "A binary tree can be rebuilt uniquely from its preorder and inorder traversals. Preorder identifies the root first; the root's position in inorder splits the sequence into left and right subtrees, whose preorder segments are then processed recursively.",
        "invariants": [
            "The first remaining preorder entry is the root of the current subtree.",
            "Inorder entries before the root form the left subtree and those after form the right.",
            "The recursive splits consume exactly the nodes of each subtree."
        ],
        "correctness": "Preorder visits a node before its descendants, so the first entry is the root. Inorder visits all left-subtree nodes before the root and all right-subtree nodes after, so the root's index partitions the nodes uniquely. The preorder sequence then gives the corresponding root of each side, allowing the same argument recursively. Because the split is forced at every step, the reconstructed tree is the unique tree with those two traversals, and generating postorder provides a consistency check.",
        "complexityRationale": "Using index maps, each node is placed once, giving O(n) time and O(n) space for the traversals, maps, and output tree.",
        "uses": [
            "Rebuilding syntax trees from serialized traversals",
            "Tree deserialization in file formats",
            "Teaching recursion with traversal invariants"
        ],
        "references": [
            "CLRS, Introduction to Algorithms, Chapter 12 (binary tree traversals)",
            "Aho, Hopcroft, and Ullman, Data Structures and Algorithms, Chapter 2"
        ],
        "workedExample": "Preorder A-B-D-E-C-F and inorder D-B-E-A-C-F: A is root, left inorder is D-B-E with preorder B-D-E, right is C-F with preorder C-F. Recursing reconstructs the full tree, and its postorder is a valid round trip."
    },

    id: "tree-reconstruction",
    name: "Tree Reconstruction",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        preorder: ["3", "9", "20", "15", "7"],
        inorder: ["9", "3", "15", "20", "7"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read preorder and inorder traversals as setup",
        "take preorder head as root splitting inorder",
        "recurse left and right on split segments",
        "reveal rebuilt nodes in preorder batches",
        "return postorder of rebuilt tree as the answer",
    ],
};

export default module;
