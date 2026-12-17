/**
 * morris-traversal.ts – Morris inorder traversal with O(1) extra space.
 *
 * Temporarily threads predecessor to current, then restores links.
 * Time O(n), Space O(1). Current node uses comparing, done uses sorted.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t =
        (input as {
            parentMap?: Record<string, string | null>;
            ids?: string[];
            left?: Record<string, string | null>;
            right?: Record<string, string | null>;
        } | null) ?? {};
    const ids = t.ids ?? ["A", "B", "C", "D", "E"];
    const left: Record<string, string | null> = t.left ?? {
        A: "B",
        B: "D",
        C: "E",
        D: null,
        E: null,
    };
    const right: Record<string, string | null> = t.right ?? {
        A: "C",
        B: null,
        C: null,
        D: null,
        E: null,
    };
    // Without an explicit parent map, derive it from the child maps so the
    // chosen root and the drawn edges match the tree that is traversed.
    const pm = new Map<string, string | null>(
        t.parentMap ? Object.entries(t.parentMap) : ids.map((id) => [id, null]),
    );
    if (!t.parentMap) {
        for (const id of ids) {
            for (const child of [left[id], right[id]]) {
                if (child && ids.includes(child)) pm.set(child, id);
            }
        }
    }
    let step = 0;
    const st = new Map<string, EntityState>();
    const snap = (): VisualEntity[] =>
        ids.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: id,
            value: 0,
            state: st.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: pm.get(id) ?? "root" },
        }));
    const bedges = () => {
        const e: VisualEdge[] = [];
        for (const [c, p] of pm)
            if (p)
                e.push({
                    id: `edge-${p}-${c}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${c}`,
                    state: "idle",
                    label: "",
                    directed: false,
                });
        return e;
    };
    const frame = (d: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: snap(),
        edges: bedges(),
        description: d,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });
    if (ids.length === 0) {
        yield frame("Empty tree – inorder is [].", 0, { inorder: [] });
        return;
    }
    const root = ids.find((id) => !pm.get(id)) ?? ids[0]!;
    const L = new Map<string, string | null>(Object.entries(left));
    const R = new Map<string, string | null>(Object.entries(right));
    yield frame(`Morris inorder from root ${root} with O(1) extra space.`, 0, {});
    step += 1;
    const order: string[] = [];
    let cur: string | null = root;
    const thread = new Map<string, string | null>();
    let guard = 0;
    // Morris enters each node at most twice, so 4n covers any well-formed tree.
    while (cur && guard++ < 4 * ids.length + 10) {
        const lc: string | null = L.get(cur) ?? null;
        if (!lc) {
            order.push(cur);
            st.set(cur, "comparing");
            yield frame(`Visit ${cur} (no left) – inorder [${order.join(",")}].`, 1, {
                inorder: [...order],
            });
            step += 1;
            st.set(cur, "sorted");
            cur = (thread.get(cur) ?? R.get(cur)) || null;
        } else {
            let p: string = lc;
            let hops = 0;
            while (
                (R.get(p) ?? thread.get(p)) &&
                (R.get(p) ?? thread.get(p)) !== cur &&
                hops++ < ids.length
            )
                p = (R.get(p) ?? thread.get(p))!;
            const link = R.get(p) ?? thread.get(p) ?? null;
            if (!link) {
                thread.set(p, cur);
                st.set(cur, "comparing");
                yield frame(`Thread ${p}→${cur}; go left to ${lc}.`, 2, { inorder: [...order] });
                step += 1;
                st.set(cur, "idle");
                cur = lc;
            } else {
                thread.delete(p);
                order.push(cur);
                st.set(cur, "comparing");
                yield frame(`Thread ${p}→${cur} removed; visit ${cur} – [${order.join(",")}].`, 3, {
                    inorder: [...order],
                });
                step += 1;
                st.set(cur, "sorted");
                cur = (thread.get(cur) ?? R.get(cur)) || null;
            }
        }
    }
    for (const id of ids) st.set(id, "sorted");
    yield frame(
        `Morris inorder complete [${order.join(",")}]; visited ${order.length} of ${ids.length} nodes.`,
        4,
        { inorder: order },
    );
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Morris traversal performs an inorder walk using no stack and no recursion. When a node has a left subtree it temporarily threads the rightmost node of that subtree, which is the predecessor, to point back to the current node; walking that thread later removes it and restores the original tree.",
        invariants: [
            "A thread exists only from a predecessor to its successor and only while needed.",
            "Every thread created is removed before the traversal ends.",
            "A node is visited exactly once, when its left subtree has been exhausted.",
        ],
        correctness:
            "The predecessor of a node with a left child is the rightmost node in that left subtree, so linking its empty right pointer to the current node gives a temporary path back after finishing the subtree. When the traversal reaches that predecessor again and sees the thread, it knows the left subtree is complete, removes the thread, and visits the current node. Restoring all pointers leaves the tree unchanged and yields the same order as a standard inorder traversal.",
        complexityRationale:
            "Each edge is traversed a constant number of times and each node is visited once, so time is O(n). Only a few pointers are used at a time, giving O(1) extra space.",
        uses: [
            "Inorder traversal under tight memory limits",
            "Iterators for binary search trees without a stack",
            "Teaching temporary tree threading techniques",
        ],
        references: [
            "Morris, Traversing Binary Trees Simply and Cheaply, Information Processing Letters 9 (1979)",
            "CLRS, Introduction to Algorithms, Chapter 12",
        ],
        workedExample:
            "For tree A with left child B, right child C, and B having left child D, threads are created from B to A and from D to B. The walk visits D, B, A, C and then removes both threads, restoring the original structure.",
    },

    id: "morris-traversal",
    name: "Morris Traversal",
    category: "tree",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "C" },
        ids: ["A", "B", "C", "D", "E"],
        left: { A: "B", B: "D", C: "E", D: null, E: null },
        right: { A: "C", B: null, C: null, D: null, E: null },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start at root with no stack or recursion",
        "visit node directly when it has no left child",
        "thread predecessor right link to current node",
        "remove thread and visit current on second pass",
        "return inorder node list as the traversal",
    ],
};
export default module;
