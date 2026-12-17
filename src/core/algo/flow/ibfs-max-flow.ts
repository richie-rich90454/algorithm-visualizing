/**
 * ibfs-max-flow.ts – Maximum Flow by Incremental BFS (IBFS)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * IBFS keeps two breadth-first search trees alive at once: an S-tree grown
 * from the source and a T-tree grown from the sink in the residual graph.
 * Instead of rebuilding a level graph after each augmentation (as Dinic does),
 * it repairs the trees in place: after pushing flow, only the saturated edges
 * are cut, the affected subtrees are trimmed, and the BFS continues from the
 * remaining frontier. When the two trees touch, the connecting edge plus the
 * two tree paths form an augmenting path.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 E) worst case, much faster in practice
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes show their S-tree and T-tree levels.
 *   - The augmenting path is CYAN (path).
 *   - The final frame reports the maximum flow value.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeFlowNodes } from "./flow-util";

type Arc = { from: number; to: number; cap: number; original: number; owner: number };
type GrowResult =
    | { met: true; u: number; w: number; arc: number }
    | { met: false; exhausted: boolean };

/** The Incremental BFS maximum flow generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            source?: string;
            sink?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 3],
        ["S", "B", 2],
        ["A", "B", 1],
        ["A", "T", 2],
        ["B", "T", 3],
    ];
    const sourceLabel = task.source ?? "S";
    const sinkLabel = task.sink ?? "T";

    const index = new Map<string, number>();
    vertices.forEach((label, i) => index.set(label, i));
    const n = vertices.length;
    const source = index.get(sourceLabel) ?? 0;
    const sink = index.get(sinkLabel) ?? n - 1;

    const arcs: Arc[] = [];
    const adj: number[][] = vertices.map(() => []);
    const forwardArc = new Array<number>(edgeList.length).fill(-1);
    edgeList.forEach(([u, v, rawCap], owner) => {
        const from = index.get(u);
        const to = index.get(v);
        if (from === undefined || to === undefined || from === to) {
            return;
        }
        const capacity = Math.max(0, Math.floor(rawCap));
        forwardArc[owner] = arcs.length;
        adj[from]!.push(arcs.length);
        arcs.push({ from, to, cap: capacity, original: capacity, owner });
        adj[to]!.push(arcs.length);
        arcs.push({ from: to, to: from, cap: 0, original: 0, owner });
    });

    const nodes = makeFlowNodes(vertices);
    const highlighted = new Set<number>();
    let step = 0;
    let frameBudget = 160;
    let totalFlow = 0;

    const inS = new Array<boolean>(n).fill(false);
    const inT = new Array<boolean>(n).fill(false);
    const sParent = new Array<number>(n).fill(-1);
    const tParent = new Array<number>(n).fill(-1);
    const sLevel = new Array<number>(n).fill(-1);
    const tLevel = new Array<number>(n).fill(-1);
    const queueS: number[] = [source];
    const queueT: number[] = [sink];
    inS[source] = true;
    sLevel[source] = 0;
    inT[sink] = true;
    tLevel[sink] = 0;
    let headS = 0;
    let headT = 0;
    let augmentations = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const edges: VisualEdge[] = [];
        edgeList.forEach(([u, v], i) => {
            const fwd = forwardArc[i];
            if (fwd === undefined || fwd < 0) {
                return;
            }
            const arc = arcs[fwd] as Arc;
            edges.push({
                id: `edge-${i}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: `${arc.original - arc.cap}/${arc.original}`,
                state: highlighted.has(i) ? "path" : "idle",
                directed: true,
            });
        });
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({
                ...node,
                label: `${vertices[i]} (s=${sLevel[i]}, t=${tLevel[i]})`,
            })),
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { flow: totalFlow, ...extra },
        };
    };

    yield frame("Incremental BFS max flow – grow source and sink trees.", 0);

    if (source === sink) {
        yield frame("Source and sink coincide; the flow value is zero.", 1, { maxFlow: 0 });
        return;
    }

    yield frame(
        `Residual graph built: S-tree rooted at ${sourceLabel}, T-tree rooted at ${sinkLabel}.`,
        1,
    );

    const growS = (): GrowResult => {
        while (headS < queueS.length) {
            const u = queueS[headS++] as number;
            if (!inS[u]) {
                continue;
            }
            for (const a of adj[u] ?? []) {
                const arc = arcs[a] as Arc;
                if (arc.cap <= 0) {
                    continue;
                }
                const w = arc.to;
                if (inT[w]) {
                    return { met: true, u, w, arc: a };
                }
                if (!inS[w]) {
                    inS[w] = true;
                    sParent[w] = a;
                    sLevel[w] = (sLevel[u] ?? 0) + 1;
                    queueS.push(w);
                }
            }
            return { met: false, exhausted: false };
        }
        return { met: false, exhausted: true };
    };

    const growT = (): GrowResult => {
        while (headT < queueT.length) {
            const x = queueT[headT++] as number;
            if (!inT[x]) {
                continue;
            }
            for (const a of adj[x] ?? []) {
                const reverse = a ^ 1;
                const arc = arcs[reverse] as Arc;
                if (arc.cap <= 0) {
                    continue;
                }
                const w = arc.from;
                if (inS[w]) {
                    return { met: true, u: w, w: x, arc: reverse };
                }
                if (!inT[w]) {
                    inT[w] = true;
                    tParent[w] = reverse;
                    tLevel[w] = (tLevel[x] ?? 0) + 1;
                    queueT.push(w);
                }
            }
            return { met: false, exhausted: false };
        }
        return { met: false, exhausted: true };
    };

    const trimS = (roots: number[]): void => {
        const stack = [...roots];
        while (stack.length > 0) {
            const v = stack.pop() as number;
            if (!inS[v]) {
                continue;
            }
            inS[v] = false;
            sLevel[v] = -1;
            sParent[v] = -1;
            for (let w = 0; w < n; w += 1) {
                const pa = sParent[w] ?? -1;
                if (inS[w] && pa >= 0 && (arcs[pa] as Arc).from === v) {
                    stack.push(w);
                }
            }
        }
    };

    const trimT = (roots: number[]): void => {
        const stack = [...roots];
        while (stack.length > 0) {
            const v = stack.pop() as number;
            if (!inT[v]) {
                continue;
            }
            inT[v] = false;
            tLevel[v] = -1;
            tParent[v] = -1;
            for (let w = 0; w < n; w += 1) {
                const pa = tParent[w] ?? -1;
                if (inT[w] && pa >= 0 && (arcs[pa] as Arc).to === v) {
                    stack.push(w);
                }
            }
        }
    };

    const augment = (su: number, tw: number, connect: number): VisualFrame[] => {
        const sArcs: number[] = [];
        let v = su;
        while (v !== source) {
            const a = sParent[v] ?? -1;
            sArcs.push(a);
            v = (arcs[a] as Arc).from;
        }
        sArcs.reverse();

        const tArcs: number[] = [];
        v = tw;
        while (v !== sink) {
            const a = tParent[v] ?? -1;
            tArcs.push(a);
            v = (arcs[a] as Arc).to;
        }

        const path = [...sArcs, connect, ...tArcs];
        let bottleneck = Infinity;
        for (const a of path) {
            bottleneck = Math.min(bottleneck, (arcs[a] as Arc).cap);
        }

        const results: VisualFrame[] = [];
        const budgeted = frameBudget > 0;
        if (budgeted) {
            frameBudget -= 1;
            highlighted.clear();
            for (const a of path) {
                highlighted.add((arcs[a] as Arc).owner);
            }
            results.push(
                frame(
                    `Reconstructed a ${path.length}-arc augmenting path with bottleneck ${bottleneck}.`,
                    3,
                    { bottleneck, augmentations },
                ),
            );
        }

        for (const a of path) {
            const arc = arcs[a] as Arc;
            arc.cap -= bottleneck;
            (arcs[a ^ 1] as Arc).cap += bottleneck;
        }
        totalFlow += bottleneck;
        augmentations += 1;
        if (budgeted) {
            results.push(
                frame(`Pushed ${bottleneck} along the path – total flow ${totalFlow}.`, 4, {
                    bottleneck,
                    augmentations,
                }),
            );
        }

        const trimSVertices: number[] = [];
        for (const a of sArcs) {
            if ((arcs[a] as Arc).cap === 0) {
                trimSVertices.push((arcs[a] as Arc).to);
            }
        }
        const trimTVertices: number[] = [];
        for (const a of tArcs) {
            if ((arcs[a] as Arc).cap === 0) {
                trimTVertices.push((arcs[a] as Arc).from);
            }
        }
        trimS(trimSVertices);
        trimT(trimTVertices);
        if (budgeted) {
            results.push(
                frame(
                    `Trimmed ${trimSVertices.length + trimTVertices.length} saturated subtree root(s); resuming the BFS.`,
                    5,
                    { augmentations },
                ),
            );
        }

        // Re-seed both BFS frontiers so vertices freed by trimming (and arcs
        // unlocked by cancelled flow) are reached again.
        queueS.length = 0;
        for (let v = 0; v < n; v += 1) {
            if (inS[v]) {
                queueS.push(v);
            }
        }
        headS = 0;
        queueT.length = 0;
        for (let v = 0; v < n; v += 1) {
            if (inT[v]) {
                queueT.push(v);
            }
        }
        headT = 0;
        return results;
    };

    let done = false;
    let grewT = false;
    while (!done) {
        const rs = growS();
        if (rs.met) {
            for (const emitted of augment(rs.u, rs.w, rs.arc)) {
                yield emitted;
            }
            continue;
        }
        grewT = true;
        yield frame("S-tree frontier exhausted; growing the T-tree backwards from the sink.", 2);
        const rt = growT();
        if (rt.met) {
            for (const emitted of augment(rt.u, rt.w, rt.arc)) {
                yield emitted;
            }
            continue;
        }
        if (rs.exhausted && rt.exhausted) {
            done = true;
        }
    }

    highlighted.clear();
    if (!grewT) {
        yield frame(
            "The S-tree always met the T-tree, so the backward T-tree BFS was never needed.",
            2,
        );
    }
    yield frame(`Maximum flow = ${totalFlow} after ${augmentations} augmentation(s).`, 6, {
        maxFlow: totalFlow,
        augmentations,
    });
}

/** The Incremental BFS Max Flow module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ibfs-max-flow",
    name: "Incremental BFS Max Flow",
    category: "flow",
    complexity: { time: "O(V^2 E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 3],
            ["S", "B", 2],
            ["A", "B", 1],
            ["A", "T", 2],
            ["B", "T", 3],
        ],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build residual graph and put source in the S-tree, sink in the T-tree",
        "grow the S-tree by BFS until it meets the T-tree or cannot grow",
        "grow the T-tree backwards through residual arcs likewise",
        "when the trees touch, reconstruct the augmenting path",
        "push the bottleneck along the path, increasing the flow",
        "trim subtrees behind saturated arcs and resume the BFS",
        "done: no residual path remains, so the flow is maximum",
    ],
    education: {
        intuition:
            "Dinic throws away its level graph after every augmentation. IBFS instead keeps two BFS trees – one from the source, one from the sink – and repairs them after each push. Only edges that became saturated can disconnect a subtree, so trimming a small piece is usually enough before the search continues. When the trees meet, the meeting edge stitches an augmenting path together.",
        invariants: [
            "The S-tree is a BFS tree in the residual graph rooted at the source, and the T-tree is one rooted at the sink.",
            "S-tree and T-tree are disjoint: a vertex that would join both instead produces an augmenting path.",
            "Every parent arc of either tree has positive residual capacity.",
            "Total flow increases by the bottleneck of each augmented path, so it never decreases and respects capacities.",
        ],
        correctness:
            "Each augmentation pushes the minimum residual capacity along a genuine source-to-sink path, so capacities stay valid and the flow value increases. After trimming, the trees contain exactly the vertices still connected to their roots through positive residual arcs; stale queue entries are skipped. When both BFS frontiers are exhausted, no residual arc leaves the S-tree toward an unexplored vertex, so the sink is unreachable from the source in the residual graph. By the max-flow min-cut theorem the flow is then maximum.",
        complexityRationale:
            "Each vertex enters and leaves a tree O(V) times across the whole run, and every BFS step scans its adjacency, giving O(VE) tree work. There are at most O(VE) augmentations in the worst case, so the total bound is O(V^2 E). The residual arcs, parent pointers and queues use O(V + E) space.",
        uses: [
            "General-purpose maximum flow on sparse graphs",
            "Video segmentation and other graph-cut problems",
            "Throughput analysis of directed networks",
        ],
        references: [
            "Goldberg, Hedetniemi, Hefley, and Tarjan, The Incremental BFS Algorithm for Maximum Flow, (2015)",
            "Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications (1993)",
        ],
        workedExample:
            "On S–A(3), S–B(2), A–B(1), A–T(2), B–T(3), the trees first meet at A–T: the path S–A–T carries 2. Trimming removes T's subtree behind the saturated A–T, the trees regrow, and the path S–B–T carries 3. The final flow is 5, equal to the cut {S} of capacity 5.",
    },
};

export default module;
