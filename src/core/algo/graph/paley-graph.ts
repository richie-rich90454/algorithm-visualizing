/**
 * paley-graph.ts – Paley Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a prime q congruent to 1 modulo 4, the Paley graph P(q) has the field
 * elements 0, 1, …, q−1 as vertices and joins i and j exactly when their
 * difference is a nonzero quadratic residue. Because −1 is itself a residue
 * when q ≡ 1 (mod 4), the relation is symmetric and the graph is undirected.
 * Paley graphs are strongly regular with parameters (q, (q−1)/2, (q−5)/4,
 * (q−1)/4) and they are self-complementary, which makes them a favorite
 * source of examples in algebraic graph theory.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(q^2) – every pair is tested
 *   Space: O(q + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex whose row is being scanned is YELLOW (comparing).
 *   - An accepted edge is BLUE (active) and its target ORANGE (visited).
 *   - The finished Paley graph is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every vertex has degree (q − 1) / 2.
 *   - The number of edges is q(q − 1) / 4.
 *   - P(5) is the 5-cycle and P(13) is the Paley graph on 13 vertices.
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_Q = 13;

function isPrime(value: number): boolean {
    if (value < 2) {
        return false;
    }
    for (let d = 2; d * d <= value; d += 1) {
        if (value % d === 0) {
            return false;
        }
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { q?: number } | null) ?? {};
    const requested = Math.floor(task.q ?? DEFAULT_Q);
    const q = isPrime(requested) && requested % 4 === 1 ? requested : DEFAULT_Q;
    const labels = Array.from({ length: q }, (_, i) => String(i));

    const nodes = makeGraphNodes(labels);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edges: VisualEdge[] = [];

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snap(`Using the prime q = ${q} with vertices 0 to ${q - 1}.`, 0, { q });
    step += 1;

    const residues = new Set<number>();
    for (let x = 1; x < q; x += 1) {
        residues.add((x * x) % q);
    }
    const residueList = [...residues].sort((a, b) => a - b);
    yield snap(`Nonzero quadratic residues modulo ${q}: {${residueList.join(", ")}}.`, 1, {
        residues: residueList,
    });
    step += 1;

    for (let i = 0; i < q; i += 1) {
        for (const node of nodes) {
            node.state = "unvisited";
        }
        const source = nodeById.get(`node-${i}`);
        if (source) {
            source.state = "comparing";
        }
        yield snap(`Scanning pairs starting at ${i}.`, 2, { vertex: i });
        step += 1;

        for (let j = i + 1; j < q; j += 1) {
            const difference = (((i - j) % q) + q) % q;
            if (!residues.has(difference)) {
                continue;
            }
            edges.push({
                id: `edge-${i}-${j}`,
                sourceId: `node-${i}`,
                targetId: `node-${j}`,
                label: "",
                state: "active",
                directed: false,
            });
            const target = nodeById.get(`node-${j}`);
            if (target) {
                target.state = "visited";
            }
            yield snap(`${i} − ${j} ≡ ${difference} is a residue, so add {${i}, ${j}}.`, 3, {
                edge: `${i}-${j}`,
                difference,
            });
            step += 1;
        }
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    for (const edge of edges) {
        edge.state = "path";
    }
    yield snap(`Done: the Paley graph P(${q}) with ${edges.length} edges.`, 4, {
        q,
        edges: edges.length,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Use the arithmetic of a finite field to decide adjacency: connect two numbers when one minus the other is a perfect square. The squaring map is balanced and −1 is a square when q ≡ 1 mod 4, so the rule is symmetric and every vertex ends up with the same degree.",
        invariants: [
            "Adjacency depends only on the difference modulo q.",
            "The graph is undirected because −1 is a quadratic residue.",
            "Every vertex has exactly (q − 1)/2 neighbors.",
        ],
        correctness:
            "For each vertex i the scan tests every larger j once, so every unordered pair is decided exactly once. The edge is present precisely when the difference is a nonzero residue, which is the definition. Since the nonzero residues form a multiplicative subgroup of size (q−1)/2 and translation is a bijection, each vertex has exactly that many neighbors, and the count of edges follows from the handshake lemma.",
        complexityRationale:
            "There are q(q−1)/2 pairs and each is a constant-time membership test in a hash set, so time is O(q^2). The residue set, the vertex list, and the accepted edges take O(q + E) space.",
        uses: [
            "Extremal examples for Ramsey-type questions",
            "Strongly regular graph constructions",
            "Pseudorandom graph models with algebraic structure",
        ],
        references: [
            "Paley, On orthogonal matrices (1933)",
            "Bollobás, Modern Graph Theory, Chapter 9",
            "Godsil and Royle, Algebraic Graph Theory",
        ],
        workedExample:
            "For q = 5 the residues are 1 and 4, so 0 joins 1 and 4, 1 joins 2, and so on, producing the 5-cycle. For q = 13 there are 39 edges, every vertex has degree 6, adjacent pairs share 2 neighbors, and nonadjacent pairs share 3.",
    },
    id: "paley-graph",
    name: "Paley Graph",
    category: "graph",
    complexity: { time: "O(q²)", space: "O(q + E)" },
    defaultInput: { q: DEFAULT_Q },
    visualType: "graph",
    run,
    pseudocode: [
        "let q be a prime with q ≡ 1 (mod 4) and use vertices 0 to q−1",
        "compute the set S of nonzero quadratic residues modulo q",
        "for every unordered pair {i, j}",
        "if (i − j) mod q is in S, add the edge {i, j}",
        "done: the Paley graph P(q)",
    ],
};

export default module;
