/**
 * hypergraph-transversal.ts – Minimal Transversals of a Hypergraph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A transversal (hitting set) of a hypergraph is a vertex set that meets every
 * hyperedge. A transversal is minimal when no proper subset still meets every
 * edge. This module enumerates all minimal transversals with Berge's
 * incremental algorithm:
 *
 *   start with the family {∅};
 *   for each hyperedge H, keep every transversal that already meets H and,
 *   for every transversal that misses H, add one copy extended by each vertex
 *   of H;
 *   then discard any set that contains another set of the family.
 *
 * After the last hyperedge the family is exactly the set of minimal
 * transversals. The number of intermediate sets is bounded by the product of
 * the hyperedge sizes, which is why the algorithm is practical for small
 * hypergraphs and exponential in general.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m · |T| · |H| · n) for m edges, family size |T|, edge size |H|
 *   Space: O(|T| · n) to store the family
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The incidence matrix has one row per hyperedge and one row per current
 *     transversal, with one column per vertex.
 *   - The hyperedge being processed is YELLOW (comparing).
 *   - Transversal rows are PURPLE (highlight); a marked cell means the vertex
 *     belongs to that set.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every reported set hits every hyperedge.
 *   - No reported set contains another reported set.
 *   - An empty hyperedge makes the transversal family empty.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Input shape: a list of hyperedges, each a list of vertex labels. */
interface HypergraphInput {
    hyperedges?: string[][];
}

type HyperExtra = Record<
    string,
    number | string | boolean | number[] | string[] | Array<number | string>
>;

const MAX_FAMILY = 500;

/**
 * The hypergraph transversal generator.
 *
 * @param input `{ hyperedges }` – each inner array is one hyperedge.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HypergraphInput | null) ?? {};
    const hyperedges = (
        task.hyperedges ?? [
            ["A", "B"],
            ["B", "C"],
            ["A", "C"],
        ]
    ).map((edge) => [...edge]);

    const vertices = [...new Set(hyperedges.flat())].sort();
    const vertexIndex = new Map(vertices.map((label, i) => [label, i]));

    // Sets are stored as sorted index arrays; the key makes dedupe cheap.
    const keyOf = (set: number[]): string => [...set].sort((a, b) => a - b).join(",");
    const isSubset = (a: number[], b: number[]): boolean => a.every((x) => b.includes(x));

    /** Keep only inclusion-minimal sets, in a deterministic order. */
    const minimize = (sets: number[][]): number[][] => {
        const unique = new Map<string, number[]>();
        for (const set of sets) {
            unique.set(
                keyOf(set),
                [...set].sort((a, b) => a - b),
            );
        }
        const ordered = [...unique.values()].sort((a, b) => {
            if (a.length !== b.length) {
                return a.length - b.length;
            }
            return keyOf(a).localeCompare(keyOf(b));
        });
        const kept: number[][] = [];
        for (const set of ordered) {
            if (!kept.some((other) => isSubset(other, set))) {
                kept.push(set);
            }
        }
        return kept;
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        currentEdge: number,
        family: number[][],
        extra: HyperExtra = {},
    ): VisualFrame => {
        const rows = 1 + hyperedges.length + family.length;
        const cols = 1 + vertices.length;
        const entities: VisualEntity[] = [];
        const cell = (
            row: number,
            col: number,
            label: string,
            state: VisualEntity["state"],
        ): void => {
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        };
        cell(0, 0, " ", "idle");
        vertices.forEach((label, c) => cell(0, c + 1, label, "idle"));
        hyperedges.forEach((edge, r) => {
            cell(r + 1, 0, `H${r}`, currentEdge === r ? "comparing" : "idle");
            vertices.forEach((label, c) => {
                const inside = edge.includes(label);
                cell(
                    r + 1,
                    c + 1,
                    inside ? "1" : "·",
                    currentEdge === r ? "comparing" : inside ? "visited" : "idle",
                );
            });
        });
        family.forEach((set, t) => {
            cell(hyperedges.length + t + 1, 0, `X${t}`, "highlight");
            vertices.forEach((label, c) => {
                const inside = set.includes(vertexIndex.get(label) ?? -1);
                cell(
                    hyperedges.length + t + 1,
                    c + 1,
                    inside ? "•" : "·",
                    inside ? "highlight" : "idle",
                );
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
                rows,
                cols,
                hyperedges: hyperedges.length,
                vertices: vertices.length,
                count: family.length,
                transversals: family.map((set) => set.map((v) => vertices[v] ?? "")),
                ...extra,
            },
        };
    };

    yield snap(
        `Read ${hyperedges.length} hyperedge(s) over ${vertices.length} vertices.`,
        0,
        -1,
        [],
    );
    if (vertices.length === 0 && hyperedges.length > 0) {
        yield snap("A hyperedge is empty – no set can hit it.", 8, -1, [], { count: 0 });
        return;
    }

    // ---- Line 1: start with the empty set. ----
    let family: number[][] = [[]];
    yield snap("Start with the family {∅}: the empty set hits no edge yet.", 1, -1, family);

    // ---- Lines 2-6: add one hyperedge at a time. ----
    for (let h = 0; h < hyperedges.length; h += 1) {
        const edge = hyperedges[h] ?? [];
        const edgeIndices = [...new Set(edge.map((label) => vertexIndex.get(label) ?? -1))]
            .filter((v) => v >= 0)
            .sort((a, b) => a - b);
        yield snap(`Process hyperedge H${h} = {${edge.join(",")}}.`, 2, h, family);
        yield snap(`Classify each transversal by whether it meets H${h}.`, 3, h, family);

        const next: number[][] = [];
        let hits = 0;
        let misses = 0;
        for (const set of family) {
            if (set.some((v) => edgeIndices.includes(v))) {
                next.push(set);
                hits += 1;
            } else {
                misses += 1;
                for (const v of edgeIndices) {
                    next.push([...set, v]);
                }
            }
        }
        yield snap(
            `${hits} transversal(s) already hit H${h}; ${misses} were extended by each vertex of H${h}.`,
            4,
            h,
            family,
            { hits, misses },
        );
        yield snap(
            `Extend the ${misses} missing transversal(s): ${next.length} candidate(s) before minimization.`,
            5,
            h,
            next,
            { candidates: next.length },
        );

        family = minimize(next);
        yield snap(
            `Minimize: drop every set that contains another → ${family.length} transversal(s).`,
            6,
            h,
            family,
        );
        if (family.length > MAX_FAMILY) {
            family = family.slice(0, MAX_FAMILY);
            yield snap(
                `The family exceeded the ${MAX_FAMILY}-set cap, so this run stops with a partial family.`,
                7,
                h,
                family,
                { capped: true },
            );
            return;
        }
    }

    // ---- Lines 7-8: the answer. ----
    yield snap(
        `All hyperedges processed – ${family.length} minimal transversal(s) remain.`,
        7,
        -1,
        family,
    );
    yield snap(
        `Done: {${family.map((set) => `{${set.map((v) => vertices[v]).join(",")}}`).join(", ")}}.`,
        8,
        -1,
        family,
    );
}

/** The hypergraph transversal module, registered with the engine. */
const module: AlgorithmModule = {
    id: "hypergraph-transversal",
    name: "Hypergraph Transversal",
    category: "graph",
    complexity: { time: "O(m · |T| · |H| · n)", space: "O(|T| · n)" },
    defaultInput: {
        hyperedges: [
            ["A", "B"],
            ["B", "C"],
            ["A", "C"],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the hypergraph H = {H1, …, Hm}",
        "T ← {∅} (start with the empty transversal)",
        "for each hyperedge H in order",
        "  classify each transversal X in T: does X meet H?",
        "  if X meets H, keep X",
        "  if X misses H, add X ∪ {v} for every v in H",
        "  T ← the minimal sets of the result (drop supersets)",
        "after the last hyperedge, T is the family of minimal transversals",
        "done: report every minimal hitting set",
    ],
    education: {
        intuition:
            "Growing a hitting set one hyperedge at a time is easy: if the current set already touches the new edge, keep it; otherwise it must be repaired, and the cheapest repair is to add one vertex from that edge. Trying every vertex produces a family of candidates, and discarding any candidate that contains a smaller one keeps the family minimal. After every edge has been handled, the survivors hit everything and none can be shrunk.",
        invariants: [
            "After processing the first k hyperedges, every set in T meets those k edges.",
            "T contains no set that is a superset of another set in T.",
            "Every minimal transversal of the first k edges is either in T or contains a set of T.",
        ],
        correctness:
            "The invariant is maintained by the update: a set that meets the new edge stays valid, and a set that misses it must gain at least one vertex of that edge, which is exactly the extension step. Minimization cannot lose a minimal transversal because any discarded set strictly contains a kept one, which is already a transversal of the same edges. At the end T consists of valid transversals with no containment, so each is minimal, and the invariant guarantees that every minimal transversal of the whole hypergraph is represented.",
        complexityRationale:
            "The family size can grow by a factor of at most the largest hyperedge per step, so the intermediate family is bounded by the product of edge sizes. Each step scans every set against every edge vertex, O(|T|·|H|), and minimization compares pairs of sets, O(|T|^2·n). Storing the family costs O(|T|·n).",
        uses: [
            "Enumerating candidate keys in relational databases",
            "Diagnosis and minimal conflict sets in constraint systems",
            "Dualizing monotone Boolean formulas",
            "Computing minimal vertex covers of hypergraphs",
        ],
        references: [
            "C. Berge, Hypergraphs: Combinatorics of Finite Sets, North-Holland, 1989",
            "T. Eiter and G. Gottlob, Identifying the minimal transversals of a hypergraph, JCSS, 1995",
            "L. Khachiyan, E. Boros, K. Elbassioni, and V. Gurvich, An efficient implementation of the dualization problem, 2006",
        ],
        workedExample:
            "On the triangle hyperedges {A,B}, {B,C}, {A,C}: start with {∅}. The first edge forces {A} and {B}. The second edge keeps {B} and repairs {A} into {A,B} and {A,C}; after minimization {B} removes {A,B}, leaving {B} and {A,C}. The third edge keeps {A,C} and repairs {B} into {A,B} and {B,C}. The three minimal transversals are {A,B}, {A,C}, and {B,C}.",
    },
};

export default module;
