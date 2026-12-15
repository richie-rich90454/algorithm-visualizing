/**
 * resnik-semantic-similarity.ts - Resnik Semantic Similarity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a concept taxonomy, the information content of a concept is the negative
 * log of its probability, estimated from corpus counts that include its
 * descendants:
 *
 *   IC(c) = -log( count(c) / count(root) )
 *
 * Two concepts are as similar as their most informative shared ancestor: the
 * Resnik measure is
 *
 *   sim(a, b) = max over c in ancestors(a) intersect ancestors(b) of IC(c)
 *
 * The shared ancestor with the largest IC is the most specific concept that
 * subsumes both, so similarity grows as the two concepts move deeper into a
 * shared branch. Unlike path-based measures, it weights ancestors by how rare
 * they are in real text.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N + P · D) for N nodes, P pairs, and depth D
 *   Space: O(N · P) for the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per (concept, pair); rows are concepts, columns are pairs.
 *   - The concept's IC is the cell label.
 *   - A common ancestor of the current pair is PINK (highlight); the most
 *     informative one is PURPLE (pivot); the current pair column is YELLOW.
 *   - meta carries the IC table, the ancestor sets, and each similarity.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Node {
    name: string;
    parent: string | null;
    count: number;
}

const DEFAULT_NODES: Node[] = [
    { name: "root", parent: null, count: 1000 },
    { name: "animal", parent: "root", count: 400 },
    { name: "mammal", parent: "animal", count: 200 },
    { name: "dog", parent: "mammal", count: 80 },
    { name: "cat", parent: "mammal", count: 60 },
    { name: "bird", parent: "animal", count: 150 },
    { name: "sparrow", parent: "bird", count: 50 },
    { name: "plant", parent: "root", count: 200 },
];

const DEFAULT_PAIRS: Array<[string, string]> = [
    ["dog", "cat"],
    ["dog", "bird"],
    ["dog", "sparrow"],
];

function normalize(input: unknown): { nodes: Node[]; pairs: Array<[string, string]> } {
    const task = (input as { nodes?: unknown; pairs?: unknown } | null) ?? {};
    const nodes: Node[] = [];
    if (Array.isArray(task.nodes)) {
        for (const entry of task.nodes) {
            const node = entry as { name?: unknown; parent?: unknown; count?: unknown };
            if (typeof node.name !== "string" || node.name.length === 0) continue;
            const count = Number(node.count);
            if (!Number.isFinite(count) || count <= 0) continue;
            nodes.push({ name: node.name, parent: typeof node.parent === "string" ? node.parent : null, count });
            if (nodes.length >= 12) break;
        }
    }
    const names = new Set(nodes.map((node) => node.name));
    const cleaned = nodes.map((node) => ({
        ...node,
        parent: node.parent && names.has(node.parent) && node.parent !== node.name ? node.parent : node.name === nodes[0]?.name ? null : nodes[0]?.name ?? null,
    }));

    const pairs: Array<[string, string]> = [];
    if (Array.isArray(task.pairs)) {
        for (const entry of task.pairs) {
            if (!Array.isArray(entry) || entry.length < 2) continue;
            const left = String(entry[0]);
            const right = String(entry[1]);
            if (names.has(left) && names.has(right)) pairs.push([left, right]);
            if (pairs.length >= 6) break;
        }
    }

    if (cleaned.length === 0) {
        return { nodes: DEFAULT_NODES.map((node) => ({ ...node })), pairs: DEFAULT_PAIRS.map((pair) => [...pair] as [string, string]) };
    }
    return { nodes: cleaned, pairs: pairs.length > 0 ? pairs : DEFAULT_PAIRS.map((pair) => [...pair] as [string, string]).filter((pair) => names.has(pair[0]) && names.has(pair[1])) };
}

const round4 = (value: number): number => Number(value.toFixed(4));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { nodes, pairs } = normalize(input);
    const parentOf = new Map(nodes.map((node) => [node.name, node.parent]));
    const countOf = new Map(nodes.map((node) => [node.name, node.count]));
    const root = nodes.find((node) => node.parent === null) ?? nodes[0]!;
    const rootCount = root.count;
    const ic = new Map<string, number>();
    const similarities: number[] = pairs.map(() => 0);
    let currentPair = -1;
    let common: Set<string> = new Set();
    let best = "";
    let ancestorsA: string[] = [];
    let ancestorsB: string[] = [];
    let step = 0;

    const ancestorsOf = (name: string): string[] => {
        const chain: string[] = [];
        let current: string | null = name;
        while (current && !chain.includes(current) && chain.length <= nodes.length) {
            chain.push(current);
            current = parentOf.get(current) ?? null;
        }
        return chain;
    };

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        nodes.forEach((node, row) => {
            pairs.forEach((_pair, col) => {
                let state: EntityState = "idle";
                if (ic.has(node.name)) state = "visited";
                if (col === currentPair) {
                    if (node.name === best) state = "pivot";
                    else if (common.has(node.name)) state = "highlight";
                    else if (ancestorsA.includes(node.name) || ancestorsB.includes(node.name)) state = "comparing";
                }
                entities.push({
                    id: `cell-${node.name}-${col}`,
                    type: "cell",
                    label: ic.has(node.name) ? round4(ic.get(node.name)!).toFixed(3) : "-",
                    value: round4(ic.get(node.name) ?? 0),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, concept: node.name, pair: `${pairs[col]?.[0]}-${pairs[col]?.[1]}` },
                });
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: nodes.length,
                cols: pairs.length,
                ic: Object.fromEntries([...ic.entries()].map(([name, value]) => [name, round4(value)])),
                ancestorsA: [...ancestorsA],
                ancestorsB: [...ancestorsB],
                common: [...common],
                best,
                similarities: similarities.map(round4),
                ...extra,
            },
        };
    };

    yield frame(`Read ${nodes.length} concept(s) with root ${root.name} (count ${rootCount}) and ${pairs.length} pair(s).`, 0);

    for (const node of nodes) {
        const probability = Math.min(1, Math.max(node.count / rootCount, Number.MIN_VALUE));
        ic.set(node.name, -Math.log(probability));
        yield frame(`IC(${node.name}) = -log(${node.count} / ${rootCount}) = ${round4(ic.get(node.name)!).toFixed(3)}.`, 1, {
            concept: node.name,
            probability: round4(probability),
        });
    }

    for (let pair = 0; pair < pairs.length; pair += 1) {
        currentPair = pair;
        const [a, b] = pairs[pair] as [string, string];
        yield frame(`Pair ${pair}: (${a}, ${b}).`, 2, { pair: pair + 1 });

        ancestorsA = ancestorsOf(a);
        ancestorsB = ancestorsOf(b);
        yield frame(`Ancestors of ${a} = [${ancestorsA.join(", ")}]; ancestors of ${b} = [${ancestorsB.join(", ")}].`, 3, {
            pair: pair + 1,
        });

        common = new Set(ancestorsA.filter((name) => ancestorsB.includes(name)));
        best = "";
        let bestIC = Number.NEGATIVE_INFINITY;
        for (const name of common) {
            const value = ic.get(name) ?? 0;
            if (value > bestIC) {
                bestIC = value;
                best = name;
            }
        }
        if (best === "") bestIC = 0;
        similarities[pair] = bestIC;
        yield frame(
            `Common ancestors [${[...common].join(", ") || "none"}]; the most informative is ${best || "none"} with IC ${round4(bestIC).toFixed(3)}.`,
            4,
            { pair: pair + 1, best, bestIC: round4(bestIC) },
        );

        yield frame(`sim(${a}, ${b}) = IC(${best || "none"}) = ${round4(bestIC).toFixed(3)}.`, 5, {
            pair: pair + 1,
            similarity: round4(bestIC),
        });
    }

    currentPair = -1;
    yield frame(`Done: similarities [${similarities.map((value) => round4(value).toFixed(3)).join(", ")}].`, 6, {
        similarities: similarities.map(round4),
    });
}

const module: AlgorithmModule = {
    id: "resnik-semantic-similarity",
    name: "Resnik Semantic Similarity",
    category: "natural-language-processing",
    complexity: { time: "O(N + P · D)", space: "O(N · P)" },
    defaultInput: { nodes: DEFAULT_NODES, pairs: DEFAULT_PAIRS },
    visualType: "grid",
    run,
    pseudocode: [
        "read the taxonomy with counts and the query pairs",
        "for each concept, IC(c) <- -log(count(c) / count(root))",
        "for each pair (a, b)",
        "collect the ancestors of a and of b, including themselves",
        "keep the common ancestors and take the one with maximal IC",
        "similarity(a, b) <- that maximal IC",
        "done: report the similarity of every pair",
    ],
    education: {
        intuition:
            "Two words are related when they fall under the same general concept, and a rare concept says more than a common one: sharing 'mammal' is stronger evidence than sharing 'animal'. Information content captures that by how surprising a concept is in text, and Resnik similarity simply takes the most informative concept that subsumes both words. It needs only a taxonomy with counts, and it naturally ranks dog and cat above dog and sparrow.",
        invariants: [
            "IC is nonnegative and zero at the root, since the root probability is one.",
            "IC increases as counts decrease, so deeper, rarer concepts score higher.",
            "The shared ancestor maximizing IC is the lowest common ancestor for a tree, though on a DAG it may be any shared ancestor.",
            "Similarity is symmetric and never exceeds the IC of either concept's most informative shared ancestor.",
        ],
        correctness:
            "Resnik similarity is defined as the maximum information content over the intersection of the two ancestor sets. The algorithm computes each ancestor set by following parent links, intersects them, and scans for the maximum, which is exactly the definition. Because IC is a function of the count alone, the maximum is attained at some shared ancestor and the reported value equals IC of that ancestor. The test rebuilds the ancestor sets by walking parents independently, recomputes IC from the counts, and checks both the per-pair maximum and that every reported best ancestor really is shared.",
        complexityRationale:
            "Computing IC is one pass over the nodes. Each pair walks two parent chains of depth at most D and intersects sets of size at most D, so all pairs cost O(P * D). The frame grid stores one cell per concept-pair pair, giving O(N * P) space.",
        uses: [
            "Word-sense disambiguation and semantic relatedness benchmarks",
            "Ontology-based search and query expansion",
            "Biomedical concept similarity over Gene Ontology annotations",
            "Features for paraphrase and entailment classifiers",
        ],
        references: [
            "P. Resnik, 'Using information content to evaluate semantic similarity in a taxonomy', IJCAI, 1995",
            "D. Lin, 'An information-theoretic definition of similarity', ICML, 1998",
            "J. Jiang and D. Conrath, 'Semantic similarity based on corpus statistics and lexical taxonomy', ROCLING, 1997",
            "G. Miller, 'WordNet: a lexical database for English', Communications of the ACM, 1995",
        ],
        workedExample:
            "With root count 1000, mammal 200, animal 400: IC(mammal) = -log(0.2) = 1.609 and IC(animal) = -log(0.4) = 0.916. For dog and cat the shared ancestors are mammal, animal, and root, so the maximum is 1.609. For dog and bird the shared ancestors are only animal and root, so the maximum is 0.916. The measure correctly ranks the closer pair higher.",
    },
};

export default module;
