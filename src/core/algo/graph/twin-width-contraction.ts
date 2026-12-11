/**
 * twin-width-contraction.ts – Twin-Width by a Contraction Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Twin-width measures how far a graph is from being assembled by merging pairs
 * of vertices. Start with every edge black. At each step contract two vertices:
 * a neighbor that was adjacent to exactly one of them becomes a "red" edge,
 * because its relation to the merged block is now ambiguous. The red degree of
 * a block counts its red edges, and the twin-width of a sequence is the largest
 * red degree that ever appears. The twin-width of the graph is the minimum of
 * that maximum over all contraction sequences.
 *
 * This module builds a deterministic greedy sequence: it contracts the pair
 * whose neighborhoods differ least, then records the red degrees that result.
 * The greedy value is an upper bound on the true twin-width.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^4) – O(V^3) per merge for choosing and updating, V merges
 *   Space: O(V^2) for the trigraph adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being contracted is YELLOW (comparing).
 *   - The merged block is ORANGE (active); finished vertices are BLUE (visited).
 *   - Red edges, the ones that bound the twin-width, are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Complete and empty graphs have twin-width 0: no red edge ever appears.
 *   - A contraction sequence for n vertices has exactly n − 1 merges.
 *   - The reported value is always at least the exact twin-width.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C", "D"],
    C: ["A", "B", "E"],
    D: ["B", "E"],
    E: ["C", "D", "A"],
};

const keyOf = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const state = new Map<string, number>();
    const blocks = new Map<string, string[]>(vertices.map((vertex) => [vertex, [vertex]]));
    const active = [...vertices];
    const sequence: Array<[string, string]> = [];
    const redHistory: number[] = [];
    let maxRed = 0;

    const get = (a: string, b: string): number => state.get(keyOf(a, b)) ?? 0;
    const put = (a: string, b: string, value: number): void => {
        state.set(keyOf(a, b), value);
    };
    for (const [source, neighbors] of Object.entries(adjacency)) {
        for (const raw of neighbors) {
            const target = String(raw);
            if (source < target && byId.has(`node-${target}`)) put(source, target, 1);
        }
    }

    const redDegrees = (): Map<string, number> => {
        const result = new Map<string, number>();
        for (const vertex of active) {
            let red = 0;
            for (const other of active) {
                if (other !== vertex && get(vertex, other) === 2) red += 1;
            }
            result.set(vertex, red);
        }
        return result;
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
        highlight: string[] = [],
        merged: string[] = [],
    ): VisualFrame => {
        const reds = redDegrees();
        const edges: VisualEdge[] = [];
        for (let i = 0; i < active.length; i += 1) {
            for (let j = i + 1; j < active.length; j += 1) {
                const a = active[i];
                const b = active[j];
                const relation = get(a, b);
                if (relation === 0) continue;
                edges.push({
                    id: `edge-${a}-${b}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: relation === 2 ? "red" : "",
                    state: relation === 2 ? "error" : "idle",
                    directed: false,
                });
            }
        }
        for (const node of nodes) {
            const label = node.label;
            const isActive = active.includes(label);
            node.state = !isActive
                ? "visited"
                : merged.includes(label)
                  ? "active"
                  : highlight.includes(label)
                    ? "comparing"
                    : "unvisited";
            node.metadata = {
                block: (blocks.get(label) ?? [label]).join(","),
                redDegree: reds.get(label) ?? 0,
            };
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node, metadata: { ...node.metadata } })),
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { active: active.length, maxRedDegree: maxRed, ...extra },
        };
    };

    yield snap("Start the trigraph: every edge is black and no pair is red.", 0);
    step += 1;

    while (active.length > 1) {
        yield snap(`${active.length} blocks remain; another contraction is needed.`, 1);
        step += 1;

        let bestU = active[0];
        let bestV = active[1];
        let bestDiff = Number.POSITIVE_INFINITY;
        for (let i = 0; i < active.length; i += 1) {
            for (let j = i + 1; j < active.length; j += 1) {
                const u = active[i];
                const v = active[j];
                let diff = 0;
                for (const w of active) {
                    if (w === u || w === v) continue;
                    if (get(u, w) !== get(v, w)) diff += 1;
                }
                if (diff < bestDiff) {
                    bestDiff = diff;
                    bestU = u;
                    bestV = v;
                }
            }
        }

        const uNode = byId.get(`node-${bestU}`);
        const vNode = byId.get(`node-${bestV}`);
        if (uNode) uNode.state = "comparing";
        if (vNode) vNode.state = "comparing";
        yield snap(
            `Contract ${bestV} into ${bestU}: their neighborhoods differ at ${bestDiff} vertices.`,
            2,
            {},
            [bestU, bestV],
        );
        step += 1;

        for (const w of active) {
            if (w === bestU || w === bestV) continue;
            const left = get(bestU, w);
            const right = get(bestV, w);
            put(bestU, w, left === right ? left : 2);
        }
        for (const w of active) {
            if (w === bestV) continue;
            state.delete(keyOf(bestV, w));
        }
        blocks.set(bestU, [...(blocks.get(bestU) ?? []), ...(blocks.get(bestV) ?? [])].sort());
        blocks.delete(bestV);
        active.splice(active.indexOf(bestV), 1);
        yield snap(`Merge the two blocks; differing adjacencies turn red.`, 3, {}, [], [bestU]);
        step += 1;

        const reds = redDegrees();
        const localMax = Math.max(0, ...active.map((vertex) => reds.get(vertex) ?? 0));
        maxRed = Math.max(maxRed, localMax);
        sequence.push([bestU, bestV]);
        redHistory.push(localMax);
        yield snap(`Recompute red degrees; the largest is ${localMax}.`, 4, {}, [], [bestU]);
        step += 1;
        yield snap(`Record the maximum red degree so far: ${maxRed}.`, 5, {}, [], [bestU]);
        step += 1;
    }

    for (const node of nodes) node.state = active.includes(node.label) ? "sorted" : "visited";
    yield snap(`Done: the greedy sequence has twin-width ${maxRed}.`, 6, {
        twinWidth: maxRed,
        sequence: sequence.map((pair) => [...pair]),
        redDegrees: [...redHistory],
    });
}

const module: AlgorithmModule = {
    id: "twin-width-contraction",
    name: "Twin-Width Contraction",
    category: "graph",
    complexity: { time: "O(V^4)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start the trigraph: every edge black, no red pairs",
        "while more than one vertex remains:",
        "choose a pair of vertices to contract",
        "merge them: an adjacency that differs becomes red",
        "update the red degree of every affected vertex",
        "record the maximum red degree so far",
        "done: twin-width is the largest red degree in the sequence",
    ],
    education: {
        intuition:
            "Think of building the graph by repeatedly gluing two blocks together. Whenever a neighbor was connected to one block but not the other, the merged block's relation to that neighbor becomes uncertain, and we paint that edge red. A sequence that keeps the number of red edges per block small witnesses a small twin-width, which makes the graph structurally simple.",
        invariants: [
            "Blocks form a partition of the original vertices, and every pair of blocks has exactly one trigraph state: black, white, or red.",
            "A red edge means the original adjacency between the two blocks is mixed, so some cross pair is an edge and some is not.",
            "The maximum red degree is nondecreasing as the sequence is recorded.",
        ],
        correctness:
            "A contraction sequence is valid exactly when each merge replaces the two states from the merged blocks by red whenever they disagree and keeps the common state otherwise. The twin-width of the sequence is the maximum red degree over all intermediate trigraphs, and the twin-width of the graph is the minimum over all sequences. The greedy sequence is one valid sequence, so its maximum is an upper bound; the brute-force search in the tests enumerates every sequence on small graphs to witness the true minimum.",
        complexityRationale:
            "Choosing a pair costs O(V^2) pairs times O(V) neighbors, and updating the trigraph after a merge costs O(V^2). With V − 1 merges the total is O(V^4) time. The trigraph stores O(V^2) states and the frames copy O(V + E) entities.",
        uses: [
            "Fixed-parameter algorithms parameterized by twin-width",
            "Structural graph theory and model theory of sparse and dense graphs",
            "Measuring how close a network is to a cograph-like hierarchical structure",
        ],
        references: [
            "Bonnet, Kim, Thomassé, and Watrigant, 'Twin-width I: Tractable FO Model Checking', Journal of the ACM (2022)",
            "Bonnet, Kim, Reinald, Thomassé, and Watrigant, 'Twin-width and generalized coloring numbers', Discrete Mathematics (2022)",
            "Balabán and Hliněný, 'Twin-width is linear in the poset width', IPEC (2021)",
        ],
        workedExample:
            "A 5-cycle has no twins, so the first merge creates at most two red edges. Continuing greedily leaves a maximum red degree of 2, which is optimal for C5. On a complete graph every pair of blocks is uniformly adjacent, so no edge ever turns red and the twin-width is 0.",
    },
};

export default module;
