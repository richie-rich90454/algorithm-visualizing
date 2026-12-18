/**
 * hadwiger-number.ts – Exact Hadwiger Number by Set-Partition Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Hadwiger number h(G) is the largest k such that the complete graph K_k
 * is a minor of G. Equivalently, the vertices can be split into k nonempty
 * blocks, each block must induce a connected subgraph, and every two blocks
 * must be joined by at least one edge. Contracting each block then produces a
 * K_k.
 *
 * The module enumerates every set partition of the vertex set (restricted
 * growth strings), checks the two conditions, and keeps the largest feasible
 * block count. It is exact and practical for the small graphs the visualizer
 * handles.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B_n · (V + E)) – B_n is the n-th Bell number
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Blocks are painted with different states so each branch set is visible.
 *   - Edges inside a block are drawn as the PATH; quotient edges are ACTIVE.
 *   - The final frame turns every vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - h(G) equals the size of the largest clique minor, not the largest clique.
 *   - Trees have h = 2, odd cycles have h = 3, and h(K_n) = n.
 *   - h(G) never exceeds the number of vertices.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface HadwigerInput {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["A", "B", "C", "E"],
    E: ["D", "F"],
    F: ["E"],
};

const BLOCK_STATES = ["visited", "active", "comparing", "pivot", "highlight", "sorted"] as const;

const MAX_VERTICES = 10;

/** All restricted growth strings of length n, one per set partition. */
function allPartitions(n: number): number[][] {
    const result: number[][] = [];
    const current = new Array<number>(n).fill(0);
    const recurse = (position: number, maxBlock: number): void => {
        if (position === n) {
            result.push([...current]);
            return;
        }
        for (let block = 0; block <= maxBlock + 1; block += 1) {
            current[position] = block;
            recurse(position + 1, Math.max(maxBlock, block));
        }
    };
    recurse(0, -1);
    return result;
}

/**
 * The Hadwiger number generator.
 *
 * @param input `{ graph }` – an undirected adjacency list.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HadwigerInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adj: number[] = new Array(n).fill(0);
    const pairs = new Map<string, [string, string]>();
    for (const [u, raw] of Object.entries(adjacency)) {
        const i = index.get(u);
        if (i === undefined) {
            continue;
        }
        for (const v of raw) {
            const j = index.get(v);
            if (j === undefined || i === j) {
                continue;
            }
            adj[i] = (adj[i] ?? 0) | (1 << j);
            adj[j] = (adj[j] ?? 0) | (1 << i);
            const key = i < j ? `${i}|${j}` : `${j}|${i}`;
            if (!pairs.has(key)) {
                pairs.set(
                    key,
                    i < j ? [labels[i] ?? "", labels[j] ?? ""] : [labels[j] ?? "", labels[i] ?? ""],
                );
            }
        }
    }

    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges: VisualEdge[] = [...pairs.values()].map(([u, v]) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    let best = Math.min(1, n);
    let step = 0;

    const snap = (
        description: string,
        line: number,
        blockOf: number[],
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => {
        const blockCount = blockOf.length === 0 ? 0 : Math.max(...blockOf) + 1;
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({
                ...node,
                state: final
                    ? "sorted"
                    : (BLOCK_STATES[(blockOf[i] ?? 0) % BLOCK_STATES.length] ?? "idle"),
            })),
            edges: edges.map((edge) => {
                const i = index.get(edge.sourceId.replace(/^node-/, "")) ?? -1;
                const j = index.get(edge.targetId.replace(/^node-/, "")) ?? -1;
                return {
                    ...edge,
                    state: blockOf[i] === blockOf[j] ? ("path" as const) : ("active" as const),
                };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { vertices: n, blocks: blockCount, best, ...extra },
        };
    };

    if (n === 0) {
        yield snap(
            "The graph has no vertices, so the Hadwiger number is 0.",
            5,
            [],
            { hadwiger: 0 },
            true,
        );
        return;
    }

    yield snap("Start with best = 1, since one vertex is always a K_1 minor.", 0, []);

    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact partition search is capped at ${MAX_VERTICES}, so the Hadwiger number is undecided.`,
            1,
            [],
            { best: "undecided", capped: true },
        );
        return;
    }
    for (const partition of allPartitions(n)) {
        const blockOf = partition;
        const blockCount = Math.max(...blockOf) + 1;
        yield snap(`Next partition with ${blockCount} block(s).`, 1, blockOf, {
            partition: [...Array(blockCount)].map((_, b) =>
                labels.filter((_, i) => blockOf[i] === b),
            ),
        });

        let connected = true;
        for (let b = 0; b < blockCount && connected; b += 1) {
            const members = labels.map((_, i) => i).filter((i) => blockOf[i] === b);
            const seen = new Set<number>();
            const stack = members.length > 0 ? [members[0] as number] : [];
            while (stack.length > 0) {
                const v = stack.pop();
                if (v === undefined || seen.has(v)) {
                    continue;
                }
                seen.add(v);
                for (let w = 0; w < n; w += 1) {
                    if (blockOf[w] === b && ((adj[v] ?? 0) >> w) & 1 && !seen.has(w)) {
                        stack.push(w);
                    }
                }
            }
            if (seen.size !== members.length) {
                connected = false;
            }
        }
        yield snap(
            connected
                ? "Every block induces a connected subgraph."
                : "Some block is disconnected, so this partition is rejected.",
            2,
            blockOf,
            { connected },
        );
        if (!connected) {
            continue;
        }

        const quotient: number[][] = Array.from({ length: blockCount }, () =>
            new Array<number>(blockCount).fill(0),
        );
        for (const [u, v] of Object.entries(adjacency)) {
            const i = index.get(u);
            if (i === undefined) {
                continue;
            }
            for (const neighbor of v) {
                const j = index.get(neighbor);
                if (j === undefined) {
                    continue;
                }
                const a = blockOf[i] ?? 0;
                const b = blockOf[j] ?? 0;
                if (a !== b) {
                    (quotient[a] ?? [])[b] = 1;
                    (quotient[b] ?? [])[a] = 1;
                }
            }
        }
        const complete = quotient.every((row, a) =>
            row.every((value, b) => a === b || value === 1),
        );
        yield snap(
            complete ? "The quotient is a complete graph." : "The quotient is missing an edge.",
            3,
            blockOf,
            { quotientComplete: complete, quotient: quotient.map((row) => row.join("")) },
        );

        if (complete && blockCount > best) {
            best = blockCount;
            yield snap(`New best: ${best} blocks give a K_${best} minor.`, 4, blockOf, {
                best,
            });
        }
    }

    yield snap(`Done – the Hadwiger number is ${best}.`, 5, [], { hadwiger: best }, true);
}

/** The Hadwiger number module, registered with the engine. */
const module: AlgorithmModule = {
    id: "hadwiger-number",
    name: "Hadwiger Number",
    category: "graph",
    complexity: { time: "O(B_n · (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "best ← 1",
        "for each partition of the vertices into nonempty blocks:",
        "  check that every block induces a connected subgraph",
        "  build the quotient: blocks adjacent when some edge joins them",
        "  if the quotient is complete: best ← max(best, number of blocks)",
        "return best as the Hadwiger number",
    ],
    education: {
        intuition:
            "A clique minor is a set of connected branch sets that all touch each other. Splitting the vertices into blocks and contracting each block turns that picture into an ordinary set partition: the blocks must be connected and their quotient must be complete. Searching all partitions therefore finds the largest clique minor exactly.",
        invariants: [
            "Every partition covers all vertices and has nonempty blocks.",
            "A block is accepted only when a traversal reaches all of its members.",
            "best never decreases and is always realized by some checked partition.",
        ],
        correctness:
            "If a partition has connected blocks and a complete quotient, contracting each block gives a K_k subgraph, so h(G) ≥ k. Conversely, any K_k minor has connected branch sets that are pairwise adjacent, and those branch sets form a partition whose quotient is complete, so the search considers it. Hence the maximum over feasible partitions equals h(G).",
        complexityRationale:
            "There are B_n set partitions of n vertices. For each one the connectivity check and quotient construction cost O(V + E), giving O(B_n · (V + E)) time. The adjacency bitmasks, edge list and partition array use O(V + E) space.",
        uses: [
            "Lower bounds for graph coloring via Hadwiger's conjecture",
            "Measuring minor density in network analysis",
            "Testing graph minor heuristics",
            "Teaching the difference between clique and clique minor",
        ],
        references: [
            'H. Hadwiger, "Über eine Klassifikation der Streckenkomplexe", Vierteljahrsschrift der Naturforschenden Gesellschaft Zürich, 1943',
            'N. Robertson, P. Seymour, and R. Thomas, "Hadwiger\'s conjecture for K_6-free graphs", Combinatorica, 1993',
            "D. B. West, Introduction to Graph Theory, Prentice Hall, 2001",
        ],
        workedExample:
            "For the complete graph K_4 the single-block-per-vertex partition has a complete quotient and gives 4. For a tree with at least two vertices, no partition gives a complete quotient on three blocks, because that would contain a cycle, so the answer is 2. An odd cycle has a triangle minor, giving 3.",
    },
};

export default module;
