/**
 * self-complementary-graph-recognition.ts - Self-Complementary Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is self-complementary when it is isomorphic to its complement: some
 * permutation maps every edge to a non-edge and every non-edge to an edge.
 * Necessarily n = 0 or 1 mod 4, because the number of edges must be half of
 * n(n-1)/2. The module checks that condition, builds the complement, matches
 * vertices by the required degree n - 1 - deg(v), and backtracks over
 * consistent images.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! * n^2) worst case for the backtracking over permutations
 *   Space: O(n^2) for the two adjacency matrices and the mapping
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being mapped is YELLOW (comparing).
 *   - Mapped vertices are BLUE (visited).
 *   - A successful permutation is GREEN (sorted) at the end.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_ADJACENCY: Adjacency = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.adjacency ?? DEFAULT_ADJACENCY;
    const labels = [
        ...new Set([
            ...Object.keys(adjacency),
            ...Object.values(adjacency)
                .flat()
                .map((value) => String(value)),
        ]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const edge = labels.map(() => labels.map(() => false));
    for (const [from, targets] of Object.entries(adjacency)) {
        const a = index.get(from);
        if (a === undefined) continue;
        for (const target of targets) {
            const b = index.get(String(target));
            if (b === undefined || a === b) continue;
            (edge[a] as boolean[])[b] = true;
            (edge[b] as boolean[])[a] = true;
        }
    }
    const hasEdge = (a: number, b: number): boolean => (edge[a] as boolean[])[b] ?? false;
    const degree = labels.map((_, i) =>
        labels.reduce((count, __, j) => count + (hasEdge(i, j) ? 1 : 0), 0),
    );
    const complement = labels.map((_, i) => labels.map((__, j) => i !== j && !hasEdge(i, j)));

    const nodes = makeGraphNodes(labels);
    const images = new Array<number>(n).fill(-1);
    const used = new Array<boolean>(n).fill(false);
    let result = false;
    let mapping: number[] = [];
    let checks = 0;
    let current = -1;
    let lastCheck: boolean | null = null;
    let step = 0;
    let emitted = 0;
    // shortcut: the isomorphism search is n! in the worst case, so cap the work.
    const MAX_WORK = 20000;
    let work = 0;
    let exhausted = false;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue = {},
    ): VisualFrame => {
        const entities = nodes.map((node, i) => {
            let state: EntityState = "unvisited";
            if (images[i] >= 0) state = "visited";
            if (i === current) state = "comparing";
            if (result && images[i] >= 0) state = "sorted";
            return {
                ...node,
                label: images[i] >= 0 ? `${node.label}->${labels[images[i]]}` : node.label,
                state,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: labels.flatMap((a, i) =>
                labels
                    .map((b, j) => ({ b, j }))
                    .filter(({ j }) => j > i && hasEdge(i, j))
                    .map(({ b, j }) => ({
                        id: `edge-${a}-${b}`,
                        sourceId: `node-${a}`,
                        targetId: `node-${b}`,
                        label: "",
                        state: "idle" as EntityState,
                        directed: false,
                    })),
            ),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                result,
                mapping: mapping.map((image, vertex) => `${labels[vertex]}->${labels[image]}`),
                checks,
                lastCheck: lastCheck === null ? null : lastCheck,
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    const emit = function* (
        description: string,
        line: number,
        meta: MetaValue = {},
    ): Generator<VisualFrame, void, unknown> {
        if (emitted < 300) {
            emitted += 1;
            yield snap(description, line, meta);
        }
    };

    const feasible = n % 4 === 0 || n % 4 === 1;
    yield* emit(
        `Degrees [${degree.join(", ")}]; self-complementary needs n = 0 or 1 mod 4, here n = ${n}.`,
        0,
        { feasible },
    );
    if (!feasible) {
        yield { ...snap(`Done: no self-complementary permutation exists for n = ${n}.`, 6) };
        return;
    }

    yield* emit("Build the complement graph: edges become non-edges and vice versa.", 1);

    const candidates = labels.map((_, i) =>
        labels.map((__, j) => j).filter((j) => degree[j] === n - 1 - (degree[i] as number)),
    );
    for (let i = 0; i < n; i += 1) {
        current = i;
        yield* emit(
            `${labels[i]} has degree ${degree[i]} and can map only to degree ${n - 1 - (degree[i] as number)}: {${(candidates[i] ?? []).map((j) => labels[j]).join(", ")}}.`,
            2,
        );
    }
    current = -1;

    function* search(position: number): Generator<VisualFrame, boolean, unknown> {
        if (work >= MAX_WORK) {
            exhausted = true;
            return false;
        }
        work += 1;
        if (position >= n) {
            result = true;
            mapping = [...images];
            yield* emit("Every vertex is mapped consistently; the graph is self-complementary.", 5);
            return true;
        }
        const vertex = position;
        for (const image of candidates[vertex] ?? []) {
            if (used[image]) continue;
            images[vertex] = image;
            used[image] = true;
            current = vertex;
            yield* emit(`Try mapping ${labels[vertex]} to ${labels[image]}.`, 3, {
                vertex: labels[vertex],
                image: labels[image],
            });

            let consistent = true;
            for (let other = 0; other < vertex; other += 1) {
                checks += 1;
                const mapped = images[other] as number;
                if (hasEdge(vertex, other) === hasEdge(image, mapped)) {
                    consistent = false;
                    break;
                }
            }
            lastCheck = consistent;
            yield* emit(
                consistent
                    ? `The partial map is consistent: edges and non-edges are swapped correctly.`
                    : `Reject ${labels[vertex]}->${labels[image]}: a pair keeps its edge status instead of swapping it.`,
                4,
                { vertex: labels[vertex], image: labels[image], consistent },
            );

            if (consistent && (yield* search(position + 1))) return true;
            images[vertex] = -1;
            used[image] = false;
        }
        current = -1;
        return false;
    }

    yield* search(0);

    const finalMap = result ? mapping : images;
    yield {
        ...snap(
            result
                ? `Done: the graph is self-complementary under ${mapping.map((image, vertex) => `${labels[vertex]}->${labels[image]}`).join(", ")}.`
                : exhausted
                  ? "Done: search budget exhausted without deciding self-complementarity."
                  : "Done: no permutation swaps every edge with a non-edge.",
            6,
        ),
        entities: nodes.map((node, i) => ({
            ...node,
            label:
                finalMap[i] !== undefined && finalMap[i] >= 0
                    ? `${node.label}->${labels[finalMap[i] as number]}`
                    : node.label,
            state: result ? ("sorted" as EntityState) : ("error" as EntityState),
        })),
    };
}

const module: AlgorithmModule = {
    id: "self-complementary-graph-recognition",
    name: "Self-Complementary Graph Recognition",
    category: "graph",
    complexity: { time: "O(n! * n^2)", space: "O(n^2)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "compute degrees; self-complementary needs n = 0 or 1 mod 4",
        "build the complement graph",
        "match vertices by degree: v can map only to degree n - 1 - deg(v)",
        "assign images one vertex at a time by backtracking",
        "reject a partial map when an edge stays an edge (or a non-edge stays one)",
        "if every vertex is mapped, the graph is self-complementary",
        "done: report whether a self-complementary permutation exists",
    ],
    education: {
        intuition:
            "A self-complementary graph looks like its own opposite: relabeling the vertices turns every edge into a gap and every gap into an edge. Half of all possible edges must be present, which is why the vertex count has to be 0 or 1 mod 4. Finding the relabeling is an isomorphism search between the graph and its complement.",
        invariants: [
            "Every partial map assigns distinct images.",
            "Each mapped vertex has degree n - 1 - deg(original), matching the complement's degree.",
            "For every mapped pair, exactly one of the original pair and the image pair is an edge.",
        ],
        correctness:
            "The backtracking enumerates all degree-compatible injective maps and rejects any partial map that fails the edge-swapping condition on an already mapped pair. That condition is necessary, and when all vertices are mapped it is exactly the definition of an isomorphism to the complement. Hence a reported success is a valid witness, and exhausting the search without one proves none exists.",
        complexityRationale:
            "There are at most n! permutations, and each consistency check compares up to n pairs, giving O(n! * n^2) in the worst case. Degree matching prunes heavily in practice. The adjacency, complement, and mapping each use O(n^2) or O(n) space.",
        uses: [
            "Recognizing graphs that are isomorphic to their complement",
            "Constructing Ramsey-style examples where edges and non-edges look alike",
            "Teaching backtracking with strong degree pruning",
        ],
        references: [
            "Read, On the number of self-complementary graphs and digraphs, Journal of the London Mathematical Society 1963",
            "Colbourn and Colbourn, Graph isomorphism and self-complementary graphs, 1978",
        ],
        workedExample:
            "The 4-vertex path A-B-C-D has degrees 1, 2, 2, 1. Mapping A to B and B to D is consistent, and extending it maps C to A and D to C. Every path edge becomes a diagonal non-edge and the diagonals become path edges, so the path is self-complementary. A triangle fails immediately because n = 3 is neither 0 nor 1 mod 4.",
    },
};

export default module;
