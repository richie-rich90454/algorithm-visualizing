/**
 * graph-summarization-mdl.ts – MDL Graph Summarization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Summarization compresses a graph into a small summary graph on supernodes
 * plus a list of corrections. Each supernode groups vertices that behave
 * alike, the summary adjacency records whether two groups are mostly linked,
 * and a correction flips the few pairs that disagree with that majority. The
 * description length charges one unit per summary 1 bit, one per correction,
 * and one per supernode. Greedy merging starts from singletons and repeatedly
 * merges the pair of supernodes whose merge lowers the cost the most, stopping
 * when no merge helps. The summary plus corrections reconstruct the original
 * graph exactly, which is the point of the compression.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(merges · m^3 · n) – every round evaluates every merge candidate
 *   Space: O(n^2) for the adjacency matrix and summary structures
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Members of a merged supernode are ORANGE (visited).
 *   - The pair chosen for the next merge is YELLOW (comparing).
 *   - Correction edges are RED (swapped); agreeing edges are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Reconstructing from the summary and corrections yields the input exactly.
 *   - The cost never increases across merges, by construction.
 *   - With one supernode the summary is a single bit plus one correction per
 *     internal edge, so merging is not always worthwhile.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface SummaryInput {
    graph?: Record<string, string[]>;
    maxMerges?: number;
}

interface SummaryState {
    supernodes: number[][];
    memberOf: number[];
    bits: boolean[][];
    corrections: Set<string>;
    ones: number;
    cost: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SummaryInput | null) ?? {};
    const adjacencyInput = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E"],
        E: ["D"],
    };
    const maxMerges = Math.max(1, Math.min(30, Math.floor(Number(task.maxMerges ?? 10)) || 10));
    const labels = [
        ...new Set([...Object.keys(adjacencyInput), ...Object.values(adjacencyInput).flat()]),
    ].sort();
    const n = labels.length;
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    const nodes = makeGraphNodes(labels);
    const adj: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [u, neighbors] of Object.entries(adjacencyInput)) {
        const i = indexOf.get(u);
        if (i === undefined) continue;
        for (const v of neighbors) {
            const j = indexOf.get(v);
            if (j === undefined || i === j) continue;
            adj[i]![j] = true;
            adj[j]![i] = true;
        }
    }
    const original = new Set<string>();
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (adj[u]?.[v]) original.add(`${labels[u]}-${labels[v]}`);
        }
    }

    const evaluate = (supernodes: number[][]): SummaryState => {
        const m = supernodes.length;
        const memberOf = new Array<number>(n).fill(0);
        for (let a = 0; a < m; a += 1) {
            for (const v of supernodes[a] ?? []) memberOf[v] = a;
        }
        const bits: boolean[][] = Array.from({ length: m }, () =>
            new Array<boolean>(m).fill(false),
        );
        const corrections = new Set<string>();
        let ones = 0;
        for (let a = 0; a < m; a += 1) {
            for (let b = a; b < m; b += 1) {
                let total = 0;
                let linked = 0;
                const pairs: Array<[number, number]> = [];
                for (const u of supernodes[a] ?? []) {
                    for (const v of supernodes[b] ?? []) {
                        if (a === b && u >= v) continue;
                        total += 1;
                        if (adj[u]?.[v]) linked += 1;
                        pairs.push([u, v]);
                    }
                }
                if (total === 0) continue;
                const bit = linked * 2 >= total;
                bits[a]![b] = bit;
                bits[b]![a] = bit;
                if (bit) ones += 1;
                for (const [u, v] of pairs) {
                    if (Boolean(adj[u]?.[v]) !== bit) {
                        corrections.add(
                            u < v ? `${labels[u]}-${labels[v]}` : `${labels[v]}-${labels[u]}`,
                        );
                    }
                }
            }
        }
        const cost = ones + corrections.size + m;
        return { supernodes, memberOf, bits, corrections, ones, cost };
    };

    const mergePair = (supernodes: number[][], a: number, b: number): number[][] => {
        const next: number[][] = [];
        for (let i = 0; i < supernodes.length; i += 1) {
            if (i === a)
                next.push(
                    [...(supernodes[a] ?? []), ...(supernodes[b] ?? [])].sort((x, y) => x - y),
                );
            else if (i !== b) next.push([...(supernodes[i] ?? [])]);
        }
        return next;
    };

    let step = 0;
    let state = evaluate(Array.from({ length: n }, (_, i) => [i]));
    const snap = (
        description: string,
        line: number,
        current: SummaryState,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node, i) => ({
            ...node,
            state:
                (current.supernodes[current.memberOf[i] ?? i]?.length ?? 1) > 1
                    ? ("visited" as EntityState)
                    : ("unvisited" as EntityState),
        })),
        edges: [...original].sort().map((pair) => {
            const [a, b] = pair.split("-") as [string, string];
            return {
                id: `edge-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: current.corrections.has(pair) ? "fix" : "",
                state: current.corrections.has(pair)
                    ? ("swapped" as EntityState)
                    : ("active" as EntityState),
                directed: false,
            };
        }),
        description,
        codeLineNumber: line,
        layout: "graph" as const,
        meta: {
            cost: current.cost,
            ones: current.ones,
            corrections: current.corrections.size,
            supernodes: current.supernodes.map((group) => group.map((v) => labels[v]).join(",")),
            summaryRows: current.bits.map((row) => row.map((bit) => (bit ? "1" : "0")).join(",")),
            correctionList: [...current.corrections].sort(),
            ...meta,
        },
    });

    yield snap(
        `Start from ${n} singleton supernodes; the original graph has ${original.size} edges.`,
        0,
        state,
    );
    step += 1;
    yield snap(
        `Initial description length ${state.cost} = ${state.ones} summary bits + ${state.corrections.size} corrections + ${state.supernodes.length} supernodes.`,
        1,
        state,
    );
    step += 1;

    let merges = 0;
    while (merges < maxMerges) {
        yield snap(`Round ${merges + 1}: evaluate every pair of supernodes.`, 2, state);
        step += 1;

        let bestA = -1;
        let bestB = -1;
        let best: SummaryState | null = null;
        for (let a = 0; a < state.supernodes.length; a += 1) {
            for (let b = a + 1; b < state.supernodes.length; b += 1) {
                const candidate = evaluate(mergePair(state.supernodes, a, b));
                if (candidate.cost < (best?.cost ?? state.cost)) {
                    best = candidate;
                    bestA = a;
                    bestB = b;
                }
            }
        }

        if (!best) {
            yield snap("No merge lowers the description length; stop.", 5, state);
            step += 1;
            break;
        }

        const gain = state.cost - best.cost;
        state = best;
        merges += 1;
        yield snap(
            `Merge ${state.supernodes[Math.min(bestA, bestB)]?.map((v) => labels[v]).join(",")}: cost drops by ${gain}.`,
            3,
            state,
            { gain, merged: merges },
        );
        step += 1;
        yield snap(
            `Updated summary: ${state.ones} bit(s), ${state.corrections.size} correction(s), ${state.supernodes.length} supernode(s), cost ${state.cost}.`,
            4,
            state,
        );
        step += 1;
    }

    if (merges >= maxMerges) {
        yield snap("Reached the merge limit; stop.", 5, state, { capped: true });
        step += 1;
    }

    const rebuilt = new Set<string>();
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            const a = state.memberOf[u] ?? 0;
            const b = state.memberOf[v] ?? 0;
            const bit = state.bits[a]?.[b] ?? false;
            const key = `${labels[u]}-${labels[v]}`;
            if (bit !== state.corrections.has(key)) rebuilt.add(key);
        }
    }
    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: ${state.supernodes.length} supernode(s), cost ${state.cost}, reconstruction matches the input: ${rebuilt.size === original.size && [...rebuilt].every((e) => original.has(e))}.`,
        6,
        state,
        { rebuiltEdges: rebuilt.size, originalEdges: original.size },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Many vertices play the same role: they connect to the same groups. Group them into supernodes, describe which groups are linked, and patch the exceptions. If a group's members mostly agree, the summary is short and a handful of corrections restores every edge exactly. Greedy merging keeps the description length falling until no pair is worth combining.",
        invariants: [
            "The supernodes always partition the vertex set.",
            "Every edge is either represented by a summary bit or listed as a correction.",
            "Summary bits and corrections together rebuild the input exactly.",
        ],
        correctness:
            "For each pair of supernodes the algorithm counts the actual vertex pairs and sets the summary bit by majority. Every pair that disagrees with the bit is stored as a correction. Decoding takes the summary bit for a pair's supernodes and flips it when the pair is a correction, so both agreeing and disagreeing pairs decode to their true adjacency. The greedy loop only replaces the state with a strictly cheaper summary, so the cost is non-increasing.",
        complexityRationale:
            "Evaluating a state scans all vertex pairs inside each pair of supernodes, O(n^2). Each round tries O(m^2) merges, giving O(m^3·n) per round in the worst case, with O(n^2) space for the adjacency and summary matrices.",
        uses: [
            "Compressing large graphs for storage and visualization",
            "Finding groups of structurally equivalent vertices",
            "Producing explainable summaries with explicit exceptions",
        ],
        references: [
            "Navlakha, Rastogi, and Shrivastava, Graph Summarization with Bounded Error, 2008",
            "Rissanen, Modeling by Shortest Data Description, 1978",
        ],
        workedExample:
            "Take the path A–B–C–D. Merging A with B gives the supernode {A,B}; its single internal edge costs one correction, while the summary bit for {A,B}–{C} covers the B–C edge and the bit for {A,B}–{D} is 0. The shorter summary with a few corrections can cost less than four singletons plus three edges.",
    },
    id: "graph-summarization-mdl",
    name: "Graph Summarization (MDL)",
    category: "graph",
    complexity: { time: "O(merges · m^3 · n)", space: "O(n^2)" },
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C", "E"], E: ["D"] },
        maxMerges: 10,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with one supernode per vertex and record the original graph",
        "cost ← summary 1 bits + edge corrections + supernode count",
        "for every pair of supernodes, compute the cost after merging them",
        "merge the pair with the largest cost decrease",
        "update the summary adjacency and the correction lists",
        "repeat until no merge lowers the cost",
        "done: summary graph plus corrections that rebuild the input exactly",
    ],
};

export default module;
