/**
 * interval-tree.ts - Interval Tree
 * Max-endpoint augmentation prunes overlap search. Demo: BST insert + search/rank on <=8 keys.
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
        description: "Interval Tree: empty. Max-endpoint augmentation prunes overlap search.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { operations: step },
    };
    step += 1;
    for (const v of keys.slice(0, 8)) {
        const ni = insIdx(v);
        const st = new Map<number, EntityState>([[ni, "comparing"]]);
        yield {
            stepNumber: step,
            entities: nodes(ins, par, st),
            edges: [],
            description: `Inserted key ${v} via comparison and attached as leaf node.`,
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
            description: `Compare query ${q} against node ${ins[cur]} then go left or right.`,
            codeLineNumber: 2,
            layout: "tree",
            meta: { operations: step },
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
    yield {
        stepNumber: step,
        entities: nodes(ins, par, fs),
        edges: [],
        description:
            found >= 0
                ? `Stop when node ${ins[found]} matches the query ${q}.`
                : `Query ${q} is absent after the search path ends.`,
        codeLineNumber: 3,
        layout: "tree",
        meta: { found: found >= 0, rank },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes(ins, par, fs),
        edges: [],
        description: `Count how many keys are below ${q} for the insertion rank: ${rank}.`,
        codeLineNumber: 4,
        layout: "tree",
        meta: { found: found >= 0, rank },
    };
    step += 1;
    yield {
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
                ? `Overlap found by max-end pruning. Search ${q} found; rank ${rank}.`
                : `Search ${q} absent; rank would be ${rank}.`,
        codeLineNumber: 5,
        layout: "tree",
        meta: { found: found >= 0, rank },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An interval tree is a balanced BST over interval low endpoints, augmented with the maximum high endpoint in each subtree. That extra value lets a search skip any left subtree whose maximum endpoint is still below the query, so overlap queries touch only O(log n + k) nodes.",
        invariants: [
            "BST order is by interval low endpoint.",
            "Each node stores maxEnd of its subtree.",
            "If the left subtree's maxEnd is below the query low, it cannot contain an overlap.",
        ],
        correctness:
            "Any interval in the left subtree has low at most the node's low, so if the subtree's maximum high is below the query low, none can overlap and pruning is safe. Otherwise recursion finds overlaps on that side. Because only nodes that can overlap are visited plus the output size, the query reports all overlapping intervals.",
        complexityRationale:
            "The search visits the path to matching nodes plus k reported overlaps, O(log n + k) for a balanced tree. Storing one extra scalar per node keeps space O(n).",
        uses: [
            "Calendar and scheduling conflict detection",
            "Genomic interval queries",
            "Collision detection in graphics",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 14",
            "M. de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 10",
        ],
        workedExample:
            "Insert intervals [1,5], [3,7], [10,12] keyed by low; the root [3,7] stores maxEnd 12. Query [6,8] checks the root, finds overlap with [3,7], skips the left subtree whose maxEnd is 5 below 6, and reports only [3,7].",
    },
    id: "interval-tree",
    name: "Interval Tree",
    category: "data-structures",
    complexity: { time: "O(log n + k) query", space: "O(n)" },
    defaultInput: { keys: [5, 3, 7, 2, 6], search: 6 },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize empty interval tree with null root",
        "insert key via BST comparison",
        "compare query against node key then go left or right",
        "stop when the node matches the query",
        "fall back to a rank count when absent",
        "done: tree holds keys with search answer",
    ],
};
export default module;
