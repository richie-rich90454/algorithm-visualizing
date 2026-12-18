/**
 * strong-product-graph.ts - Strong Product of Two Graphs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The strong product G ⊠ H has one vertex for every pair (u, v) with u in G
 * and v in H. Two product vertices are adjacent when both coordinates are
 * equal or adjacent in their factor, and at least one coordinate moves. That
 * makes the product the union of the Cartesian product (one coordinate moves)
 * and the tensor product (both move). It is the natural graph for modeling two
 * independent systems that can each change state while the other changes too.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V1·V2 + E1·V2 + V1·E2 + E1·E2)
 *   Space: O(V1·V2 + E1·V2 + V1·E2 + E1·E2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The product vertex being created is YELLOW (comparing).
 *   - Created vertices are BLUE (visited).
 *   - Added edges are GREEN (path); the pair under test is CYAN (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Vertices: |V(G)| · |V(H)|.
 *   - Edges: |E(G)|·|V(H)| + |V(G)|·|E(H)| + |E(G)|·|E(H)|.
 *   - The strong product is associative and commutative up to isomorphism.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

interface ProductInput {
    left?: Adjacency;
    right?: Adjacency;
}

const DEFAULT_LEFT: Adjacency = { A: ["B"], B: ["A", "C"], C: ["B"] };
const DEFAULT_RIGHT: Adjacency = { "1": ["2"], "2": ["1", "3"], "3": ["2"] };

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ProductInput | null) ?? {};
    const left = normalize(task.left ?? DEFAULT_LEFT);
    const right = normalize(task.right ?? DEFAULT_RIGHT);
    const leftLabels = Object.keys(left);
    const rightLabels = Object.keys(right);
    const leftSet = new Map(leftLabels.map((label) => [label, new Set(left[label] ?? [])]));
    const rightSet = new Map(rightLabels.map((label) => [label, new Set(right[label] ?? [])]));

    const product: Array<{ left: string; right: string; label: string }> = [];
    for (const u of leftLabels) {
        for (const v of rightLabels) {
            product.push({ left: u, right: v, label: `${u}${v}` });
        }
    }

    const nodeState = new Map<string, EntityState>();
    const edgeState = new Map<string, EntityState>();
    const edges: VisualEdge[] = [];
    const ruleCount = { leftOnly: 0, rightOnly: 0, both: 0 };
    let created = 0;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        activePair?: [number, number],
    ): VisualFrame => {
        const active = new Set(activePair ?? []);
        const entities = product.map((vertex, i) => ({
            id: `node-${i}`,
            type: "node" as const,
            label: vertex.label,
            value: vertex.label,
            state: active.has(i)
                ? "comparing"
                : i < created
                  ? (nodeState.get(vertex.label) ?? "visited")
                  : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { left: vertex.left, right: vertex.right },
        }));
        const activeId =
            activePair === undefined
                ? ""
                : `edge-${Math.min(...activePair)}-${Math.max(...activePair)}`;
        const frameEdges = edges.map(
            (edge) =>
                ({
                    ...edge,
                    state: edge.id === activeId ? "active" : (edgeState.get(edge.id) ?? "path"),
                }) as VisualEdge,
        );
        return {
            stepNumber: step++,
            entities,
            edges: frameEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        order: product.length,
        edges: edges.length,
        leftOnly: ruleCount.leftOnly,
        rightOnly: ruleCount.rightOnly,
        both: ruleCount.both,
        ...extra,
    });

    yield emit(
        `Read |V(G)| = ${leftLabels.length} and |V(H)| = ${rightLabels.length}; the product has ${product.length} vertices.`,
        0,
        meta(),
    );

    for (const vertex of product) {
        created += 1;
        nodeState.set(vertex.label, "comparing");
        yield emit(
            `Create product vertex ${vertex.label} from (${vertex.left}, ${vertex.right}).`,
            1,
            meta({
                vertex: vertex.label,
                left: vertex.left,
                right: vertex.right,
            }),
        );
        nodeState.set(vertex.label, "visited");
    }

    for (let i = 0; i < product.length; i += 1) {
        for (let j = i + 1; j < product.length; j += 1) {
            const a = product[i] as { left: string; right: string; label: string };
            const b = product[j] as { left: string; right: string; label: string };
            const leftAdjacent = a.left !== b.left && (leftSet.get(a.left)?.has(b.left) ?? false);
            const rightAdjacent =
                a.right !== b.right && (rightSet.get(a.right)?.has(b.right) ?? false);
            const sameLeft = a.left === b.left;
            const sameRight = a.right === b.right;
            yield emit(
                `Consider ${a.label} and ${b.label}.`,
                2,
                meta({ pair: `${a.label},${b.label}` }),
                [i, j],
            );

            let rule = 0;
            if (sameLeft && rightAdjacent) {
                rule = 3;
                ruleCount.rightOnly += 1;
            } else if (leftAdjacent && sameRight) {
                rule = 4;
                ruleCount.leftOnly += 1;
            } else if (leftAdjacent && rightAdjacent) {
                rule = 5;
                ruleCount.both += 1;
            }
            if (rule === 0) continue;

            const id = `edge-${i}-${j}`;
            edges.push({
                id,
                sourceId: `node-${i}`,
                targetId: `node-${j}`,
                label: "",
                state: "path",
                directed: false,
            });
            edgeState.set(id, "path");
            yield emit(
                rule === 3
                    ? `Same left vertex and adjacent right vertices: add ${a.label}-${b.label}.`
                    : rule === 4
                      ? `Adjacent left vertices and same right vertex: add ${a.label}-${b.label}.`
                      : `Adjacent in both coordinates: add ${a.label}-${b.label}.`,
                rule,
                meta({ edge: id }),
                [i, j],
            );
        }
    }

    for (const vertex of product) nodeState.set(vertex.label, "sorted");
    yield emit(
        `Done: ${product.length} vertices and ${edges.length} edges (${ruleCount.leftOnly} + ${ruleCount.rightOnly} + ${ruleCount.both}).`,
        6,
        meta({ edgeList: edges.map((edge) => edge.id.replace("edge-", "")) }),
    );
}

const module: AlgorithmModule = {
    id: "strong-product-graph",
    name: "Strong Product of Graphs",
    category: "graph",
    complexity: {
        time: "O(V1·V2 + E1·V2 + V1·E2 + E1·E2)",
        space: "O(V1·V2 + E1·V2 + V1·E2 + E1·E2)",
    },
    defaultInput: { left: DEFAULT_LEFT, right: DEFAULT_RIGHT },
    visualType: "graph",
    run,
    pseudocode: [
        "read both factor graphs",
        "create one product vertex for each pair of vertices",
        "consider each unordered pair of product vertices",
        "if the left vertices match and the right ones are adjacent, add an edge",
        "if the right vertices match and the left ones are adjacent, add an edge",
        "if both pairs are adjacent, add an edge",
        "return the strong product",
    ],
    education: {
        intuition:
            "Think of a token on each graph. The product vertex records both token positions, and an edge means both tokens move to adjacent positions - one token may stay put, but not both. This is exactly the adjacency of the strong product, and it is why the product contains a copy of each factor for every vertex of the other.",
        invariants: [
            "Every product vertex is a unique ordered pair of factor vertices.",
            "No self-loops are added; at least one coordinate must move.",
            "The three edge rules are mutually exclusive, so each product edge is added once.",
        ],
        correctness:
            "The definition of the strong product is precisely the disjunction of the three cases: same left and right adjacent, left adjacent and same right, or both adjacent. The nested loop visits every unordered pair once and tests each case in that order, so it adds exactly the edges of the definition and nothing else. Vertex creation is a bijection between pairs and product vertices, which establishes both the vertex and edge counts.",
        complexityRationale:
            "There are V1·V2 product vertices and O((V1·V2)^2) pairs to test, but only the adjacent combinations produce edges; testing one pair costs O(1) with hash sets, and the edge total is E1·V2 + V1·E2 + E1·E2. The stored entities dominate the space bound.",
        uses: [
            "Modeling two interacting systems, such as a robot pose plus a map state",
            "Building interconnection networks with good degree and diameter tradeoffs",
            "Deriving spectra of product graphs from the factor spectra",
        ],
        references: [
            "Imrich and Klavžar, Product Graphs: Structure and Recognition, Chapter 4",
            "Hammack, Imrich, and Klavžar, Handbook of Product Graphs, 2nd edition",
        ],
        workedExample:
            "For G = H = K2, the product has four vertices (0,0), (0,1), (1,0), (1,1). Every pair differs in at least one coordinate that is adjacent, so all six pairs are edges: K2 ⊠ K2 is K4.",
    },
};

export default module;
