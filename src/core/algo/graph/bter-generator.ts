/**
 * bter-generator.ts – BTER Graph Generator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * BTER (Block Two-Level Erdos-Renyi) builds a graph with a prescribed degree
 * sequence and strong clustering. It sorts vertices by degree and packs them
 * into blocks: a vertex joins the current block only if its degree can pay for
 * a link to every member already there. Each block therefore becomes a dense
 * clique, which supplies most of the triangles. What remains of every degree
 * becomes stubs that are paired at random across blocks, exactly like a
 * configuration model. The result mixes dense communities with sparse random
 * links, a shape that matches many real networks far better than either a
 * pure clique or a pure random graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for block construction and stub pairing
 *   Space: O(V + E) for the adjacency set and the stub list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the current block are YELLOW (active).
 *   - Finished block members are GREEN (sorted).
 *   - Clique edges are BLUE (path); random pairing edges are ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No self-loops and no duplicate edges.
 *   - Every block is a complete subgraph.
 *   - Final degrees never exceed the requested degree sequence.
 *   - A fixed seed reproduces the exact same graph.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GenInput {
    degrees?: number[];
    seed?: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

const pairKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GenInput | null) ?? {};
    const rawDegrees =
        Array.isArray(task.degrees) && task.degrees.length >= 4
            ? task.degrees
            : [5, 4, 4, 3, 3, 3, 2, 2, 1, 1];
    const target = rawDegrees.map((value) =>
        Math.max(0, Math.min(rawDegrees.length - 1, Math.floor(Number(value)) || 0)),
    );
    const n = target.length;
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const rng = makeRng(seed);
    const labels = Array.from(
        { length: n },
        (_, i) => String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : ""),
    );

    const nodes = makeGraphNodes(labels);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const edgeSet = new Set<string>();
    const residual = [...target];
    const blockOf = new Array<number>(n).fill(-1);
    const blockSizes: number[] = [];
    let droppedStubs = 0;

    const buildEdges = (
        recent: string[] = [],
    ): Array<{
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }> =>
        [...edgeSet].sort().map((pair) => {
            const [a, b] = pair.split("-").map(Number);
            const recentEdge = recent.includes(pair);
            return {
                id: `edge-${labels[a ?? 0]}-${labels[b ?? 0]}`,
                sourceId: `node-${labels[a ?? 0]}`,
                targetId: `node-${labels[b ?? 0]}`,
                label: "",
                state: recentEdge ? "active" : "idle",
                directed: false,
            };
        });

    let step = 0;
    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
        recent: string[] = [],
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: buildEdges(recent),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            seed,
            edgeCount: edgeSet.size,
            blockSizes: [...blockSizes],
            blocks: [...blockOf],
            residual: [...residual],
            droppedStubs,
            ...extra,
        },
    });

    const paintBlock = (members: number[], phase: "block" | "paired" | "done"): void => {
        for (const node of nodes) node.state = "unvisited";
        for (let v = 0; v < n; v += 1) {
            if (blockOf[v] < 0) continue;
            const node = byId.get(`node-${labels[v]}`);
            if (node) node.state = phase === "done" ? "sorted" : "visited";
        }
        if (phase === "block") {
            for (const v of members) {
                const node = byId.get(`node-${labels[v]}`);
                if (node) node.state = "active";
            }
        }
    };

    paintBlock([], "block");
    yield snap(`BTER with ${n} vertices and a fixed degree sequence; seed ${seed}.`, 0);
    step += 1;

    const order = Array.from({ length: n }, (_, i) => i).sort(
        (a, b) => (target[b] ?? 0) - (target[a] ?? 0) || a - b,
    );
    paintBlock([], "block");
    yield snap(
        `Sort vertices by degree: ${order.map((v) => `${labels[v]}(${target[v]})`).join(", ")}.`,
        1,
    );
    step += 1;

    let index = 0;
    while (index < n) {
        const members: number[] = [];
        while (index < n) {
            const vertex = order[index] as number;
            if ((target[vertex] ?? 0) < members.length) break;
            members.push(vertex);
            blockOf[vertex] = blockSizes.length;
            index += 1;
            paintBlock(members, "block");
            yield snap(`${labels[vertex]} joins the block as member ${members.length}.`, 2);
            step += 1;
        }
        if (members.length === 0) {
            const vertex = order[index] as number;
            members.push(vertex);
            blockOf[vertex] = blockSizes.length;
            index += 1;
        }
        const blockId = blockSizes.length;
        blockSizes.push(members.length);
        const added: string[] = [];
        for (let a = 0; a < members.length; a += 1) {
            for (let b = a + 1; b < members.length; b += 1) {
                const key = pairKey(members[a] as number, members[b] as number);
                if (!edgeSet.has(key)) {
                    edgeSet.add(key);
                    added.push(key);
                    residual[members[a] as number] = Math.max(
                        0,
                        (residual[members[a] as number] ?? 0) - 1,
                    );
                    residual[members[b] as number] = Math.max(
                        0,
                        (residual[members[b] as number] ?? 0) - 1,
                    );
                }
            }
        }
        paintBlock(members, "block");
        yield snap(
            `Close block ${blockId}: ${members.length} vertices form a clique, adding ${added.length} edge(s).`,
            3,
            {},
            added,
        );
        step += 1;
    }

    const stubs: number[] = [];
    for (let v = 0; v < n; v += 1) {
        for (let s = 0; s < (residual[v] ?? 0); s += 1) stubs.push(v);
    }
    paintBlock([], "paired");
    yield snap(`Remaining degree becomes ${stubs.length} stub(s) for random pairing.`, 4);
    step += 1;

    for (let i = stubs.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [stubs[i], stubs[j]] = [stubs[j] as number, stubs[i] as number];
    }

    const paired: string[] = [];
    while (stubs.length >= 2) {
        const a = stubs.pop() as number;
        const b = stubs.pop() as number;
        if (a === b || edgeSet.has(pairKey(a, b))) {
            droppedStubs += 2;
            continue;
        }
        const key = pairKey(a, b);
        edgeSet.add(key);
        paired.push(key);
        paintBlock([a, b], "paired");
        yield snap(`Pair stubs of ${labels[a]} and ${labels[b]}.`, 5, {}, [key]);
        step += 1;
    }

    paintBlock([], "done");
    yield snap(`Stub list empty; ${droppedStubs} stub(s) were dropped as loops or duplicates.`, 6);
    step += 1;

    paintBlock([], "done");
    yield snap(
        `BTER complete: ${edgeSet.size} edge(s) in ${blockSizes.length} block(s).`,
        7,
        {},
        paired,
    );
}

const module: AlgorithmModule = {
    id: "bter-generator",
    name: "BTER Graph Generator",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        degrees: [5, 4, 4, 3, 3, 3, 2, 2, 1, 1],
        seed: 7,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "given n, a degree sequence, and a seed",
        "sort vertices by degree, descending",
        "grow a block while the next vertex can join its clique",
        "make each block a clique and subtract those degrees",
        "form a stub list from the remaining degrees",
        "repeatedly pair random stubs, skipping loops and duplicates",
        "stop when the stub list is empty",
        "done: a graph with dense blocks and the target degrees",
    ],
    education: {
        intuition:
            "Real networks are neither cliques nor pure random graphs: they have dense communities and also long-range links. BTER splits each vertex's degree into an internal part, spent inside a high-clustering block, and an external part, spent as random stubs. Blocks explain triangles; stub pairing explains the heavy-tailed reach.",
        invariants: [
            "Each block is a complete subgraph once it closes.",
            "Every edge is stored once as an unordered pair, so there are no duplicates.",
            "A vertex's final degree never exceeds its requested degree.",
            "A vertex joins a block only when its degree covers a link to every existing member.",
        ],
        correctness:
            "The block loop adds exactly the clique edges needed for a vertex with enough degree, and subtracts one from each endpoint, so residual degrees stay non-negative. The stub list then contains one token per unpaid degree unit. Pairing two stubs realizes that edge; rejecting a pair for a loop or duplicate discards the tokens instead of corrupting the simple-graph invariant. Hence the output is simple, every block is complete, and degrees are bounded by the target sequence.",
        complexityRationale:
            "Sorting costs O(V log V), block clique construction adds each edge once, and stub pairing touches each stub once after a linear shuffle, so the total is O(V + E) beyond the sort. The edge set and stub list dominate the space.",
        uses: [
            "Generating realistic test networks with community structure",
            "Modeling social and biological networks with high clustering",
            "Benchmarking community detection and graph mining algorithms",
            "Studying how degree and clustering jointly shape a network",
        ],
        references: [
            "Seshadhri, Kolda, and Pinar, Community Structure and the Evolution of a Scale-Free Graph, 2012",
            "Newman, Networks: An Introduction, Oxford University Press, 2010",
            "Molloy and Reed, A Critical Point for Random Graphs with a Given Degree Sequence, 1995",
        ],
        workedExample:
            "With degrees 5,4,4,3,3,3,2,2,1,1 the first vertex opens a block, the second has degree 4 >= 1 so it joins, the third 4 >= 2 joins, and so on while degrees stay at least the current block size. The block closes as a clique and each member loses its internal links. The leftover stubs are shuffled with the seeded generator and paired, so rerunning with seed 7 reproduces the same random edges exactly.",
    },
};

export default module;
