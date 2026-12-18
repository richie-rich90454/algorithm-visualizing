/**
 * clique-graph.ts - Build and iterate the clique graph.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The clique graph K(G) has one vertex per maximal clique of G, and two of its
 * vertices are joined exactly when the corresponding cliques share a vertex of
 * G. Starting from an input graph, this module enumerates maximal cliques,
 * builds K(G), and repeats the construction. Because the graphs stay small, the
 * sequence of clique graphs is tracked until it repeats, which exposes either a
 * fixed point or a cycle. Clique graphs are a classical example of a graph
 * operator whose iteration is not monotone.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * V^2) per iteration for the exhaustive clique search
 *   Space: O(V + E) for one graph plus the recorded orbit
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cliques being created are ORANGE (visited).
 *   - Two cliques that share a vertex light their edge CYAN (path).
 *   - The final orbit is drawn GREEN (sorted) when it repeats.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge of G lies in some maximal clique.
 *   - K(G) is connected when G is connected.
 *   - The orbit of K is eventually periodic.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Map<string, Set<string>>;

const MAX_VERTICES = 16;

function buildGraph(raw: Record<string, string[]>): { labels: string[]; adjacency: Adjacency } {
    const labels = [
        ...new Set([...Object.keys(raw), ...Object.values(raw).flat().map(String)]),
    ].sort();
    const adjacency: Adjacency = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [source, targets] of Object.entries(raw)) {
        for (const target of targets) {
            if (source === target || !adjacency.has(source) || !adjacency.has(target)) {
                continue;
            }
            adjacency.get(source)?.add(target);
            adjacency.get(target)?.add(source);
        }
    }
    return { labels, adjacency };
}

function maximalCliques(labels: string[], adjacency: Adjacency): string[][] {
    const out: string[][] = [];
    const n = labels.length;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const subset = labels.filter((_, i) => (mask & (1 << i)) !== 0);
        if (subset.length === 0) {
            continue;
        }
        let clique = true;
        for (let i = 0; i < subset.length && clique; i += 1) {
            for (let j = i + 1; j < subset.length; j += 1) {
                if (!adjacency.get(subset[i] as string)?.has(subset[j] as string)) {
                    clique = false;
                    break;
                }
            }
        }
        if (!clique) {
            continue;
        }
        const maximal = labels.every(
            (outside) =>
                subset.includes(outside) ||
                !subset.every((member) => adjacency.get(outside)?.has(member)),
        );
        if (maximal) {
            out.push(subset);
        }
    }
    return out;
}

function canonical(cliques: string[][]): string {
    return JSON.stringify(
        cliques
            .map((clique) => [...clique].sort())
            .sort((a, b) => a.join().localeCompare(b.join())),
    );
}

function edgesOf(labels: string[], adjacency: Adjacency): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (const u of labels) {
        for (const v of adjacency.get(u) ?? []) {
            if (u >= v) {
                continue;
            }
            edges.push({
                id: `edge-${u}-${v}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const raw = task.graph ?? { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] };
    const start = buildGraph(raw);

    let step = 0;
    const orbit: string[] = [];
    const orbitSizes: number[] = [];
    let fixedPoint = false;
    let period = 0;
    let capped = false;

    let currentLabels = start.labels;
    let currentAdjacency = start.adjacency;

    const plainFrame = (
        labels: string[],
        adjacency: Adjacency,
        description: string,
        line: number,
        meta: Record<string, MetaValue>,
        stateOf: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeGraphNodes(labels).map((node) => ({
            ...node,
            state: stateOf.get(String(node.value)) ?? "unvisited",
        })),
        edges: edgesOf(labels, adjacency).map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    const cliqueFrame = (
        cliques: string[][],
        connected: Array<[number, number]>,
        description: string,
        line: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const labels = cliques.map((_, i) => `q${i}`);
        const entities: VisualEntity[] = makeGraphNodes(labels).map((node, i) => {
            const index = Number(String(node.value).slice(1));
            const state: EntityState = connected.some(([a, b]) => a === index || b === index)
                ? "path"
                : "visited";
            return {
                ...node,
                label: `{${(cliques[i] ?? []).join(",")}}`,
                state,
                metadata: { ...node.metadata, members: (cliques[i] ?? []).join(",") },
            };
        });
        const edges: VisualEdge[] = connected.map(([a, b]) => ({
            id: `edge-q${a}-q${b}`,
            sourceId: `node-q${a}`,
            targetId: `node-q${b}`,
            label: "",
            state: "path",
            directed: false,
        }));
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield plainFrame(
        start.labels,
        start.adjacency,
        `Read a graph on ${start.labels.length} vertices and ${edgesOf(start.labels, start.adjacency).length} edges.`,
        0,
        { vertices: start.labels.length },
    );
    step += 1;

    for (let iteration = 0; iteration < 8; iteration += 1) {
        if (currentLabels.length > MAX_VERTICES) {
            yield plainFrame(
                currentLabels,
                currentAdjacency,
                `Input has ${currentLabels.length} vertices; the exhaustive clique search is capped at ${MAX_VERTICES}, so the orbit is undecided.`,
                6,
                { capped: true, repeatedAt: -1, period: 0 },
            );
            step += 1;
            capped = true;
            break;
        }
        const cliques = maximalCliques(currentLabels, currentAdjacency);
        const signature = canonical(cliques);
        const previous = orbit.indexOf(signature);
        if (previous !== -1) {
            period = orbit.length - previous;
            fixedPoint = period === 1;
            yield plainFrame(
                currentLabels,
                currentAdjacency,
                `Signature repeats from step ${previous}: stop with period ${period}.`,
                6,
                { repeatedAt: previous, period },
            );
            step += 1;
            break;
        }
        orbit.push(signature);
        orbitSizes.push(cliques.length);

        yield plainFrame(
            currentLabels,
            currentAdjacency,
            `Iteration ${iteration}: found ${cliques.length} maximal clique(s): ${cliques.map((c) => `{${c.join(",")}}`).join(" ")}.`,
            1,
            { iteration, cliques: cliques.map((c) => c.join(",")) },
        );
        step += 1;

        yield cliqueFrame(cliques, [], "Create one clique-graph vertex per maximal clique.", 2, {
            iteration,
            cliqueCount: cliques.length,
        });
        step += 1;

        const connected: Array<[number, number]> = [];
        for (let i = 0; i < cliques.length; i += 1) {
            for (let j = i + 1; j < cliques.length; j += 1) {
                const shared = (cliques[i] ?? []).filter((v) => (cliques[j] ?? []).includes(v));
                if (shared.length > 0) {
                    connected.push([i, j]);
                    yield cliqueFrame(
                        cliques,
                        [...connected],
                        `Cliques {${(cliques[i] ?? []).join(",")}} and {${(cliques[j] ?? []).join(",")}} share ${shared.join(", ")}, so join them.`,
                        3,
                        { iteration, shared: shared.join(",") },
                    );
                    step += 1;
                }
            }
        }

        yield cliqueFrame(
            cliques,
            connected,
            `Record the clique graph: ${cliques.length} vertices and ${connected.length} edges.`,
            4,
            { iteration, cliqueGraphEdges: connected.length },
        );
        step += 1;

        const nextLabels = cliques.map((_, i) => `q${i}`);
        const nextAdjacency: Adjacency = new Map(
            nextLabels.map((label) => [label, new Set<string>()]),
        );
        for (const [a, b] of connected) {
            nextAdjacency.get(`q${a}`)?.add(`q${b}`);
            nextAdjacency.get(`q${b}`)?.add(`q${a}`);
        }

        yield plainFrame(
            nextLabels,
            nextAdjacency,
            `Continue the iteration on the new clique graph with ${nextLabels.length} vertices.`,
            5,
            { iteration, nextVertices: nextLabels.length },
        );
        step += 1;

        currentLabels = nextLabels;
        currentAdjacency = nextAdjacency;
    }

    if (period === 0 && !capped) {
        yield plainFrame(
            currentLabels,
            currentAdjacency,
            "No repeated signature within the iteration limit.",
            6,
            { repeatedAt: -1, period: 0 },
        );
        step += 1;
    }

    yield plainFrame(
        currentLabels,
        currentAdjacency,
        capped
            ? `The orbit is undecided after ${orbit.length} iteration(s): the clique search was capped.`
            : fixedPoint
              ? `The orbit reaches a fixed point after ${orbit.length} distinct clique graph(s).`
              : period > 0
                ? `The orbit enters a cycle of period ${period} after ${orbit.length} distinct clique graph(s).`
                : `The orbit did not repeat within ${orbit.length} iteration(s).`,
        7,
        {
            orbit: orbitSizes,
            fixedPoint,
            period,
            iterations: orbit.length,
            capped,
        },
        new Map(currentLabels.map((label) => [label, "sorted" as EntityState])),
    );
}

const module: AlgorithmModule = {
    id: "clique-graph",
    name: "Clique Graph Iteration",
    category: "graph",
    complexity: { time: "O(2^V · V^2) per iteration", space: "O(V + E)" },
    defaultInput: { graph: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] } },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and its vertices",
        "enumerate the maximal cliques by exhaustive search",
        "create one clique-graph vertex per maximal clique",
        "join two clique vertices when their cliques share a vertex",
        "record the resulting clique graph",
        "repeat the construction on the new graph",
        "stop when a graph signature repeats",
        "report the orbit sizes and whether it is a fixed point or a cycle",
    ],
    education: {
        intuition:
            "A maximal clique is a densest local patch of the graph. The clique graph turns those patches into vertices and remembers which patches overlap. Iterating the operator asks what the graph looks like at a coarser scale, and the answer can settle down or start cycling, which is why the signature of each step is tracked.",
        invariants: [
            "Every maximal clique of the current graph becomes exactly one vertex.",
            "Two clique-graph vertices are adjacent exactly when their cliques intersect.",
            "The orbit stores one canonical signature per distinct graph reached.",
        ],
        correctness:
            "The exhaustive search tests every vertex subset for the clique property and keeps only those not contained in a larger clique, so it returns exactly the maximal cliques. The intersection test builds the clique graph by definition. Since the state space of labeled graphs on a bounded vertex set is finite, repeating signatures must occur, and the recorded period is the length of the eventual cycle; period one means a fixed point.",
        complexityRationale:
            "There are 2^V vertex subsets, and testing one subset for being a clique and maximal costs O(V^2), which dominates one iteration. Building the clique graph then costs O(C^2) for C cliques. Only the current graph and a short orbit are stored, so space stays O(V + E) plus the orbit signatures.",
        uses: [
            "Studying iterated graph operators in structural graph theory",
            "Detecting hierarchical overlap between clusters",
            "Teaching how a graph transformation can cycle instead of converging",
        ],
        references: [
            "Prisner, Graph Dynamics, CRC Press, chapter on clique graphs",
            "Brandstadt, Le and Spinrad, Graph Classes: A Survey, section on clique graphs",
        ],
        workedExample:
            "For the path A-B-C-D the maximal cliques are {A,B}, {B,C}, {C,D}, so the clique graph is the path on three vertices. Repeating gives a two-vertex path, then a single vertex, which stays a single vertex: a fixed point of period one.",
    },
};

export default module;
