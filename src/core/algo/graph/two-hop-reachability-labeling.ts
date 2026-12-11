/**
 * two-hop-reachability-labeling.ts – Two-Hop Reachability Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A two-hop index answers "can u reach v?" by intersecting a small set of
 * labels: u keeps a set of hubs it can reach, v keeps a set of hubs that can
 * reach it, and u reaches v exactly when the two sets share a hub. This module
 * computes reachability from every vertex, then builds the index with a greedy
 * set cover: the hub that covers the most still-uncovered reachable pairs is
 * added next, its labels are recorded on all ancestors and descendants, and
 * the covered pairs are removed. Because the pair (u, v) is always covered by
 * the hub v, the greedy loop always makes progress.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) – V searches plus greedy coverage over O(V^2) pairs
 *   Space: O(V^2) for the reachability relation and the labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The hub chosen in the current round is YELLOW (comparing).
 *   - Hubs already added to the index are ORANGE (sorted).
 *   - Vertices not yet involved are IDLE (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every label is a genuine ancestor or descendant of its owner.
 *   - The query out(u) ∩ in(v) ≠ ∅ is exact, never a false positive.
 *   - The number of hubs is at most the number of vertices.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B"],
    B: ["C", "D"],
    C: ["B", "D"],
    D: ["E"],
    E: [],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const reach = new Map<string, Set<string>>();
    for (const start of labels) {
        const seen = new Set<string>([start]);
        const stack = [start];
        while (stack.length > 0) {
            const current = stack.pop() as string;
            for (const raw of adjacency[current] ?? []) {
                const next = String(raw);
                if (seen.has(next)) continue;
                seen.add(next);
                stack.push(next);
            }
        }
        reach.set(start, seen);
    }

    const pairs: Array<[string, string]> = [];
    for (const u of labels) {
        for (const v of labels) {
            if (reach.get(u)?.has(v)) pairs.push([u, v]);
        }
    }
    const uncovered = new Set(pairs.map(([u, v]) => `${u}|${v}`));
    const out = new Map<string, Set<string>>(labels.map((vertex) => [vertex, new Set<string>()]));
    const incoming = new Map<string, Set<string>>(
        labels.map((vertex) => [vertex, new Set<string>()]),
    );
    const hops: string[] = [];

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        highlight: string[] = [],
    ): VisualFrame => {
        for (const node of nodes) {
            if (highlight.includes(node.label)) node.state = "comparing";
            else if (hops.includes(node.label)) node.state = "sorted";
            else node.state = "unvisited";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: makeGraphEdges(adjacency).map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    yield snap("Compute reachability with a search from every vertex.", 0, {
        vertices: labels.length,
    });
    step += 1;

    yield snap(
        `There are ${pairs.length} reachable pairs, including each vertex reaching itself.`,
        1,
        {
            pairs: pairs.length,
        },
    );
    step += 1;

    while (uncovered.size > 0) {
        yield snap(`${uncovered.size} pair(s) still need a hub.`, 2, { remaining: uncovered.size });
        step += 1;

        let best = labels[0];
        let bestCover = -1;
        for (const hub of labels) {
            let cover = 0;
            for (const pair of uncovered) {
                const [u, v] = pair.split("|");
                if (reach.get(u)?.has(hub) && reach.get(hub)?.has(v)) cover += 1;
            }
            if (cover > bestCover) {
                bestCover = cover;
                best = hub;
            }
        }
        yield snap(
            `Counting coverage: ${best} covers ${bestCover} uncovered pair(s).`,
            3,
            {
                hub: best,
                covered: bestCover,
                remaining: uncovered.size,
            },
            [best],
        );
        step += 1;

        yield snap(`Choose ${best} as the next hub.`, 4, { hub: best, covered: bestCover }, [best]);
        step += 1;

        hops.push(best);
        const coveredPairs: string[] = [];
        for (const pair of [...uncovered]) {
            const [u, v] = pair.split("|");
            if (reach.get(u)?.has(best) && reach.get(best)?.has(v)) {
                out.get(u)?.add(best);
                incoming.get(v)?.add(best);
                coveredPairs.push(pair);
            }
        }
        yield snap(
            `Add ${best} to out(u) for its ancestors and to in(v) for its descendants (${coveredPairs.length} pairs).`,
            5,
            { hub: best, labeled: coveredPairs.length },
            [best],
        );
        step += 1;

        for (const pair of coveredPairs) uncovered.delete(pair);
        yield snap(
            `Remove the ${coveredPairs.length} covered pair(s); ${uncovered.size} remain.`,
            6,
            {
                remaining: uncovered.size,
            },
            [best],
        );
        step += 1;
    }

    const outObject: Record<string, string[]> = {};
    const inObject: Record<string, string[]> = {};
    for (const vertex of labels) {
        outObject[vertex] = [...(out.get(vertex) ?? [])].sort();
        inObject[vertex] = [...(incoming.get(vertex) ?? [])].sort();
    }
    for (const node of nodes) node.state = "sorted";
    yield snap(`Done: ${hops.length} hub(s) index all ${pairs.length} reachable pairs.`, 7, {
        hops: [...hops],
        hopCount: hops.length,
        out: outObject,
        in: inObject,
        pairs: pairs.length,
        vertices: labels.length,
    });
}

const module: AlgorithmModule = {
    id: "two-hop-reachability-labeling",
    name: "Two-Hop Reachability Labeling",
    category: "graph",
    complexity: { time: "O(V^4)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the reachability relation with a search from every vertex",
        "put every reachable pair (u, v) in the uncovered set",
        "while the uncovered set is not empty:",
        "count, for each vertex w, the uncovered pairs (u, v) with u → w → v",
        "choose the w with the largest count",
        "add w to out(u) for every ancestor u and to in(v) for every descendant v",
        "remove those pairs from the uncovered set",
        "done: u reaches v exactly when out(u) ∩ in(v) is nonempty",
    ],
    education: {
        intuition:
            "Instead of storing the full reachability matrix, give each vertex a short list of hubs. A vertex u lists hubs it can reach, and a vertex v lists hubs that can reach it. If the lists share a hub w, then u reaches w and w reaches v, so u reaches v. The art is choosing few hubs that still explain every reachable pair, which is exactly a set-cover problem solved greedily.",
        invariants: [
            "Every hub in out(u) is reachable from u, and every hub in in(v) reaches v.",
            "A covered pair has a common hub, so the index never reports a false positive.",
            "After each round the uncovered set shrinks by at least the pairs covered by the chosen hub.",
        ],
        correctness:
            "Soundness follows from transitivity: a shared hub w gives a path u → w → v. Completeness follows because the hub v covers the pair (u, v) whenever u reaches v, so the greedy loop can only stop when every reachable pair has been covered. The greedy choice is a heuristic for the minimum number of hubs, but it does not affect correctness, only the index size.",
        complexityRationale:
            "Each of the V searches costs O(V + E). Building the pair set is O(V^2). Each greedy round scans V hubs against at most O(V^2) uncovered pairs, so a round is O(V^3); a chosen hub has zero uncovered coverage afterwards, so at most V rounds occur, for O(V^4) total. The reachability relation and the labels are O(V^2) space.",
        uses: [
            "Fast reachability queries in directed graphs and road networks",
            "Query planning on large knowledge graphs",
            "Program analysis over call graphs and dataflow graphs",
        ],
        references: [
            "Cohen, Halperin, Kaplan, and Zwick, 'Reachability and Distance Queries via 2-Hop Labels', SIAM Journal on Computing (2003)",
            "Jin, Xiang, Ruan, and Wang, 'Efficiently Answering Reachability Queries on Very Large Directed Graphs', SIGMOD (2008)",
            "Wang, He, Yang, Yu, and Zhou, 'Efficient Reachability Query with Two-Hop Labeling', VLDB Journal (2006)",
        ],
        workedExample:
            "In the graph A→B, B→C, C→B, B→D, D→E, vertex B is a powerful hub: A, B, and C all reach it, and it reaches B, C, D, and E, covering 12 pairs at once. After choosing B, the remaining pairs are handled by D and by the self-pairs of the sources, so three hubs suffice for all 16 reachable pairs.",
    },
};

export default module;
