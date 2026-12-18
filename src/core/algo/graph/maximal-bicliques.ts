/**
 * maximal-bicliques.ts – Maximal Bicliques
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a bipartite graph a biclique is a pair (L', R') where every vertex of L'
 * is adjacent to every vertex of R'. It is maximal when neither side can be
 * enlarged without losing completeness. Maximal bicliques are exactly the
 * formal concepts of the incidence relation, so they can be enumerated by
 * closing subsets of one side.
 *
 * For each subset S of the left side this module computes the common right
 * neighbors R', then the left vertices adjacent to all of R'. The pair
 * (closure(S), R') is a maximal biclique, and duplicates are removed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^L * (L + R + E)) over left subsets
 *   Space: O(L + R + E) for the graph and the biclique set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Left vertices are drawn with an L prefix and right vertices with R.
 *   - The current subset and its common neighbors are highlighted.
 *   - Edges completing the candidate biclique are active; new pairs turn green.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type BipartiteInput = {
    left?: string[];
    right?: string[];
    edges?: Array<[string, string]>;
};

const MAX_LEFT_VERTICES = 12;

function normalizeBipartite(input: BipartiteInput): {
    left: string[];
    right: string[];
    adjacency: Map<string, Set<string>>;
} {
    const leftSet = new Set<string>(input.left ?? []);
    const rightSet = new Set<string>(input.right ?? []);
    for (const [l, r] of input.edges ?? []) {
        leftSet.add(l);
        rightSet.add(r);
    }
    const left = [...leftSet].sort();
    const right = [...rightSet].sort();
    const adjacency = new Map<string, Set<string>>(left.map((l) => [l, new Set<string>()]));
    for (const [l, r] of input.edges ?? []) {
        adjacency.get(l)?.add(r);
    }
    return { left, right, adjacency };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BipartiteInput | null) ?? {};
    const defaultEdges: Array<[string, string]> = [
        ["a", "x"],
        ["a", "y"],
        ["b", "x"],
        ["b", "y"],
        ["b", "z"],
        ["c", "z"],
    ];
    const { left, right, adjacency } = normalizeBipartite(
        task.edges || task.left || task.right
            ? task
            : { left: ["a", "b", "c"], right: ["x", "y", "z"], edges: defaultEdges },
    );

    const nodes = makeGraphNodes([...left.map((v) => `L.${v}`), ...right.map((v) => `R.${v}`)]);
    const edges: VisualEdge[] = [];
    for (const l of left) {
        for (const r of adjacency.get(l) ?? []) {
            edges.push({
                id: `edge-L.${l}-R.${r}`,
                sourceId: `node-L.${l}`,
                targetId: `node-R.${r}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const seen = new Set<string>();
    const bicliques: Array<{ left: string[]; right: string[] }> = [];
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n, metadata: { ...n.metadata } })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const paint = (subset: string[], commonRight: string[], closure: string[]): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
        for (const l of subset) {
            const node = nodes.find((n) => n.id === `node-L.${l}`);
            if (node) node.state = "comparing";
        }
        for (const r of commonRight) {
            const node = nodes.find((n) => n.id === `node-R.${r}`);
            if (node) node.state = "comparing";
        }
        for (const l of closure) {
            const node = nodes.find((n) => n.id === `node-L.${l}`);
            if (node) node.state = "path";
        }
        for (const edge of edges) {
            const l = edge.sourceId.replace("node-L.", "");
            const r = edge.targetId.replace("node-R.", "");
            if (subset.includes(l) && commonRight.includes(r)) edge.state = "active";
        }
    };

    const describePair = (pair: { left: string[]; right: string[] }): string =>
        `L={${pair.left.join(",")}} R={${pair.right.join(",")}}`;

    yield snap(
        "Maximal bicliques are the formal concepts of the bipartite incidence relation.",
        0,
        {
            count: 0,
            leftSize: left.length,
            rightSize: right.length,
        },
    );
    step += 1;

    if (left.length === 0 || right.length === 0) {
        yield snap("A side is empty, so there is no nontrivial biclique.", 6, {
            count: 0,
            bicliques: [],
        });
        return;
    }
    if (left.length > MAX_LEFT_VERTICES) {
        yield snap(
            `Input has ${left.length} left vertices; the exact enumeration is capped at ${MAX_LEFT_VERTICES}, so the maximal bicliques are undecided.`,
            6,
            { count: "undecided", capped: true },
        );
        return;
    }

    yield snap("Enumerate every nonempty subset of the left side.", 1, {
        subsetCount: (1 << left.length) - 1,
    });
    step += 1;

    for (let mask = 1; mask < 1 << left.length; mask += 1) {
        const subset = left.filter((_, index) => (mask & (1 << index)) !== 0);
        const commonRight = right.filter((r) => subset.every((l) => adjacency.get(l)?.has(r)));
        paint(subset, commonRight, []);
        yield snap(
            `Left subset {${subset.join(",")}} has common neighbors {${commonRight.join(",")}}.`,
            2,
            {
                subset,
                commonRight,
                count: bicliques.length,
                bicliques: bicliques.map(describePair),
            },
        );
        step += 1;

        if (commonRight.length === 0) {
            yield snap("Empty common neighborhood: this subset cannot start a biclique.", 3, {
                subset,
                count: bicliques.length,
            });
            step += 1;
            continue;
        }

        const closureLeft = left.filter((l) => commonRight.every((r) => adjacency.get(l)?.has(r)));
        paint(subset, commonRight, closureLeft);
        yield snap(
            `Close on the right: {${commonRight.join(",")}} forces left side {${closureLeft.join(",")}}.`,
            4,
            { subset, commonRight, closureLeft, count: bicliques.length },
        );
        step += 1;

        const key = `${closureLeft.join("|")}::${commonRight.join("|")}`;
        if (!seen.has(key)) {
            seen.add(key);
            bicliques.push({ left: closureLeft, right: commonRight });
            yield snap(
                `New maximal biclique: ${describePair({ left: closureLeft, right: commonRight })}.`,
                5,
                {
                    closureLeft,
                    commonRight,
                    count: bicliques.length,
                    bicliques: bicliques.map(describePair),
                },
            );
            step += 1;
        }
    }

    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: ${bicliques.length} maximal biclique(s): ${bicliques.map(describePair).join("; ")}.`,
        6,
        { count: bicliques.length, bicliques: bicliques.map(describePair) },
    );
}

const module: AlgorithmModule = {
    id: "maximal-bicliques",
    name: "Maximal Bicliques",
    category: "graph",
    complexity: { time: "O(2^L * (L + R + E))", space: "O(L + R + E)" },
    defaultInput: {
        left: ["a", "b", "c"],
        right: ["x", "y", "z"],
        edges: [
            ["a", "x"],
            ["a", "y"],
            ["b", "x"],
            ["b", "y"],
            ["b", "z"],
            ["c", "z"],
        ] as Array<[string, string]>,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "bicliques <- empty; seen <- empty",
        "for each nonempty subset S of the left side:",
        "  R' <- right vertices adjacent to every vertex of S",
        "  if R' is empty: continue",
        "  L' <- left vertices adjacent to every vertex of R'",
        "  if (L', R') not seen: add it to bicliques",
        "done: report every maximal biclique",
    ],
    education: {
        intuition:
            "Complete bipartite subgraphs are the bipartite analogue of cliques. Closing a left subset by its common neighbors, then closing again on the left, reaches a fixpoint that cannot be enlarged on either side, which is exactly a maximal biclique.",
        invariants: [
            "Every reported pair is complete: all cross pairs are edges.",
            "Every reported pair is closed: no left or right vertex can be added.",
            "The seen set removes duplicates produced by different starting subsets.",
        ],
        correctness:
            "For any maximal biclique (L*, R*), taking S = L* gives common neighbors exactly R*, and the left closure is exactly L*, so the pair is generated. Conversely, the pair produced from any S is complete and closed by construction, hence maximal. Deduplication leaves exactly the set of maximal bicliques.",
        complexityRationale:
            "There are 2^L - 1 left subsets. Computing common neighbors and the left closure scans the incidence structure for O(L + R + E) per subset, for O(2^L (L + R + E)) time. The graph and the output set use O(L + R + E) space apart from the biclique list.",
        uses: [
            "Formal concept analysis and association-rule mining",
            "Finding dense co-occurrence groups in bipartite data",
            "Enumerating closed itemsets in transaction databases",
        ],
        references: [
            "Ganter and Wille, Formal Concept Analysis: Mathematical Foundations, Springer, 1999",
            "Makino and Uno, New algorithms for enumerating all maximal cliques, SWAT, 2004",
            "Eppstein, Algorithms for enumerating all maximal bicliques, 1994",
        ],
        workedExample:
            "With edges a-x, a-y, b-x, b-y, b-z, c-z, the subset {a, b} has common right neighbors {x, y} and closes back to {a, b}. The pair {a,b} x {x,y} is maximal: c is not adjacent to x, and z is not adjacent to a.",
    },
};

export default module;
