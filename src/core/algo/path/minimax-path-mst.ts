/**
 * minimax-path-mst.ts – Minimax Path via MST
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The minimax path minimizes the largest edge along the route, which models
 * the best bottleneck connection. A minimum spanning tree preserves minimax
 * distances: the minimax edge on the best path equals the minimax edge on
 * the tree path. Kruskal builds the MST from edges B to C (1), C to D (2),
 * A to C (3), then a tree walk from A to D has maximum edge 3.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) dominated by sorting edges for Kruskal
 *   Space: O(V + E) for the tree and union-find structure
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - MST edges under construction are CYAN (path).
 *   - Finished MST edges are GREEN (sorted).
 *   - The minimax route vertices are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The bottleneck property makes one MST answer every minimax query.
 *   - Also called the widest-path problem on maximum-capacity networks.
 *   - Works on undirected graphs with arbitrary non-negative weights.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            start?: string;
            target?: string;
        } | null) ?? {};
    const wadj: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 4],
            ["C", 3],
        ],
        B: [
            ["A", 4],
            ["C", 1],
        ],
        C: [
            ["A", 3],
            ["B", 1],
            ["D", 2],
        ],
        D: [["C", 2]],
    };

    const labels = [
        ...new Set([
            ...Object.keys(wadj),
            ...Object.values(wadj).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeWeightedEdges(wadj);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const setE = (a: string, b: string, s: EntityState): void => {
        const e = edges.find((x) => x.sourceId === `node-${a}` && x.targetId === `node-${b}`);
        if (e) e.state = s;
    };
    const clr = (): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
    };
    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });
    if (labels.length === 0) {
        yield snap("Empty graph – nothing to route.", 0);
        return;
    }
    const start = task.start && wadj[task.start] !== undefined ? task.start : (labels[0] as string);
    const target =
        task.target && labels.includes(task.target)
            ? task.target
            : (labels[labels.length - 1] as string);
    const seenE = new Set<string>();
    const allE: Array<{ u: string; v: string; w: number }> = [];
    for (const [u, vs] of Object.entries(wadj))
        for (const [v, w] of vs) {
            const k = [u, v].sort().join("|");
            if (!seenE.has(k)) {
                seenE.add(k);
                allE.push({ u, v, w });
            }
        }
    allE.sort((a, b) => a.w - b.w);
    const parent = new Map(labels.map((v) => [v, v]));
    const find = (x: string): string => {
        let r = x;
        while (parent.get(r) !== r) r = parent.get(r) as string;
        return r;
    };
    const mst: Array<{ u: string; v: string; w: number }> = [];
    yield snap(
        `Kruskal setup: scanning ${allE.length} undirected edges lightest-first to build the MST.`,
        0,
        {
            edges: allE.length,
            settled: 0,
            visits: 0,
        },
    );
    step += 1;
    for (const e of allE) {
        const ru = find(e.u);
        const rv = find(e.v);
        if (ru !== rv) {
            parent.set(rv, ru);
            mst.push(e);
            setE(e.u, e.v, "path");
            setE(e.v, e.u, "path");
            yield snap(
                `MST takes edge ${e.u} to ${e.v} with weight ${e.w} joining two components.`,
                1,
                { mstEdges: mst.length, settled: mst.length, visits: mst.length },
            );
            step += 1;
        }
        if (mst.length === labels.length - 1) break;
    }
    const mstAdj = new Map(labels.map((v) => [v, [] as Array<[string, number]>]));
    yield snap(
        `MST complete: ${mst.length} edge(s) span every vertex; the s–t tree path is unique.`,
        2,
        {
            mstEdges: mst.length,
            settled: mst.length,
            visits: mst.length,
        },
    );
    step += 1;
    for (const e of mst) {
        (mstAdj.get(e.u) as Array<[string, number]>).push([e.v, e.w]);
        (mstAdj.get(e.v) as Array<[string, number]>).push([e.u, e.w]);
    }
    const prev = new Map<string, string | null>(labels.map((v) => [v, null]));
    const prevW = new Map<string, number>(labels.map((v) => [v, 0]));
    const q = [start];
    const seen = new Set([start]);
    while (q.length > 0) {
        const u = q.shift() as string;
        for (const [v, w] of mstAdj.get(u) as Array<[string, number]>) {
            if (!seen.has(v)) {
                seen.add(v);
                prev.set(v, u);
                prevW.set(v, w);
                q.push(v);
            }
        }
    }
    const path: string[] = [];
    let cur: string | null = target;
    while (cur !== null) {
        path.unshift(cur);
        cur = prev.get(cur) ?? null;
    }
    let mm = 0;
    for (let i = 1; i < path.length; i += 1)
        mm = Math.max(mm, prevW.get(path[i] as string) as number);
    clr();
    for (const e of mst) {
        setE(e.u, e.v, "sorted");
        setE(e.v, e.u, "sorted");
    }
    if (!seen.has(target)) {
        yield snap(`Target ${target} is unreachable from ${start} – no minimax path exists.`, 3, {
            minimax: -1,
            distance: -1,
            path: "",
            settled: labels.length,
            visits: labels.length,
        });
        return;
    }
    for (const v of path) setN(v, "path");
    yield snap(
        `Walk the MST from ${start} to ${target}: ${path.join(" → ")} with bottleneck ${mm}.`,
        3,
        {
            minimax: mm,
            distance: mm,
            path: path.join("→"),
            settled: labels.length,
            visits: labels.length,
        },
    );
    step += 1;
    yield snap(
        `Minimax path ${start} to ${target} on the MST: ${path.join(" → ")} with bottleneck max edge ${mm}.`,
        4,
        {
            minimax: mm,
            distance: mm,
            path: path.join("→"),
            settled: labels.length,
            visits: labels.length,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The minimax path between two vertices minimizes the largest edge along the route, modeling a best bottleneck connection. A minimum spanning tree preserves minimax distances: the minimax edge on the best path equals the maximum edge on the unique tree path. Kruskal builds the MST, and a tree walk answers the query.",
        invariants: [
            "The MST connects all vertices with V-1 edges.",
            "For any two vertices, the tree path's maximum edge is the minimum possible bottleneck.",
            "Kruskal adds edges in nondecreasing weight order.",
        ],
        correctness:
            "By the MST minimax property, the maximum edge on the MST path between u and v is the smallest bottleneck over all u-v paths. Adding edges in sorted order connects u and v as soon as possible at the lowest possible threshold, which is exactly when Kruskal's tree path forms, so the tree walk gives the correct answer.",
        complexityRationale:
            "Sorting edges costs O(E log E) and a tree walk costs O(V), with O(V + E) space for the tree and union-find.",
        uses: [
            "Finding the widest reliable route between two points",
            "Network design focused on worst-link quality",
            "A fast alternative to repeated bottleneck queries",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, minimum spanning trees",
            "Harary, Graph Theory",
        ],
        workedExample:
            "For the sample graph Kruskal adds B-C of 1, C-D of 2, and A-C of 3. The tree path from A to D is A-C-D with edge weights 3 and 2, so the minimax edge is 3, the smallest bottleneck achievable.",
    },
    id: "minimax-path-mst",
    name: "Minimax Path via MST",
    category: "shortest-path",
    complexity: { time: "O(E log E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 4],
                ["C", 3],
            ],
            B: [
                ["A", 4],
                ["C", 1],
            ],
            C: [
                ["A", 3],
                ["B", 1],
                ["D", 2],
            ],
            D: [["C", 2]],
        },
        start: "A",
        target: "D",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort all undirected edges by weight ascending",
        "make single-vertex sets and take the next lightest edge joining two components",
        "add it to the MST and union the two sets; repeat until V-1 edges",
        "walk the MST from s to t tracking the maximum edge",
        "done: the tree path minimizes the largest edge",
    ],
};

export default module;
