/**
 * nice-treewidth-independent-set-dp.ts - DP over a tree decomposition.
 *
 * A tree decomposition arranges a graph's vertices into bags attached to a
 * tree so that every edge lies inside some bag and each vertex's bags form a
 * connected subtree. That structure supports dynamic programming: for a bag X
 * and a subset S of X, let f[S] be the largest independent set in the subtree
 * below X whose intersection with X is exactly S.
 *
 * Combining a child bag C:
 *   f_X[S] = |S| + max over T of ( f_C[T] - |S ∩ C| )
 *            subject to T ∩ X = S ∩ C
 *
 * Subtracting the shared vertices avoids double counting. The answer is the
 * largest root entry. Time O(n * 3^w), space O(n * 2^w) for width w.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "../tree/tree-util";

type Edge = [string, string];

interface Input {
    vertices?: string[];
    edges?: Edge[];
    bags?: string[][];
    parent?: Array<number | null>;
}

function popcount(mask: number): number {
    let count = 0;
    for (let x = mask; x; x &= x - 1) count += 1;
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edges = (
        Array.isArray(task.edges)
            ? task.edges
            : [
                  ["A", "B"],
                  ["A", "C"],
                  ["B", "D"],
              ]
    )
        .filter((e): e is Edge => Array.isArray(e) && e.length >= 2)
        .slice(0, 60);
    const bags = (
        Array.isArray(task.bags)
            ? task.bags
            : [
                  ["A", "B"],
                  ["A", "C"],
                  ["B", "D"],
              ]
    )
        .slice(0, 20)
        .map((bag) => (Array.isArray(bag) ? bag.slice(0, 8) : []));
    const parent = (Array.isArray(task.parent) ? task.parent : [null, 0, 0]).slice(0, bags.length);

    const adjacent = new Set<string>();
    for (const [u, v] of edges) adjacent.add(u < v ? `${u}|${v}` : `${v}|${u}`);
    const hasEdge = (u: string, v: string): boolean =>
        adjacent.has(u < v ? `${u}|${v}` : `${v}|${u}`);

    const bagIndex = bags.map((bag) => new Map(bag.map((v, i) => [v, i] as const)));
    const children: number[][] = bags.map(() => []);
    let root = 0;
    parent.forEach((p, i) => {
        if (p === null || p < 0 || p >= bags.length) root = i;
        else children[p]?.push(i);
    });

    const postorder: number[] = [];
    const walked = new Set<number>();
    const visit = (b: number): void => {
        if (walked.has(b) || b < 0 || b >= bags.length) return;
        walked.add(b);
        for (const c of children[b] ?? []) visit(c);
        postorder.push(b);
    };
    visit(root);

    const bagIds = bags.map((_, i) => `X${i}`);
    const parentMap = new Map<string, string | null>(
        bagIds.map((id, i) => {
            const p = parent[i];
            return [id, p === null || p === undefined || p < 0 ? null : `X${p}`] as [
                string,
                string | null,
            ];
        }),
    );
    const nodes = makeTreeNodes(parentMap, bagIds);
    for (const node of nodes) {
        const index = Number(node.id.replace("node-X", ""));
        node.label = `X${index} {${(bags[index] ?? []).join(",")}}`;
    }
    const treeEdges = makeTreeEdges(parentMap, bagIds);

    const table: number[][] = bags.map((bag) =>
        new Array<number>(1 << bag.length).fill(Number.NEGATIVE_INFINITY),
    );
    let step = 0;
    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((n): VisualEntity => ({ ...n, metadata: { ...n.metadata } })),
        edges: treeEdges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: { ...meta },
    });

    yield snapshot(
        0,
        `Graph with ${vertices.length} vertices and a ${bags.length}-bag tree decomposition.`,
        {
            vertices: vertices.length,
        },
    );
    yield snapshot(1, `Post-order over bags: ${postorder.map((b) => `X${b}`).join(", ")}.`, {
        bags: bags.length,
    });

    for (const b of postorder) {
        const bag = bags[b] ?? [];
        const size = bag.length;
        const entity = nodes.find((n) => n.id === `node-X${b}`);
        if (entity) entity.state = "comparing";
        yield snapshot(
            2,
            `Bag X${b} {${bag.join(",")}}: enumerate all ${1 << size} vertex subsets.`,
            {
                bag: `X${b}`,
                states: 1 << size,
            },
        );

        const pairs: Array<Array<[number, number]>> = (children[b] ?? []).map((c) => {
            const childBag = bags[c] ?? [];
            const childIndex = bagIndex[c];
            const out: Array<[number, number]> = [];
            childBag.forEach((v, cb) => {
                const pb = bagIndex[b]?.get(v);
                if (pb !== undefined && childIndex?.has(v)) out.push([cb, pb]);
            });
            return out;
        });

        const childList = children[b] ?? [];
        for (let k = 0; k < childList.length; k += 1) {
            const c = childList[k] ?? 0;
            const shared = (pairs[k] ?? [])
                .map(([, pb]) => bag[pb])
                .filter((v): v is string => Boolean(v));
            yield snapshot(
                4,
                `X${b} and child X${c} share {${shared.join(",")}}; only matching states combine.`,
                {
                    bag: `X${b}`,
                    child: `X${c}`,
                    shared: shared.length,
                },
            );
        }

        const current = table[b];
        if (!current) continue;

        for (let mask = 0; mask < 1 << size; mask += 1) {
            let independent = true;
            for (let i = 0; i < size && independent; i += 1) {
                if (((mask >> i) & 1) === 0) continue;
                for (let j = i + 1; j < size; j += 1) {
                    if (((mask >> j) & 1) === 1 && hasEdge(bag[i] ?? "", bag[j] ?? "")) {
                        independent = false;
                        break;
                    }
                }
            }
            if (!independent) continue;

            let value = popcount(mask);
            let feasible = true;
            (children[b] ?? []).forEach((c, k) => {
                if (!feasible) return;
                const childTable = table[c] ?? [];
                const sharedPairs = pairs[k] ?? [];
                const childSharedMask = sharedPairs.reduce((acc, [cb]) => acc | (1 << cb), 0);
                let bestChild = Number.NEGATIVE_INFINITY;
                for (let t = 0; t < childTable.length; t += 1) {
                    const ct = childTable[t];
                    if (ct === undefined || !Number.isFinite(ct)) continue;
                    const agrees = sharedPairs.every(
                        ([cb, pb]) => ((t >> cb) & 1) === ((mask >> pb) & 1),
                    );
                    if (!agrees) continue;
                    bestChild = Math.max(bestChild, ct - popcount(t & childSharedMask));
                }
                if (Number.isFinite(bestChild)) value += bestChild;
                else feasible = false;
            });
            if (!feasible) continue;
            current[mask] = value;
            yield snapshot(
                3,
                `X${b} state ${mask.toString(2).padStart(size, "0")} is independent and worth ${value}.`,
                {
                    bag: `X${b}`,
                    mask,
                    value,
                },
            );
        }

        const best = Math.max(...current.filter((v) => Number.isFinite(v)));
        yield snapshot(5, `X${b}: best table entry is ${Number.isFinite(best) ? best : 0}.`, {
            bag: `X${b}`,
            table: current.map((v) => (Number.isFinite(v) ? v : -1)),
        });

        if (entity) entity.state = "visited";
    }

    const answer = Math.max(...(table[root] ?? []).filter((v) => Number.isFinite(v)));
    const rootEntity = nodes.find((n) => n.id === `node-X${root}`);
    if (rootEntity) rootEntity.state = "sorted";
    yield snapshot(6, `Maximum independent set size is ${Number.isFinite(answer) ? answer : 0}.`, {
        answer: Number.isFinite(answer) ? answer : 0,
    });
}

const module: AlgorithmModule = {
    id: "nice-treewidth-independent-set-dp",
    name: "Treewidth DP (Independent Set)",
    category: "dynamic-programming",
    complexity: { time: "O(n·3^w)", space: "O(n·2^w)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["B", "D"],
        ],
        bags: [
            ["A", "B"],
            ["A", "C"],
            ["B", "D"],
        ],
        parent: [null, 0, 0],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "set up the bag tree and index each bag's vertices",
        "process bags bottom-up from the leaves",
        "for a bag, enumerate every subset of its vertices as a DP state",
        "keep only subsets independent inside the bag and score them by their size",
        "for each child, match states that agree on shared vertices and add its best",
        "remove the shared vertices already counted and keep the best per state",
        "report the largest state value at the root bag",
    ],
    education: {
        intuition:
            "A tree decomposition turns a graph into a tree of small bags. Once a vertex leaves the bags on the way up, nothing below can depend on it except through the bag it left, so the DP can summarize a whole subtree by the subset of the bag it keeps. Independent-set constraints are local to bags, and child summaries combine on their shared vertices. This is the standard bounded-treewidth dynamic program.",
        invariants: [
            "f_b[S] is the largest independent set in the subtree rooted at bag b whose intersection with b is S.",
            "Only subsets S that are independent within bag b have a finite entry.",
            "A child state T combines with S only when T and S agree on every shared vertex.",
            "The shared vertices are counted once, by subtracting the child's copy.",
        ],
        correctness:
            "Any independent set in the subtree below b meets bag b in some independent S. Its restriction to a child subtree is an independent set meeting that child bag in a T that agrees with S on the shared vertices, so its size is at most f_child[T]. Conversely, combining optimal child sets that agree on shared vertices yields an independent set because all cross-child edges lie in shared bags. Taking the maximum over consistent T therefore gives exactly f_b[S], and induction up the bag tree proves the root answer is the global maximum.",
        complexityRationale:
            "A bag of size w has 2^w states. For each state the algorithm scans each child's 2^w states and checks at most w shared vertices, costing O(w * 3^w) per bag when summing over all parent states. With n bags this is O(n * w * 3^w), quoted as O(n * 3^w); the tables use O(n * 2^w) space.",
        uses: [
            "Exact inference on graphs of bounded treewidth",
            "Solving NP-hard problems such as independent set and vertex cover on sparse structured graphs",
            "Constraint satisfaction and probabilistic graphical models with small treewidth",
        ],
        references: [
            "Arnborg, Corneil, and Proskurowski, Complexity of finding embeddings in a k-tree, SIAM Journal on Algebraic Discrete Methods, 1987",
            "Cygan, Fomin, Kowalik, Lokshtanov, Marx, Pilipczuk, Pilipczuk, and Saurabh, Parameterized Algorithms, Chapter 7",
            "Bodlaender, A tourist guide through treewidth, Acta Cybernetica, 1993",
        ],
        workedExample:
            "For the path C-A-B-D with bags X0 = {A,B}, X1 = {A,C}, X2 = {B,D}: X1 can keep C and X2 can keep D, while X0 must decide whether to keep A or B. The root table is 2, matching {C,D} or {A,D}.",
    },
};

export default module;
