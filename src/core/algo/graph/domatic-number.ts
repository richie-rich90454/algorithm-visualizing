/**
 * domatic-number.ts - Domatic Number by Exact Partition Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A domatic partition splits the vertices into blocks that are each a
 * dominating set: every vertex is in the block or next to it. The domatic
 * number d(G) is the largest number of blocks in such a partition. The search
 * builds a partition one vertex at a time as a restricted growth string, so
 * blocks appear in a canonical order and no partition is listed twice. At a
 * complete partition every block is tested for domination, and a branch is
 * abandoned as soon as some block can no longer dominate a vertex.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B_n * n^2) worst case, where B_n is the n-th Bell number
 *   Space: O(n) for the partition and the recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being placed is YELLOW (comparing).
 *   - Placed vertices are BLUE (visited).
 *   - A block that survives is GREEN (sorted); a pruned branch is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - d(G) is at most the minimum degree plus one.
 *   - A complete graph K_n has d = n; a star has d = 2.
 *   - The search stops early once the degree bound is reached.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

interface DomaticInput {
    graph?: Adjacency;
}

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

function normalize(source: Adjacency): Adjacency {
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            if (v === u) continue;
            const sv = sets.get(v);
            if (!sv) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

const MAX_VERTICES = 7;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DomaticInput | null) ?? {};
    const adjacency = normalize(task.graph ?? DEFAULT_GRAPH);
    const allLabels = Object.keys(adjacency);
    const labels = allLabels;
    const n = labels.length;
    const nodes = makeGraphNodes(labels);
    const index = new Map(labels.map((label, i) => [label, i]));
    const neighbors = labels.map((label) =>
        (adjacency[label] ?? [])
            .map((other) => index.get(other))
            .filter((v): v is number => v !== undefined),
    );
    const closed = neighbors.map((list, i) => [i, ...list]);
    const upperBound =
        labels.length === 0
            ? 0
            : Math.min(...labels.map((label) => (adjacency[label] ?? []).length)) + 1;

    const blockOf = new Array<number>(n).fill(-1);
    const blocks: number[][] = [];
    let best = 0;
    let bestPartition: number[][] = [];
    let pruned = 0;
    let done = false;
    let step = 0;
    let current = -1;

    const nodeState = (i: number): EntityState => {
        if (i === current) return "comparing";
        if (blockOf[i] < 0) return "unvisited";
        if (done) return "sorted";
        return "visited";
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = nodes.map((node, i) => ({
            ...node,
            label: blockOf[i] >= 0 ? `${node.label}:b${blockOf[i]}` : node.label,
            state: nodeState(i),
            metadata: { ...node.metadata, block: blockOf[i] },
        }));
        const edges: VisualEdge[] = [];
        const seen = new Set<string>();
        for (let u = 0; u < n; u += 1) {
            for (const v of neighbors[u] ?? []) {
                const key = u < v ? `${u}-${v}` : `${v}-${u}`;
                if (seen.has(key)) continue;
                seen.add(key);
                edges.push({
                    id: `edge-${key}`,
                    sourceId: `node-${labels[u]}`,
                    targetId: `node-${labels[v]}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const partitionText = (): string =>
        blocks.map((block, b) => `b${b}{${block.map((v) => labels[v]).join(",")}}`).join(" ");

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        best,
        upperBound,
        blocks: blocks.length,
        pruned,
        partition: partitionText(),
        ...extra,
    });

    yield emit("Read the graph and start an empty partition.", 0, meta());

    if (allLabels.length > MAX_VERTICES) {
        yield emit(
            `Input has ${allLabels.length} vertices; the exact partition search is capped at ${MAX_VERTICES}, so the domatic number is undecided.`,
            0,
            meta({ best: null, capped: true }),
        );
        return;
    }

    const canStillDominate = (v: number): boolean => {
        for (let b = 0; b < blocks.length; b += 1) {
            const members = new Set(blocks[b]);
            for (let u = 0; u < n; u += 1) {
                const dominated = (closed[u] ?? []).some((w) => members.has(w));
                if (dominated) continue;
                let possible = false;
                for (let w = v + 1; w < n; w += 1) {
                    if (w === u || (neighbors[w] ?? []).includes(u)) {
                        possible = true;
                        break;
                    }
                }
                if (!possible) return false;
            }
        }
        return true;
    };

    const search = function* (v: number): Generator<VisualFrame, void, unknown> {
        if (done) return;
        if (v === n) {
            current = -1;
            yield emit(`Partition ${partitionText()} is complete; test every block.`, 4, meta());
            const dominating = blocks.every((block) => {
                const members = new Set(block);
                return (
                    block.length > 0 &&
                    labels.every((_, u) => (closed[u] ?? []).some((w) => members.has(w)))
                );
            });
            if (dominating && blocks.length > best) {
                best = blocks.length;
                bestPartition = blocks.map((block) => [...block]);
                yield emit(
                    `All ${blocks.length} blocks dominate; record best = ${best}.`,
                    5,
                    meta(),
                );
                if (best === upperBound) done = true;
            }
            return;
        }
        current = v;
        for (let b = 0; b <= blocks.length; b += 1) {
            if (b === blocks.length) blocks.push([]);
            blocks[b]!.push(v);
            blockOf[v] = b;
            yield emit(
                `Place ${labels[v]} in block b${b}.`,
                2,
                meta({ vertex: labels[v], block: b }),
            );
            if (!canStillDominate(v)) {
                pruned += 1;
                yield emit(
                    `Block b${b} can no longer dominate; abandon this branch.`,
                    3,
                    meta({ vertex: labels[v], block: b }),
                );
            } else {
                yield* search(v + 1);
            }
            blocks[b]!.pop();
            if (blocks[b]!.length === 0) blocks.pop();
            blockOf[v] = -1;
            if (done) return;
        }
    };

    yield emit("Place vertices one level at a time, opening a block only when needed.", 1, meta());
    if (n > 0) yield* search(0);

    current = -1;
    const finalPartition = bestPartition
        .map((block) => block.map((v) => labels[v]).join(""))
        .join(" | ");
    yield emit(
        `The domatic number is ${best}: ${finalPartition}.`,
        6,
        meta({ best, finalPartition }),
    );
}

const module: AlgorithmModule = {
    id: "domatic-number",
    name: "Domatic Number",
    category: "graph",
    complexity: { time: "O(B_n * n^2)", space: "O(n)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and start an empty partition",
        "build a partition by placing vertices one level at a time",
        "try each block, or open a new one, for the current vertex",
        "if a block can no longer dominate, abandon this branch",
        "when all vertices are placed, test each block for domination",
        "record the block count when every block dominates",
        "return the largest count found",
    ],
    education: {
        intuition:
            "A dominating set is a group of vertices that covers the whole graph through itself and its neighbors. Asking how many of them can coexist means partitioning the vertices so that every block covers the graph. Complete graphs allow one block per vertex, while sparse graphs allow fewer, and the minimum degree gives a hard ceiling.",
        invariants: [
            "Every block is nonempty and blocks are disjoint.",
            "Blocks are numbered in the order they were opened, so each partition appears once.",
            "A pruned branch cannot produce a valid partition because some block has lost its last chance to cover a vertex.",
        ],
        correctness:
            "The search enumerates every set partition exactly once through restricted growth strings. A leaf is accepted only when every block is a dominating set, so every accepted partition is domatic and the maximum over leaves is at most d(G). Conversely, any domatic partition appears as some leaf and is accepted, so the maximum equals d(G). The degree bound d(G) ≤ δ+1 holds because one vertex and its at most δ neighbors cannot meet δ+2 disjoint dominating sets, which makes the early stop safe.",
        complexityRationale:
            "There are B_n set partitions to enumerate, and each leaf and each pruning test scans O(n) vertices against O(n) neighbors, giving O(B_n * n^2) worst-case time. The recursion, the assignment array, and the blocks hold O(n) entries, and frames are not counted in the algorithmic space bound.",
        uses: [
            "Fault-tolerant placement of sensors where each group must cover the region",
            "Analyzing the resilience of communication networks to node failures",
            "Teaching the difference between covering once and covering repeatedly",
        ],
        references: [
            "Cockayne and Hedetniemi, Towards a theory of domination in graphs, Networks 1977",
            "Haynes, Hedetniemi, and Slater, Fundamentals of Domination in Graphs, Chapter 1",
        ],
        workedExample:
            "On the 6-cycle A-B-C-D-E-F-A, the blocks {A,D}, {B,E}, and {C,F} each dominate: A covers A, B, F and D covers C, D, E, and similarly for the others. Since every dominating set has at least two vertices, four blocks would need eight vertices, so the domatic number is exactly 3.",
    },
};

export default module;
