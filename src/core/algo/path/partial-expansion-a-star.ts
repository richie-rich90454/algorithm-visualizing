/**
 * partial-expansion-a-star.ts – Partial Expansion A* (PEA*)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Plain A* expands a node by generating every child and pushing all of them
 * into OPEN, even children whose f value is far worse than the parent's. PEA*
 * (Yoshizumi, Miura, and Ishida) instead expands a node *partially*: it only
 * inserts children whose key f = g + h is within δ of the parent's f. The
 * remaining children are stored on the parent, and the parent is reinserted
 * with the smallest deferred key. Whenever that entry is popped again, more
 * children are released. With δ = 0 the search is still optimal for an
 * admissible heuristic, while OPEN stays much smaller.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log V) with heaps, O(V²) with the linear scans used here
 *   Space: O(V) entries plus deferred children
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The popped entry is YELLOW (comparing).
 *   - Children inserted into OPEN are BLUE (active).
 *   - Deferred children stay attached to their parent and are drawn RED.
 *   - The final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each child is generated once per parent expansion, then either queued or
 *     deferred, so no work is thrown away.
 *   - A reinserted parent is keyed by its cheapest deferred child.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Deferred {
    child: string;
    ng: number;
    f: number;
}

interface Entry {
    node: string;
    g: number;
    h: number;
    pending: Deferred[];
    seq: number;
}

interface PeaTask {
    graph?: Record<string, Array<[string, number]>>;
    heuristic?: Record<string, number>;
    start?: string;
    target?: string;
    delta?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PeaTask | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 1],
            ["C", 4],
        ],
        B: [
            ["C", 1],
            ["D", 5],
        ],
        C: [
            ["D", 2],
            ["E", 6],
        ],
        D: [["E", 1]],
        E: [],
    };
    const heuristic: Record<string, number> = task.heuristic ?? { A: 3, B: 2, C: 1, D: 1, E: 0 };
    const start = task.start ?? "A";
    const target = task.target ?? "E";
    const delta = task.delta ?? 0;

    const vertices = Object.keys(graph);
    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = Object.entries(graph).flatMap(([source, neighbors]) =>
        neighbors.map(([targetLabel, weight], index) => ({
            id: `edge-${source}-${targetLabel}-${index}`,
            sourceId: `node-${source}`,
            targetId: `node-${targetLabel}`,
            label: String(weight),
            state: "idle" as const,
            directed: true,
        })),
    );

    const h = (v: string): number => heuristic[v] ?? 0;
    const bestG = new Map<string, number>([[start, 0]]);
    const parent = new Map<string, string>();
    const open: Entry[] = [{ node: start, g: 0, h: h(start), pending: [], seq: 0 }];
    let seq = 1;
    let step = 0;
    let reinsertFrames = 0;
    let expanded = 0;
    let deferredCount = 0;
    let found = false;
    let current: string | null = null;
    let activeEdge: [string, string] | null = null;

    const key = (entry: Entry): number => entry.g + entry.h;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const openNodes = new Set(open.map((entry) => entry.node));
        const pathEdges: Array<[string, string]> = [];
        if (found) {
            let cursor: string | undefined = target;
            while (cursor !== undefined) {
                const prev = parent.get(cursor);
                if (prev !== undefined) {
                    pathEdges.push([prev, cursor]);
                }
                cursor = prev;
            }
        }
        for (const node of nodes) {
            const label = String(node.metadata.label);
            let state: EntityState = "unvisited";
            if (
                found &&
                (label === target || pathEdges.some(([u, v]) => u === label || v === label))
            ) {
                state = "path";
            } else if (label === current) {
                state = "comparing";
            } else if (openNodes.has(label)) {
                state = "active";
            } else if (bestG.has(label)) {
                state = "visited";
            }
            node.state = state;
        }
        for (const edge of edges) {
            const u = edge.sourceId.replace("node-", "");
            const v = edge.targetId.replace("node-", "");
            edge.state = pathEdges.some(([a, b]) => a === u && b === v)
                ? "path"
                : activeEdge && activeEdge[0] === u && activeEdge[1] === v
                  ? "comparing"
                  : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                openSize: open.length,
                expanded,
                deferred: deferredCount,
                cost: found ? (bestG.get(target) ?? -1) : -1,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `PEA* from ${start} to ${target} with δ = ${delta} – defer children that fall outside the band.`,
        0,
    );

    let iterations = 0;
    while (open.length > 0 && iterations < 5000) {
        iterations += 1;
        yield emit("Loop: OPEN still holds entries to expand.", 1);

        // Pop the entry with the smallest key f = g + h.
        let bestIndex = 0;
        for (let i = 1; i < open.length; i += 1) {
            const a = open[i] as Entry;
            const b = open[bestIndex] as Entry;
            if (
                key(a) < key(b) ||
                (key(a) === key(b) &&
                    (a.h < b.h ||
                        (a.h === b.h && (a.node < b.node || (a.node === b.node && a.seq < b.seq)))))
            ) {
                bestIndex = i;
            }
        }
        const entry = open.splice(bestIndex, 1)[0] as Entry;
        current = entry.node;

        if (entry.g > (bestG.get(entry.node) ?? Infinity)) {
            yield emit(`Discard stale entry for ${entry.node} with g = ${entry.g}.`, 2, {
                stale: true,
            });
            continue;
        }

        yield emit(`Pop ${entry.node}: f = g + h = ${entry.g} + ${entry.h} = ${key(entry)}.`, 2, {
            f: key(entry),
            g: entry.g,
        });

        if (entry.node === target) {
            found = true;
            activeEdge = null;
            yield emit(`Reached ${target} with cost ${entry.g} – the goal test succeeds.`, 3);
            break;
        }

        if (entry.pending.length > 0) {
            // Re-expand the deferred children whose key is inside the band.
            const threshold = key(entry) + delta;
            const stillDeferred: Deferred[] = [];
            const released: Deferred[] = [];
            for (const item of entry.pending) {
                if (item.f <= threshold && item.ng < (bestG.get(item.child) ?? Infinity)) {
                    released.push(item);
                } else if (item.f > threshold) {
                    stillDeferred.push(item);
                }
            }
            for (const item of released) {
                bestG.set(item.child, item.ng);
                parent.set(item.child, entry.node);
                open.push({
                    node: item.child,
                    g: item.ng,
                    h: h(item.child),
                    pending: [],
                    seq: seq++,
                });
                activeEdge = [entry.node, item.child];
                yield emit(
                    `Release deferred ${item.child}: f = ${item.f} ≤ ${threshold}, g = ${item.ng}.`,
                    4,
                    { released: item.child },
                );
            }
            deferredCount = Math.max(0, deferredCount - released.length);
            if (stillDeferred.length > 0) {
                const minF = Math.min(...stillDeferred.map((item) => item.f));
                open.push({
                    node: entry.node,
                    g: entry.g,
                    h: minF - entry.g,
                    pending: stillDeferred,
                    seq: seq++,
                });
                if (reinsertFrames < 1) {
                    reinsertFrames += 1;
                    yield emit(
                        `Reinsert ${entry.node} keyed by the smallest deferred f = ${minF}.`,
                        8,
                        { reinserted: entry.node, minDeferred: minF },
                    );
                }
            }
            current = null;
            activeEdge = null;
            continue;
        }

        expanded += 1;
        yield emit(`Expand ${entry.node} fully: generate its children.`, 5);
        const deferred: Deferred[] = [];
        const parentF = key(entry);
        for (const [child, weight] of graph[entry.node] ?? []) {
            const ng = entry.g + weight;
            const nf = ng + h(child);
            activeEdge = [entry.node, child];
            if (nf <= parentF + delta) {
                if (ng < (bestG.get(child) ?? Infinity)) {
                    bestG.set(child, ng);
                    parent.set(child, entry.node);
                    open.push({ node: child, g: ng, h: h(child), pending: [], seq: seq++ });
                    yield emit(
                        `Insert ${child}: f = ${ng} + ${h(child)} = ${nf} ≤ ${parentF} + ${delta}.`,
                        6,
                        { inserted: child, f: nf },
                    );
                } else {
                    yield emit(
                        `Skip ${child}: a cheaper path with g = ${bestG.get(child)} is known.`,
                        6,
                        {
                            skipped: child,
                        },
                    );
                }
            } else {
                deferred.push({ child, ng, f: nf });
                deferredCount += 1;
                yield emit(
                    `Defer ${child}: f = ${nf} > ${parentF} + ${delta}, keep it on the parent.`,
                    7,
                    { deferredChild: child, f: nf },
                );
            }
        }
        if (deferred.length > 0) {
            const minF = Math.min(...deferred.map((item) => item.f));
            open.push({
                node: entry.node,
                g: entry.g,
                h: minF - entry.g,
                pending: deferred,
                seq: seq++,
            });
            if (reinsertFrames < 1) {
                reinsertFrames += 1;
                yield emit(
                    `Reinsert ${entry.node} keyed by the smallest deferred f = ${minF}.`,
                    8,
                    { reinserted: entry.node, minDeferred: minF },
                );
            }
        }
        current = null;
        activeEdge = null;
    }

    const path: string[] = [];
    if (found) {
        let cursor: string | undefined = target;
        while (cursor !== undefined) {
            path.push(cursor);
            cursor = parent.get(cursor);
        }
        path.reverse();
    }
    yield emit(
        found
            ? `Done: path ${path.join(" → ")} costs ${bestG.get(target)}.`
            : `Done: ${target} is unreachable from ${start}.`,
        9,
        { path: path.join("→") },
    );
}

/** The Partial Expansion A* module, registered with the engine. */
const module: AlgorithmModule = {
    id: "partial-expansion-a-star",
    name: "Partial Expansion A*",
    category: "shortest-path",
    complexity: { time: "O(V²)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 1],
                ["C", 4],
            ],
            B: [
                ["C", 1],
                ["D", 5],
            ],
            C: [
                ["D", 2],
                ["E", 6],
            ],
            D: [["E", 1]],
            E: [],
        },
        heuristic: { A: 3, B: 2, C: 1, D: 1, E: 0 },
        start: "A",
        target: "E",
        delta: 0,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "g[start] ← 0; OPEN ← {(start, g = 0, h = h[start], no deferred children)}",
        "while OPEN is not empty",
        "  remove the entry with the smallest key f = g + h",
        "  if entry.node = target: stop and report g",
        "  if entry has deferred children: release those with f ≤ entry.f + δ",
        "  else: for each child c of entry.node with edge weight w",
        "    if g + w + h[c] ≤ f + δ: insert c with g' = g + w",
        "    else: defer c on entry and remember g + w + h[c]",
        "  if any child was deferred: reinsert entry keyed by the smallest deferred f",
        "done: report the path and its cost",
    ],
    education: {
        intuition:
            "A* wastes memory on children that are much worse than their parent. PEA* expands a node only partially: children inside a band around the parent's f are queued now, the rest are parked on the parent, and the parent goes back into OPEN keyed by the cheapest parked child. The search still always works on the globally smallest f, so nothing optimal is skipped.",
        invariants: [
            "The minimum key in OPEN is never larger than the true optimal cost while a goal is unreached.",
            "Every generated child is either in OPEN or deferred on exactly one parent entry.",
            "A deferred child is released only when its f is within δ of the entry being processed.",
        ],
        correctness:
            "The popped entry always has the minimum f in OPEN. Deferred children have f at least as large as that key, so parking them cannot hide a cheaper solution. When a child is released its key is recomputed from its best known g, and stale entries are discarded by the bestG check. Because h is admissible, the first time the target is popped its g equals the optimal cost, exactly as in A*.",
        complexityRationale:
            "Each expansion scans OPEN for the minimum, O(V) per pop, and every edge is examined a constant number of times per expansion, giving O(V²) in this teaching implementation. A heap would give O(E log V). Deferred children reuse the parent entry instead of allocating new ones, which is the memory saving PEA* is known for.",
        uses: [
            "Memory-bounded planning in robotics",
            "Game AI where OPEN size is the bottleneck",
            "Large road networks with good distance estimates",
        ],
        references: [
            "Yoshizumi, Miura, and Ishida, A* with Partial Expansion for Large Branching Factor (2000)",
            "Pearl, Heuristics: Intelligent Search Strategies for Computer Problem Solving (1984)",
        ],
        workedExample:
            "From A (h = 3), B has f = 3 and C has f = 5. With δ = 0 only B is inserted; C is deferred and A is reinserted with key 5. Expanding B reaches C with g = 2 and f = 3, so the better route to C is queued. The deferred copy is later released but discarded because its g is worse. The search reaches E with cost 5.",
    },
};

export default module;
