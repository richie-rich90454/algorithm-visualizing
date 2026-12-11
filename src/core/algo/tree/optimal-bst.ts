/**
 * optimal-bst.ts – Optimal binary search tree with DP over intervals.
 *
 * cost[i][j] equals weight plus minimum over roots of outer costs.
 * Classic keys [10,12,20] with freqs [34,8,50] give min cost 142, root 20.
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

function node(
    id: string,
    parent: string | null,
    freq: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `node-${id}`,
        type: "node" as const,
        label: `${id}(${freq})`,
        value: freq,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: parent === null ? "root" : `node-${parent}` },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { keys?: unknown; freq?: unknown } | null) ?? {};
    const keys = Array.isArray(t.keys) ? (t.keys as unknown[]).map(String) : ["10", "12", "20"];
    const freq = Array.isArray(t.freq) ? (t.freq as unknown[]).map(Number) : [34, 8, 50];
    const n = Math.min(keys.length, freq.length);

    let step = 0;
    const flat = (states: Record<string, EntityState>): VisualEntity[] =>
        keys.slice(0, n).map((k, i) => node(k, null, freq[i] as number, states[k] ?? "idle"));
    const emit = (
        ents: VisualEntity[],
        edges: Edge[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: ents,
        edges,
        description,
        codeLineNumber,
        layout: "tree" as const,
        meta,
    });

    if (n === 0) {
        yield emit([], [], "No keys – empty optimal BST costs 0.", 0, { minCost: 0, root: "none" });
        return;
    }

    const sum = [0];
    for (let i = 0; i < n; i += 1) sum.push((sum[i] as number) + (freq[i] as number));
    const cost: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
    const root: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        (cost[i] as number[])[i] = freq[i] as number;
        (root[i] as number[])[i] = i;
    }
    const intervals: { i: number; j: number }[] = [];
    for (let len = 2; len <= n; len += 1) {
        for (let i = 0; i + len - 1 < n; i += 1) {
            const j = i + len - 1;
            const w = (sum[j + 1] as number) - (sum[i] as number);
            let best = Infinity;
            let br = i;
            for (let r = i; r <= j; r += 1) {
                const c =
                    (r > i ? ((cost[i] as number[])[r - 1] as number) : 0) +
                    (r < j ? ((cost[r + 1] as number[])[j] as number) : 0) +
                    w;
                if (c < best) {
                    best = c;
                    br = r;
                }
            }
            (cost[i] as number[])[j] = best;
            (root[i] as number[])[j] = br;
            intervals.push({ i, j });
        }
    }
    const minCost = n === 1 ? (freq[0] as number) : ((cost[0] as number[])[n - 1] as number);

    const par = new Map<string, string | null>();
    const grow = (i: number, j: number, p: string | null): void => {
        if (i > j) return;
        const r = (root[i] as number[])[j] as number;
        const k = keys[r] as string;
        par.set(k, p);
        grow(i, r - 1, k);
        grow(r + 1, j, k);
    };
    grow(0, n - 1, null);
    const treeEdges: Edge[] = [];
    for (const [k, p] of par) {
        if (p !== null)
            treeEdges.push({
                id: `edge-node-${p}-node-${k}`,
                sourceId: `node-${p}`,
                targetId: `node-${k}`,
                state: "idle",
                label: "",
                directed: false,
            });
    }

    const rebuiltRoot = keys[(root[0] as number[])[n - 1] as number] as string;
    yield emit(
        flat(Object.fromEntries(keys.slice(0, n).map((k) => [k, "visited" as EntityState]))),
        treeEdges,
        `Rebuilt optimal tree from chosen root splits (root ${rebuiltRoot}).`,
        3,
    );
    step += 1;

    yield emit(
        flat({}),
        [],
        `Keys ${keys.slice(0, n).join(", ")} with freqs ${freq.slice(0, n).join(", ")} – weighing intervals.`,
        0,
    );
    step += 1;
    yield emit(
        flat(Object.fromEntries(keys.slice(0, n).map((k) => [k, "visited" as EntityState]))),
        [],
        `Singletons cost their own freq: ${keys
            .slice(0, n)
            .map((k, i) => `${k}=${freq[i]}`)
            .join(", ")}.`,
        1,
    );
    step += 1;

    const show =
        intervals.length > 10
            ? intervals.filter((_, k) => k % Math.ceil(intervals.length / 8) === 0)
            : intervals;
    for (const { i, j } of show) {
        const r = (root[i] as number[])[j] as number;
        const states: Record<string, EntityState> = {};
        for (let k = i; k <= j; k += 1) states[keys[k] as string] = "visited";
        states[keys[r] as string] = "comparing";
        yield emit(
            flat(states),
            [],
            `Interval [${keys[i]}..${keys[j]}]: best root ${keys[r]}, cost ${(cost[i] as number[])[j]}.`,
            2,
        );
        step += 1;
        if (step > 12) break;
    }
    const rkey = keys[(root[0] as number[])[n - 1] as number] as string;
    const finalStates: Record<string, EntityState> = {};
    for (const k of keys.slice(0, n)) finalStates[k] = "sorted";
    finalStates[rkey] = "highlight";
    yield emit(
        keys
            .slice(0, n)
            .map((k, i) => node(k, par.get(k) ?? null, freq[i] as number, finalStates[k])),
        treeEdges,
        `Optimal BST costs ${minCost} with root ${rkey}.`,
        4,
        { minCost, root: rkey },
    );
}

const module: AlgorithmModule = {
    education: {
        "intuition": "An optimal binary search tree chooses which key should be the root so that the total search cost, weighted by access frequencies, is minimized. Dynamic programming over key intervals tries every possible root, combining the best left and right subtrees plus the cost of accessing all keys in the interval.",
        "invariants": [
            "cost[i][j] is the minimum weighted search cost for keys i through j.",
            "The recurrence tries every root k in the interval and adds the interval's total frequency.",
            "Base cases for empty intervals have zero cost."
        ],
        "correctness": "For any optimal tree over keys i through j, some key k is the root and its left and right subtrees must themselves be optimal for their key ranges, otherwise replacing them would lower the total cost. The recurrence enumerates all k and takes the minimum of left cost plus right cost plus the sum of frequencies in the interval, which is the added depth cost for every key under k. By induction on interval length this yields the globally minimum cost.",
        "complexityRationale": "There are O(n^2) intervals and each tries O(n) roots, giving O(n^3) time with a simple prefix-sum table. The cost and root tables use O(n^2) space; Knuth optimization can reduce the time when applicable.",
        "uses": [
            "Building static search tables with known access frequencies",
            "Compiler symbol table layout",
            "Teaching interval dynamic programming"
        ],
        "references": [
            "CLRS, Introduction to Algorithms, Chapter 15",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.1.2"
        ],
        "workedExample": "Keys 10, 12, 20 with frequencies 34, 8, 50 give minimum cost 142 with key 20 as the root. The left subtree covers 10 and 12, and the weighted cost over all keys is minimized by placing the most frequent key at the top."
    },

    id: "optimal-bst",
    name: "Optimal BST",
    category: "tree",
    complexity: { time: "O(n³)", space: "O(n²)" },
    defaultInput: { keys: ["10", "12", "20"], freq: [34, 8, 50] },
    visualType: "tree",
    run,
    pseudocode: [
        "set up sorted keys with search frequencies",
        "initialize singleton interval cost to its frequency",
        "try every root for each interval adding weight",
        "rebuild optimal tree from chosen root splits",
        "return minimum cost and root as the answer",
    ],
};

export default module;
