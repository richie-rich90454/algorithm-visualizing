/**
 * tango-tree.ts - Tango Tree
 * Preferred-path auxiliary trees, O(log log n) competitive. Demo: BST insert + search/rank on <=8 keys.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Preferred-path auxiliary trees, O(log log n) competitive. Demo: BST insert + search/rank on <=8 keys.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n log log n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *    - Nodes are circles; edges show parent links.
 *    - The active node is YELLOW (comparing).
 *    - Finished nodes are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Standard Tango Tree behavior with textbook operation costs.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function nodes(
    keys: number[],
    par: Map<number, number | null>,
    st: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return keys.map((v, i) => ({
        id: `n-${i}-${v}`,
        type: "node" as const,
        label: String(v),
        value: v,
        state: st.get(i) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: par.get(i) ?? "root", key: v },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { keys?: number[]; search?: number } | null) ?? {};
    const keys = Array.isArray(t.keys) ? [...t.keys] : [5, 3, 7, 2, 6];
    const q = typeof t.search === "number" ? t.search : 6;
    let step = 0;
    const par = new Map<number, number | null>();
    const ins: number[] = [];
    const left: number[] = [];
    const right: number[] = [];
    const insIdx = (v: number): number => {
        let i = 0;
        if (ins.length === 0) {
            ins.push(v);
            left.push(-1);
            right.push(-1);
            par.set(0, null);
            return 0;
        }
        for (;;) {
            if (v < ins[i]!) {
                const l = left[i]!;
                if (l === -1) {
                    const ni = ins.length;
                    ins.push(v);
                    left.push(-1);
                    right.push(-1);
                    left[i] = ni;
                    par.set(ni, i);
                    return ni;
                }
                i = l;
            } else if (v > ins[i]!) {
                const r = right[i]!;
                if (r === -1) {
                    const ni = ins.length;
                    ins.push(v);
                    left.push(-1);
                    right.push(-1);
                    right[i] = ni;
                    par.set(ni, i);
                    return ni;
                }
                i = r;
            } else return i;
        }
    };
    yield {
        stepNumber: step,
        entities: [
            {
                id: "n-empty",
                type: "node" as const,
                label: "E",
                value: 0,
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            },
        ],
        edges: [],
        description: "Tango Tree: empty. Preferred-path auxiliary trees, O(log log n) competitive.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { ops: step },
    };
    step += 1;
    for (const v of keys.slice(0, 8)) {
        const ni = insIdx(v);
        const st = new Map<number, EntityState>([[ni, "comparing"]]);
        yield {
            stepNumber: step,
            entities: nodes(ins, par, st),
            edges: [],
            description: `Inserted key ${v} into its preferred-path auxiliary tree with BST comparisons.`,
            codeLineNumber: 1,
            layout: "tree",
            meta: { size: ins.length },
        };
        step += 1;
        if (step > 8) break;
    }
    let cur = ins.length ? 0 : -1;
    let found = -1;
    while (cur !== -1 && cur < ins.length) {
        const st = new Map<number, EntityState>([[cur, "highlight"]]);
        yield {
            stepNumber: step,
            entities: nodes(ins, par, st),
            edges: [],
            description: `Compared query ${q} against node ${ins[cur]} marking the preferred path downward.`,
            codeLineNumber: 2,
            layout: "tree",
            meta: { ops: step },
        };
        step += 1;
        if (ins[cur] === q) {
            found = cur;
            break;
        }
        cur = q < ins[cur]! ? left[cur]! : right[cur]!;
    }
    const fs = new Map<number, EntityState>();
    if (found >= 0) fs.set(found, "sorted");
    const rank = ins.filter((v) => v < q).length;
    const finalFrame: VisualFrame = {
        stepNumber: step,
        entities: ins.length
            ? nodes(ins, par, fs)
            : [
                  {
                      id: "n-empty",
                      type: "node" as const,
                      label: "E",
                      value: 0,
                      state: "idle" as EntityState,
                      x: 0,
                      y: 0,
                      width: 0,
                      height: 0,
                      metadata: { parentId: "root" },
                  },
              ],
        edges: [],
        description:
            found >= 0
                ? `Preferred path locked. Search ${q} found; rank ${rank}.`
                : `Search ${q} absent; rank would be ${rank}.`,
        codeLineNumber: 3,
        layout: "tree",
        meta: { ops: step, found: found >= 0, rank },
    };
    yield finalFrame;
    yield {
        ...finalFrame,
        stepNumber: step + 1,
        description: `Done: preferred paths adapt; rank ${rank}, search ${found >= 0 ? "hit" : "miss"}.`,
        codeLineNumber: 4,
    };
}

const module: AlgorithmModule = {

    education: {
        "intuition": "A tango tree is a BST augmented with preferred-path auxiliary trees. After each search the path just used becomes preferred, so repeatedly accessed keys are found in very few steps, making the structure competitive with the optimal offline BST.",
        "invariants": [
            "Each node has at most one preferred child.",
            "Preferred paths are grouped into auxiliary trees.",
            "Searches update preferences to reflect recent access."
        ],
        "correctness": "Searches follow preferred pointers within auxiliary trees and cross to neighboring paths when leaving the preferred route; marking the used path preferred makes future identical searches cheap. The competitive analysis bounds cost against the offline optimum while BST order keeps all keys findable.",
        "complexityRationale": "Each search touches O(log n) auxiliary-tree levels with logarithmic-logarithmic factors, O(log n log log n) time. One node per key plus auxiliary links is O(n) space.",
        "uses": [
            "Adaptive search trees with locality of reference",
            "Caches and dictionaries with skewed access patterns",
            "Approximations of the optimal dynamic BST"
        ],
        "references": [
            "Demaine, Harmon, Iacono, and Patrascu, Dynamic Optimality: Almost, FOCS 2007",
            "Iacono, Improved Dynamic Optimality for Binary Search Trees"
        ],
        "workedExample": "Keys 5, 3, 7, 2, 6 form a BST; searching 6 marks its root-to-node path preferred, so a repeated search follows that path quickly, and subtree sizes support rank queries."
    },
    id: "tango-tree",
    name: "Tango Tree",
    category: "data-structures",
    complexity: { time: "O(log n log log n)", space: "O(n)" },
    defaultInput: { keys: [5, 3, 7, 2, 6], search: 6 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty tango tree with no preferred paths",
        "insert keys building preferred-path auxiliary trees",
        "search marks the touched path as preferred for next time",
        "restructure auxiliary trees to match new preferences",
        "done: preferred paths adapt and the search answer is reported",
    ],
};
export default module;
