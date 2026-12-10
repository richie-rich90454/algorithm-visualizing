/**
 * loop-nesting-tree.ts - Loop Nesting Tree of a Control-Flow Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Compilers need to know which loops contain which others. A back edge u -> v
 * exists when v dominates u, and its natural loop is v plus every block that
 * reaches u without passing through v. Grouping back edges by header and
 * nesting each loop inside the smallest loop that contains its header yields
 * the loop nesting forest, the structure behind loop optimizations and
 * register allocation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 + V * E) for the dominator fixpoint plus loop walks
 *   Space: O(V^2) for the dominator sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Back edges are RED (error); loop bodies are ORANGE (comparing).
 *   - Loop headers turn GREEN (sorted).
 *   - The final frame shows the nesting forest with CYAN edges (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    nodes?: string[];
    edges?: Array<[string, string]>;
    entry?: string;
}

const DEFAULT_NODES = ["A", "B", "C", "D", "E", "F", "G", "H"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "D"],
    ["E", "F"],
    ["F", "G"],
    ["G", "F"],
    ["G", "C"],
    ["C", "H"],
];

function sameSet(a: Set<number>, b: Set<number>): boolean {
    if (a.size !== b.size) return false;
    for (const x of a) if (!b.has(x)) return false;
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawEdges = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const labels =
        Array.isArray(task.nodes) && task.nodes.length > 0
            ? task.nodes
            : [...new Set(rawEdges.flatMap(([a, b]) => [a, b]))];
    const n = labels.length;
    if (n === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "Empty graph - no control-flow blocks to analyze.",
            codeLineNumber: 0,
            layout: "graph",
            meta: { loops: 0 },
        };
        return;
    }
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    const edgePairs: Array<[number, number]> = [];
    rawEdges.forEach(([a, b]) => {
        const ia = indexOf.get(a);
        const ib = indexOf.get(b);
        if (ia === undefined || ib === undefined) return;
        edgePairs.push([ia, ib]);
    });
    const entry =
        task.entry && indexOf.has(task.entry) ? (indexOf.get(task.entry) as number) : 0;

    const outAdj: number[][] = Array.from({ length: n }, () => []);
    const inAdj: number[][] = Array.from({ length: n }, () => []);
    for (const [a, b] of edgePairs) {
        outAdj[a]?.push(b);
        inAdj[b]?.push(a);
    }

    // Reachability from the entry block.
    const reachable = new Set<number>([entry]);
    const queue = [entry];
    for (let head = 0; head < queue.length; head += 1) {
        for (const next of outAdj[queue[head] as number] ?? []) {
            if (!reachable.has(next)) {
                reachable.add(next);
                queue.push(next);
            }
        }
    }
    const reachableOrder = [...reachable].sort((a, b) => a - b);

    // Dominators by the standard iterative intersection.
    const dom: Array<Set<number>> = Array.from({ length: n }, (_, v) =>
        v === entry ? new Set([entry]) : new Set(reachableOrder),
    );
    let changed = true;
    let rounds = 0;
    while (changed) {
        changed = false;
        rounds += 1;
        for (const v of reachableOrder) {
            if (v === entry) continue;
            const preds = (inAdj[v] ?? []).filter((p) => reachable.has(p));
            let next: Set<number> | null = null;
            for (const p of preds) {
                const reachable: Set<number> = dom[p] ?? new Set<number>();
                if (next === null) next = new Set(reachable);
                else {
                    const previous: Set<number> = next;
                    next = new Set([...previous].filter((x) => reachable.has(x)));
                }
            }
            const updated = new Set(next ?? []);
            updated.add(v);
            if (!sameSet(updated, dom[v] as Set<number>)) {
                dom[v] = updated;
                changed = true;
            }
        }
    }

    const nodeState = new Map<string, EntityState>();
    const edgeState = new Map<number, EntityState>();
    const nodeLabel = new Map<string, string>(labels.map((label) => [label, label]));
    let step = 0;

    const cfgFrame = (description: string, codeLineNumber: number): VisualFrame => {
        const entities: VisualEntity[] = labels.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label: nodeLabel.get(label) ?? label,
            value: label,
            state: nodeState.get(label) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label },
        }));
        const edges: VisualEdge[] = edgePairs.map(([a, b], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${labels[a]}`,
            targetId: `node-${labels[b]}`,
            label: "",
            state: edgeState.get(index) ?? "idle",
            directed: true,
        }));
        const stepNumber = step;
        step += 1;
        return {
            stepNumber,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                rounds,
                reachable: reachable.size,
                loops: 0,
            },
        };
    };

    yield cfgFrame(
        `Control-flow graph with ${n} blocks and ${edgePairs.length} edge(s); entry is ${labels[entry]}.`,
        0,
    );

    for (const label of labels) nodeState.set(label, "unvisited");
    for (const v of reachableOrder) {
        nodeLabel.set(labels[v] as string, `${labels[v]} d=${(dom[v] as Set<number>).size}`);
        nodeState.set(labels[v] as string, "comparing");
    }
    yield cfgFrame(
        `Dominators converged after ${rounds} round(s); each block shows the size of its dominator set.`,
        1,
    );

    const backEdges: Array<[number, number]> = [];
    edgePairs.forEach(([u, v], index) => {
        if ((dom[u] ?? new Set()).has(v)) {
            backEdges.push([u, v]);
            edgeState.set(index, "error");
        }
    });
    for (const [, header] of backEdges) nodeState.set(labels[header] as string, "highlight");
    yield cfgFrame(
        backEdges.length > 0
            ? `Back edges found: ${backEdges.map(([u, v]) => `${labels[u]}→${labels[v]}`).join(", ")}.`
            : "No back edge exists, so the control-flow graph has no loop.",
        2,
    );

    // Natural loop of every back edge.
    const naturalLoop = (tail: number, header: number): Set<number> => {
        const body = new Set<number>([header]);
        const stack = [tail];
        while (stack.length > 0) {
            const x = stack.pop() as number;
            if (body.has(x)) continue;
            body.add(x);
            for (const p of inAdj[x] ?? []) {
                if (!body.has(p)) stack.push(p);
            }
        }
        return body;
    };

    const loopByHeader = new Map<number, Set<number>>();
    for (const [tail, header] of backEdges) {
        const body = naturalLoop(tail, header);
        for (const block of body) nodeState.set(labels[block] as string, "comparing");
        yield cfgFrame(
            `Natural loop of ${labels[header]} via ${labels[tail]}→${labels[header]}: {${[...body].sort((a, b) => a - b).map((i) => labels[i]).join(", ")}}.`,
            3,
        );
        const existing = loopByHeader.get(header);
        if (existing) {
            for (const block of body) existing.add(block);
        } else {
            loopByHeader.set(header, new Set(body));
        }
    }

    const loopHeaders = [...loopByHeader.keys()].sort((a, b) => a - b);
    for (const header of loopHeaders) {
        nodeState.set(labels[header] as string, "sorted");
        nodeLabel.set(labels[header] as string, `${labels[header]} loop`);
    }
    yield cfgFrame(
        `Merged loops by header: ${loopHeaders.map((h) => `${labels[h]} (size ${loopByHeader.get(h)?.size})`).join(", ") || "none"}.`,
        4,
    );

    const parentOf = new Map<number, number>();
    for (const header of loopHeaders) {
        const body = loopByHeader.get(header) as Set<number>;
        let parent = -1;
        let bestSize = Infinity;
        for (const other of loopHeaders) {
            if (other === header) continue;
            const otherBody = loopByHeader.get(other) as Set<number>;
            if (otherBody.has(header) && otherBody.size < bestSize) {
                bestSize = otherBody.size;
                parent = other;
            }
        }
        parentOf.set(header, parent);
    }
    yield cfgFrame(
        `Nesting: ${loopHeaders.map((h) => `${labels[h]} inside ${parentOf.get(h) === -1 ? "entry" : labels[parentOf.get(h) as number]}`).join(", ") || "none"}.`,
        5,
    );

    // Final frame: the loop nesting forest.
    const depth = (header: number): number => {
        let d = 0;
        let cursor = parentOf.get(header) ?? -1;
        while (cursor !== -1 && d <= loopHeaders.length) {
            d += 1;
            cursor = parentOf.get(cursor) ?? -1;
        }
        return d;
    };
    const treeEntities: VisualEntity[] = [
        {
            id: "loop-root",
            type: "node" as const,
            label: `entry ${labels[entry]}`,
            value: "root",
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: "root", parentId: "none" },
        },
        ...loopHeaders.map((header) => {
            const parent = parentOf.get(header) ?? -1;
            return {
                id: `loop-${labels[header]}`,
                type: "node" as const,
                label: `${labels[header]} depth ${depth(header)}`,
                value: labels[header] as string,
                state: "path" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    label: labels[header] as string,
                    parentId: parent === -1 ? "loop-root" : `loop-${labels[parent]}`,
                    size: (loopByHeader.get(header) as Set<number>).size,
                },
            };
        }),
    ];
    const treeEdges: VisualEdge[] = loopHeaders.map((header) => {
        const parent = parentOf.get(header) ?? -1;
        return {
            id: `nest-${labels[header]}`,
            sourceId: parent === -1 ? "loop-root" : `loop-${labels[parent]}`,
            targetId: `loop-${labels[header]}`,
            label: "",
            state: "path",
            directed: true,
        };
    });
    const stepNumber = step;
    step += 1;
    yield {
        stepNumber,
        entities: treeEntities,
        edges: treeEdges,
        description: `Done: loop nesting forest with ${loopHeaders.length} loop(s) rooted at the entry block.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: {
            loops: loopHeaders.map(
                (h) => `${labels[h]}:[${[...(loopByHeader.get(h) as Set<number>)].sort((a, b) => a - b).map((i) => labels[i]).join(",")}]`,
            ),
            parents: loopHeaders.map(
                (h) => `${labels[h]}<-${parentOf.get(h) === -1 ? "root" : labels[parentOf.get(h) as number]}`,
            ),
            backEdges: backEdges.map(([u, v]) => `${labels[u]}->${labels[v]}`),
            dominators: Object.fromEntries(
                reachableOrder.map((v) => [
                    labels[v] as string,
                    [...(dom[v] as Set<number>)].sort((a, b) => a - b).map((i) => labels[i] as string),
                ]),
            ),
        },
    };
}

const module: AlgorithmModule = {
    id: "loop-nesting-tree",
    name: "Loop Nesting Tree",
    category: "data-structures",
    complexity: { time: "O(V^2 + V*E)", space: "O(V^2)" },
    defaultInput: { nodes: DEFAULT_NODES, edges: DEFAULT_EDGES, entry: "A" },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the control-flow graph and an entry block",
        "compute dominators of every reachable block",
        "an edge u→v is a back edge when v dominates u",
        "the natural loop of v is v plus blocks reaching u without v",
        "merge back edges that share the same header",
        "nest each loop inside the smallest loop containing its header",
        "done: the loops form a forest rooted at the entry",
    ],
    education: {
        intuition:
            "A loop in a control-flow graph is a region you can jump back into. The jump is a back edge from a block to one of its dominators, and the loop body is everything that can reach the jump source without leaving through the header. Once every back edge has a body, loops with the same header merge, and containment tells you which loop sits inside which.",
        invariants: [
            "The header of a loop dominates every block in its body.",
            "Every block in a body can reach the header using only body blocks.",
            "Two natural loops are either disjoint or one contains the other in a reducible graph.",
        ],
        correctness:
            "A back edge u -> v means every path to u passes v, so v is a legal loop header and the reverse search from u without v finds exactly the blocks on some cycle back to v. Merging by header unions loops that share the same entry, and the smallest containing loop is the immediate parent because containment is transitive and proper. The resulting forest therefore records exactly the nesting of the natural loops.",
        complexityRationale:
            "The dominator sets start with at most V elements each and are intersected until a fixpoint, at most V iterations of O(V * E) work, so O(V^2 + V * E) for the sizes used here. The sets themselves need O(V^2) space, and each natural-loop walk is linear in the edges it visits.",
        uses: [
            "Loop optimizations such as invariant hoisting and unrolling",
            "Register allocation and instruction scheduling across nested loops",
            "Program analysis and compiler diagnostics",
        ],
        references: [
            "A. V. Aho, R. Sethi, and J. D. Ullman, Compilers: Principles, Techniques, and Tools, 1986",
            "P. Havlak, Nesting of Reducible and Irreducible Loops, 1997",
        ],
        workedExample:
            "In the default graph, E→D is a back edge because D dominates E, so {D, E} is a loop. G→F gives {F, G}, and G→C gives {C, D, E, F, G}. The loop at D lies inside the loop at C, and so does the loop at F, so the forest is C with children D and F.",
    },
};

export default module;
