/**
 * wordnet-path-similarity.ts - WordNet Path Similarity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A noun taxonomy is a tree of synsets joined by hypernym (is-a) edges. Two
 * senses are similar when they share a specific ancestor. Let lcs be the
 * lowest common subsumer, d the depth of a synset, and path the number of
 * edges between the pair. Then
 *
 *   Wu-Palmer:         sim = 2 d(lcs) / (d(a) + d(b))
 *   Leacock-Chodorow:  sim = -ln(path / (2 maxDepth))
 *
 * Wu-Palmer rewards sharing a deep ancestor; Leacock-Chodorow rewards a short
 * path. Both are symmetric and lie in (0, 1] for distinct synsets.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + q · h) for n synsets, q pairs, and tree height h
 *   Space: O(n) for the parent map and depths
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are synsets on a tree layout, edges point from hypernym to hyponym.
 *   - The ancestor chains of both synsets are BLUE (path); the lcs is PURPLE
 *     (pivot); the two synsets are YELLOW (comparing).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    edges?: unknown;
    pairs?: unknown;
}

const DEFAULT_EDGES: [string, string][] = [
    ["entity", "physical"],
    ["entity", "abstract"],
    ["physical", "living"],
    ["physical", "object"],
    ["living", "animal"],
    ["living", "plant"],
    ["animal", "mammal"],
    ["animal", "reptile"],
    ["mammal", "dog"],
    ["mammal", "cat"],
    ["plant", "tree"],
    ["tree", "oak"],
];

const DEFAULT_PAIRS: [string, string][] = [
    ["dog", "cat"],
    ["dog", "oak"],
    ["cat", "mammal"],
];

function normalize(input: unknown): { edges: [string, string][]; pairs: [string, string][] } {
    const task = (input as Task | null) ?? {};
    const edges: [string, string][] = [];
    if (Array.isArray(task.edges)) {
        for (const raw of task.edges) {
            if (!Array.isArray(raw) || raw.length < 2) continue;
            const parent = String(raw[0]);
            const child = String(raw[1]);
            if (parent && child && parent !== child) edges.push([parent, child]);
        }
    }
    const chosenEdges = edges.length > 0 ? edges.slice(0, 24) : DEFAULT_EDGES.map(([a, b]) => [a, b] as [string, string]);
    const known = new Set(chosenEdges.flat());
    const pairs: [string, string][] = [];
    if (Array.isArray(task.pairs)) {
        for (const raw of task.pairs) {
            if (!Array.isArray(raw) || raw.length < 2) continue;
            const a = String(raw[0]);
            const b = String(raw[1]);
            if (known.has(a) && known.has(b)) pairs.push([a, b]);
        }
    }
    return { edges: chosenEdges, pairs: pairs.length > 0 ? pairs.slice(0, 6) : DEFAULT_PAIRS.map(([a, b]) => [a, b] as [string, string]) };
}

function nodeId(name: string): string {
    return `synset-${name.replace(/[^A-Za-z0-9]+/g, "-")}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { edges, pairs } = normalize(input);
    const nodes = [...new Set(edges.flat())].sort();
    const parent = new Map<string, string>();
    const children = new Map<string, string[]>();
    for (const [from, to] of edges) {
        if (!parent.has(to)) parent.set(to, from);
        const list = children.get(from) ?? [];
        if (!list.includes(to)) list.push(to);
        children.set(from, list);
    }
    const depth = new Map<string, number>();
    const roots = nodes.filter((node) => !parent.has(node));
    const queue = roots.map((node) => [node, 0] as [string, number]);
    for (const [node, d] of queue) depth.set(node, d);
    for (let head = 0; head < queue.length; head += 1) {
        const [node, d] = queue[head]!;
        for (const child of children.get(node) ?? []) {
            if (!depth.has(child)) {
                depth.set(child, d + 1);
                queue.push([child, d + 1]);
            }
        }
    }
    for (const node of nodes) if (!depth.has(node)) depth.set(node, 0);
    const maxDepth = Math.max(1, ...depth.values());

    const ancestorsOf = (name: string): string[] => {
        const chain: string[] = [];
        let cursor: string | undefined = name;
        const guard = new Set<string>();
        while (cursor && !guard.has(cursor)) {
            guard.add(cursor);
            chain.push(cursor);
            cursor = parent.get(cursor);
        }
        return chain;
    };

    let currentA = "";
    let currentB = "";
    let lcs = "";
    let path = 0;
    let wuPalmer = 0;
    let leacock = 0;
    const chainNodes = new Set<string>();
    const results: Array<{ a: string; b: string; lcs: string; path: number; wuPalmer: number; leacock: number }> = [];
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (const node of nodes) {
            let state: EntityState = "idle";
            if (node === currentA || node === currentB) state = "comparing";
            else if (node === lcs) state = "pivot";
            else if (chainNodes.has(node)) state = "path";
            entities.push({
                id: nodeId(node),
                type: "node",
                label: node,
                value: depth.get(node) ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { depth: depth.get(node) ?? 0, parent: parent.get(node) ?? "none" },
            });
        }
        const visualEdges: VisualEdge[] = edges.map(([from, to]) => ({
            id: `edge-${from}-${to}`,
            sourceId: nodeId(from),
            targetId: nodeId(to),
            label: "is-a",
            state: chainNodes.has(from) && chainNodes.has(to) ? "path" : "idle",
            directed: true,
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                nodes: [...nodes],
                depths: Object.fromEntries([...depth.entries()]),
                maxDepth,
                a: currentA,
                b: currentB,
                lcs,
                path,
                wuPalmer: Number(wuPalmer.toFixed(9)),
                leacock: Number(leacock.toFixed(9)),
                results: results.map((entry) => ({ ...entry })),
                ...extra,
            },
        };
    };

    yield frame(`Read ${nodes.length} synset(s), ${edges.length} hypernym edge(s), and ${pairs.length} pair(s).`, 0);

    for (const node of nodes) {
        currentA = node;
        yield frame(`${node} sits at depth ${depth.get(node)} below the root.`, 1);
    }
    currentA = "";

    for (const [a, b] of pairs) {
        currentA = a;
        currentB = b;
        lcs = "";
        chainNodes.clear();
        yield frame(`Pair (${a}, ${b}).`, 2);

        const ancestorsA = ancestorsOf(a);
        for (const node of ancestorsA) chainNodes.add(node);
        yield frame(`Ancestors of ${a}: {${ancestorsA.join(", ")}}.`, 3);

        const setA = new Set(ancestorsA);
        let cursor: string | undefined = b;
        while (cursor && !setA.has(cursor)) {
            chainNodes.add(cursor);
            cursor = parent.get(cursor);
        }
        if (cursor) {
            lcs = cursor;
            chainNodes.add(cursor);
        }
        yield frame(cursor ? `Walking up from ${b}, the first shared ancestor is ${lcs}.` : `No shared ancestor was found for (${a}, ${b}).`, 4);

        path = (depth.get(a) ?? 0) + (depth.get(b) ?? 0) - 2 * (depth.get(lcs) ?? 0);
        yield frame(`path = ${depth.get(a)} + ${depth.get(b)} - 2·${depth.get(lcs)} = ${path}.`, 5);

        wuPalmer = path === 0 && a === b ? 1 : (2 * (depth.get(lcs) ?? 0)) / ((depth.get(a) ?? 0) + (depth.get(b) ?? 0) || 1);
        yield frame(`Wu-Palmer = 2·${depth.get(lcs)} / (${depth.get(a)} + ${depth.get(b)}) = ${wuPalmer.toFixed(4)}.`, 6);

        leacock = path > 0 ? -Math.log(path / (2 * maxDepth)) : Number.POSITIVE_INFINITY;
        yield frame(`Leacock-Chodorow = -ln(${path} / (2·${maxDepth})) = ${Number.isFinite(leacock) ? leacock.toFixed(4) : "infinite"}.`, 7);

        results.push({ a, b, lcs, path, wuPalmer, leacock });
    }
    currentA = "";
    currentB = "";
    lcs = "";

    yield frame(`Done: ${results.length} pair(s) scored on a taxonomy of maximum depth ${maxDepth}.`, 8);
}

const module: AlgorithmModule = {
    id: "wordnet-path-similarity",
    name: "WordNet Path Similarity",
    category: "natural-language-processing",
    complexity: { time: "O(n + q·h)", space: "O(n)" },
    defaultInput: {
        edges: DEFAULT_EDGES.map(([a, b]) => [a, b]),
        pairs: DEFAULT_PAIRS.map(([a, b]) => [a, b]),
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the taxonomy edges and the synset pairs",
        "root the taxonomy and compute depth(d) for every synset by breadth-first search",
        "for each pair (a, b)",
        "  collect every ancestor of a together with its depth",
        "  walk from b upward; the first shared ancestor is the lowest common subsumer lcs",
        "  path <- depth(a) + depth(b) - 2 depth(lcs)",
        "  wu-palmer <- 2 depth(lcs) / (depth(a) + depth(b))",
        "  leacock-chodorow <- -ln(path / (2 maxDepth))",
        "done: report both similarities for every pair",
    ],
    education: {
        intuition:
            "Words are similar when their meanings are close in the taxonomy. 'Dog' and 'cat' meet at 'mammal', which is deep, so they score high; 'dog' and 'oak' meet only at 'entity', which is shallow, so they score low. Wu-Palmer divides the shared depth by the total depth, while Leacock-Chodorow looks at how many edges separate the senses relative to the size of the whole tree.",
        invariants: [
            "Both measures are symmetric in a and b.",
            "Wu-Palmer is at most one and equals one when the senses are identical.",
            "Leacock-Chodorow is positive for distinct senses and decreases as the path grows.",
            "The lcs lies on both ancestor chains and its depth is at most the depth of either sense.",
        ],
        correctness:
            "The lowest common subsumer is the deepest node lying on both ancestor chains, and walking from b toward the root and stopping at the first node in a's ancestor set finds exactly that node because depths strictly decrease along the chain. The path between the senses passes through the lcs, so its length is the sum of the two distances to the lcs. Substituting those quantities in the two definitions gives the reported values, and both formulas inherit symmetry from the symmetric path and depth expressions.",
        complexityRationale:
            "Breadth-first search visits each node and edge once, O(n). Each pair walks two ancestor chains of length at most the tree height h, so q pairs cost O(q·h). The parent map, depth map, and children lists store O(n) entries.",
        uses: [
            "Word sense disambiguation features",
            "Semantic text similarity and paraphrase scoring",
            "Ontology alignment and query expansion",
            "Teaching lexical semantics and graph similarity",
        ],
        references: [
            "Z. Wu and M. Palmer, Verb Semantics and Lexical Selection, ACL 1994",
            "C. Leacock and M. Chodorow, Combining Local Context and WordNet Similarity for Word Sense Identification, in WordNet: An Electronic Lexical Database (1998)",
            "G. A. Miller, WordNet: A Lexical Database for English, Communications of the ACM 38 (1995)",
        ],
        workedExample:
            "Dog and cat both sit at depth 5 and meet at mammal, depth 4, so Wu-Palmer is 8/10 = 0.8 and the path is 2. Dog and oak meet only at entity, depth 0, so Wu-Palmer is 0 and the path is 10. Cat and mammal meet at mammal, so Wu-Palmer is 2·4/(5 + 4) = 0.889, higher than cat and dog because one sense contains the other.",
    },
};

export default module;
