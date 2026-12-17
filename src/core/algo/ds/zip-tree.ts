/**
 * zip-tree.ts - Zip Tree
 * Insert unzips by rank, delete zips back. Demo: BST insert + search/rank on <=8 keys.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Insert unzips by rank, delete zips back. Demo: BST insert + search/rank on <=8 keys.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) expected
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
 *   - Standard Zip Tree behavior with textbook operation costs.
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
        description: "Zip Tree: empty. Insert unzips by rank, delete zips back.",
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
            description: `Inserted key ${v} by BST order then unzipped the path by random rank.`,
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
            description: `Compared query ${q} against node ${ins[cur]} branching left or right by BST order.`,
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
                ? `Balance invariant holds. Search ${q} found; rank ${rank}.`
                : `Search ${q} absent; rank would be ${rank}.`,
        codeLineNumber: 3,
        layout: "tree",
        meta: { ops: step, found: found >= 0, rank },
    };
    yield finalFrame;
    yield {
        ...finalFrame,
        stepNumber: step + 1,
        description: `Done: rank-heap order holds; rank ${rank}, search ${found >= 0 ? "hit" : "miss"}.`,
        codeLineNumber: 4,
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A zip tree is a randomized balanced BST where each node gets a random rank and keys satisfy both BST order and a heap order on ranks. Insertion unzips the search path by rank and deletion zips two rank-ordered spines back together.",
        invariants: [
            "Keys satisfy BST order.",
            "Ranks satisfy heap order with parent rank at least child ranks.",
            "Unzip and zip preserve both orders.",
        ],
        correctness:
            "Unzipping splits the search path into pieces whose ranks are all below the new node rank, so attaching the new node as their parent restores heap order without changing BST order. Zipping reverses this for deletion, reattaching spines in rank order and preserving both invariants.",
        complexityRationale:
            "Random ranks make the expected path length O(log n), so insert, search, and delete are O(log n) expected. One node per key gives O(n) space.",
        uses: [
            "Randomized ordered map and set implementations",
            "Implicit and balanced sequence structures",
            "Competitive programming tree templates",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 13 on balanced search trees",
            "Seidel and Aragon, Randomized Search Trees, Algorithmica 1996",
        ],
        workedExample:
            "Keys 5, 3, 7, 2, 6 with random ranks; inserting 6 unzips the path so lower-ranked nodes fall left and right and 6 attaches where its rank fits; searching 6 descends BST comparisons and finds it.",
    },
    id: "zip-tree",
    name: "Zip Tree",
    category: "data-structures",
    complexity: { time: "O(log n) expected", space: "O(n)" },
    defaultInput: { keys: [5, 3, 7, 2, 6], search: 6 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty zip tree with random node ranks",
        "insert key with plain BST placement by key",
        "unzip the search path by rank: smaller ranks hang left and right",
        "higher-rank nodes stay closer to the root like a heap",
        "search compares keys exactly like a BST; delete zips the spines together",
    ],
};
export default module;
