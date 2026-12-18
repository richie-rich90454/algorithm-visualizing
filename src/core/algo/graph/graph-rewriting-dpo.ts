/**
 * graph-rewriting-dpo.ts - Double-Pushout Graph Rewriting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph rewriting rule is a span L <- K -> R: a left-hand side L that must be
 * found, an interface K that survives the rewrite, and a right-hand side R
 * that is glued back. The double-pushout (DPO) construction finds an
 * injective match of L in the host graph, checks the dangling condition (a
 * deleted vertex may not keep an edge that the rule does not delete), deletes
 * L minus K, and adds R minus K. This is the algebraic foundation of graph
 * grammars, model transformation, and graph-based programming languages.
 *
 * The implementation uses the identity morphism for K: interface vertex and
 * edge names are shared with L and R.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|V_L|! |V|^|V_L| + E) - injective matches, filtered by edges
 *   Space: O(V + E) for the host graph and one candidate match
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matched left-hand vertices are YELLOW (comparing).
 *   - Matched edges are BLUE (active).
 *   - A vertex that violates the dangling condition is RED (error).
 *   - The interface is ORANGE (highlight) and added elements are ORANGE.
 *   - The final rewritten graph is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The match is injective, so distinct left vertices map to distinct hosts.
 *   - The dangling condition guarantees that deletion is well defined.
 *   - Interface elements are never deleted, so K embeds in the result.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface RuleGraph {
    vertices: string[];
    edges: Array<[string, string]>;
}

interface RewriteRule {
    left: RuleGraph;
    interfaceGraph: RuleGraph;
    right: RuleGraph;
}

interface RewriteTask {
    graph?: RuleGraph;
    rule?: RewriteRule;
}

const DEFAULT_HOST: RuleGraph = {
    vertices: ["A", "B", "C", "D", "E"],
    edges: [
        ["A", "B"],
        ["B", "C"],
        ["C", "A"],
        ["C", "D"],
        ["D", "E"],
    ],
};
const DEFAULT_RULE: RewriteRule = {
    left: { vertices: ["x", "y"], edges: [["x", "y"]] },
    interfaceGraph: { vertices: ["x"], edges: [] },
    right: { vertices: ["x", "z"], edges: [["x", "z"]] },
};

const edgeKey = (u: string, v: string): string => (u < v ? `${u}|${v}` : `${v}|${u}`);

const MAX_LEFT_VERTICES = 5;
const MAX_HOST_VERTICES = 10;

function normalize(graph: RuleGraph): RuleGraph {
    const vertices = [...new Set((graph.vertices ?? []).map((value) => String(value)))];
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const [a, b] of graph.edges ?? []) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) {
            continue;
        }
        const key = edgeKey(u, v);
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push(u < v ? [u, v] : [v, u]);
    }
    return { vertices, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RewriteTask | null) ?? {};
    const host = normalize(task.graph ?? DEFAULT_HOST);
    const rawRule = task.rule ?? DEFAULT_RULE;
    const left = normalize(rawRule.left);
    const keep = normalize(rawRule.interfaceGraph);
    const right = normalize(rawRule.right);
    const keepVertices = new Set(keep.vertices.filter((vertex) => left.vertices.includes(vertex)));
    const keepEdges = new Set(keep.edges.map(([u, v]) => edgeKey(u, v)));

    let currentVertices = [...host.vertices];
    let currentEdges: Array<[string, string]> = host.edges.map(([u, v]) => [u, v]);
    const nodeState = new Map<string, EntityState>();
    const edgeState = new Map<string, EntityState>();
    for (const vertex of currentVertices) {
        nodeState.set(vertex, "unvisited");
    }
    for (const [u, v] of currentEdges) {
        edgeState.set(edgeKey(u, v), "idle");
    }
    let step = 0;

    const hasEdge = (edges: Array<[string, string]>, u: string, v: string): boolean =>
        edges.some(([a, b]) => edgeKey(a, b) === edgeKey(u, v));

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = currentVertices.map((vertex) => ({
            id: `node-${vertex}`,
            type: "node" as const,
            label: vertex,
            value: vertex,
            state: nodeState.get(vertex) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: vertex },
        }));
        const visualEdges: VisualEdge[] = currentEdges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: edgeState.get(edgeKey(u, v)) ?? "idle",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const resetStates = (): void => {
        for (const vertex of currentVertices) {
            nodeState.set(vertex, "visited");
        }
        for (const [u, v] of currentEdges) {
            edgeState.set(edgeKey(u, v), "idle");
        }
    };

    if (left.vertices.length > MAX_LEFT_VERTICES || host.vertices.length > MAX_HOST_VERTICES) {
        yield snapshot(
            `Match search skipped: ${left.vertices.length} left vertices over ${host.vertices.length} host vertices exceeds the cap.`,
            0,
            {
                hostVertices: host.vertices.length,
                leftVertices: left.vertices.length,
                rewritten: "undecided",
                capped: true,
            },
        );
        return;
    }

    const matches: Array<Map<string, string>> = [];
    const match = new Map<string, string>();
    const used = new Set<string>();
    const search = (i: number): void => {
        if (i === left.vertices.length) {
            matches.push(new Map(match));
            return;
        }
        const vertex = left.vertices[i] as string;
        for (const target of host.vertices) {
            if (used.has(target)) {
                continue;
            }
            match.set(vertex, target);
            used.add(target);
            search(i + 1);
            used.delete(target);
            match.delete(vertex);
        }
    };
    search(0);
    const edgePreserving = matches.filter((candidate) =>
        left.edges.every(([u, v]) =>
            hasEdge(host.edges, candidate.get(u) as string, candidate.get(v) as string),
        ),
    );

    yield snapshot(
        `Read the host graph (${host.vertices.length} vertices, ${host.edges.length} edges) and the rule L <- K -> R.`,
        0,
        {
            hostVertices: host.vertices.length,
            hostEdges: host.edges.length,
            leftVertices: left.vertices.length,
            rightVertices: right.vertices.length,
        },
    );

    let chosen: Map<string, string> | null = null;
    for (const candidate of edgePreserving) {
        resetStates();
        for (const [name, target] of candidate) {
            nodeState.set(target, "comparing");
        }
        for (const [u, v] of left.edges) {
            edgeState.set(
                edgeKey(candidate.get(u) as string, candidate.get(v) as string),
                "active",
            );
        }
        yield snapshot(
            `Match L: ${left.vertices.map((vertex) => `${vertex}->${candidate.get(vertex)}`).join(", ")}.`,
            1,
            { match: Object.fromEntries(candidate) },
        );

        const matchedEdges = new Set(
            left.edges.map(([u, v]) =>
                edgeKey(candidate.get(u) as string, candidate.get(v) as string),
            ),
        );
        const deletedVertices = left.vertices
            .filter((vertex) => !keepVertices.has(vertex))
            .map((vertex) => candidate.get(vertex) as string);
        let dangling = false;
        for (const vertex of deletedVertices) {
            for (const [u, v] of host.edges) {
                if ((u === vertex || v === vertex) && !matchedEdges.has(edgeKey(u, v))) {
                    dangling = true;
                }
            }
        }
        if (dangling) {
            for (const vertex of deletedVertices) {
                nodeState.set(vertex, "error");
            }
            yield snapshot(
                `Reject: deleting ${deletedVertices.join(", ")} would leave an unmatched edge dangling.`,
                2,
                { match: Object.fromEntries(candidate), dangling: true },
            );
            continue;
        }
        yield snapshot("The dangling condition holds for this match.", 2, {
            match: Object.fromEntries(candidate),
            dangling: false,
        });

        if (chosen !== null) {
            continue;
        }
        chosen = candidate;

        const deleted = new Set(deletedVertices);
        currentVertices = currentVertices.filter((vertex) => !deleted.has(vertex));
        const deletedEdges = new Set(
            left.edges
                .filter(([u, v]) => !keepEdges.has(edgeKey(u, v)))
                .map(([u, v]) => edgeKey(candidate.get(u) as string, candidate.get(v) as string)),
        );
        currentEdges = currentEdges.filter(
            ([u, v]) => !deleted.has(u) && !deleted.has(v) && !deletedEdges.has(edgeKey(u, v)),
        );
        for (const vertex of deleted) {
            nodeState.delete(vertex);
        }
        resetStates();
        yield snapshot(
            `Delete L minus K: removed ${deletedVertices.join(", ") || "no vertices"} and ${deletedEdges.size} edge(s).`,
            3,
            { deletedVertices: [...deleted], deletedEdges: deletedEdges.size },
        );

        for (const vertex of keepVertices) {
            const target = candidate.get(vertex);
            if (target !== undefined && currentVertices.includes(target)) {
                nodeState.set(target, "highlight");
            }
        }
        yield snapshot(
            `Keep the interface K: ${[...keepVertices].map((vertex) => candidate.get(vertex)).join(", ")}.`,
            4,
            {
                interfaceVertices: [...keepVertices],
                kept: [...keepVertices].map((vertex) => candidate.get(vertex) ?? ""),
            },
        );

        const fresh = new Map<string, string>();
        for (const vertex of right.vertices) {
            if (keepVertices.has(vertex)) {
                fresh.set(vertex, candidate.get(vertex) as string);
            } else {
                let name = vertex;
                let suffix = 1;
                while (currentVertices.includes(name)) {
                    name = `${vertex}_${suffix}`;
                    suffix += 1;
                }
                currentVertices.push(name);
                nodeState.set(name, "highlight");
                fresh.set(vertex, name);
            }
        }
        for (const [u, v] of right.edges) {
            if (keepEdges.has(edgeKey(u, v))) {
                continue;
            }
            const a = fresh.get(u) as string;
            const b = fresh.get(v) as string;
            if (a === b || hasEdge(currentEdges, a, b)) {
                continue;
            }
            currentEdges.push(a < b ? [a, b] : [b, a]);
            edgeState.set(edgeKey(a, b), "active");
        }
        yield snapshot("Add R minus K to the interface.", 5, {
            addedVertices: [...fresh.values()].filter((name) => !host.vertices.includes(name)),
            vertices: currentVertices.length,
            edges: currentEdges.length,
        });

        yield snapshot("Record the rewritten graph.", 6, {
            resultVertices: [...currentVertices].sort(),
            resultEdges: currentEdges.map(([u, v]) => edgeKey(u, v)).sort(),
        });
        break;
    }

    for (const vertex of currentVertices) {
        nodeState.set(vertex, "sorted");
    }
    for (const [u, v] of currentEdges) {
        edgeState.set(edgeKey(u, v), "path");
    }
    yield snapshot(
        chosen === null
            ? `Done: no valid match, the graph is unchanged (${currentVertices.length} vertices, ${currentEdges.length} edges).`
            : `Done: the rewritten graph has ${currentVertices.length} vertices and ${currentEdges.length} edges.`,
        7,
        {
            rewritten: chosen !== null,
            resultVertices: [...currentVertices].sort(),
            resultEdges: currentEdges.map(([u, v]) => edgeKey(u, v)).sort(),
            matches: edgePreserving.length,
        },
    );
}

const module: AlgorithmModule = {
    id: "graph-rewriting-dpo",
    name: "Graph Rewriting (Double Pushout)",
    category: "graph",
    complexity: { time: "O(|V_L|! |V|^|V_L| + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_HOST, rule: DEFAULT_RULE },
    visualType: "graph",
    run,
    pseudocode: [
        "read the host graph and the rule L <- K -> R",
        "find an injective match of L in the host graph",
        "check the dangling condition at every deleted vertex",
        "delete the matched part of L that is not in K",
        "keep the interface K in place",
        "add a fresh copy of R minus K",
        "record the rewritten graph",
        "done: the resulting graph",
    ],
    education: {
        intuition:
            "A rewrite rule is a stencil: the left side says what to look for, the middle says what must survive, and the right side says what to draw instead. Matching the stencil onto the host graph is like finding a shape on a page. Before erasing the left side, the dangling check makes sure no outside edge is left pointing at a vertex that is about to disappear.",
        invariants: [
            "The match is injective, so two left vertices never share a host vertex.",
            "Every edge of L is present between the matched host vertices.",
            "Vertices in the interface K are never deleted, so K embeds in the result.",
        ],
        correctness:
            "For a valid match, L minus K is removed and R minus K is added along the shared interface, which is exactly the double-pushout construction. The dangling condition is necessary and sufficient for the deletion to be a well-defined graph morphism: any edge incident to a deleted vertex must already belong to the matched left side. Because the implementation only accepts matches that pass both the edge-preservation and dangling checks, the recorded result is a legal DPO rewrite.",
        complexityRationale:
            "There are at most |V| choices for each of the |V_L| left vertices, giving O(|V|^|V_L|) candidate injections, and each is filtered by scanning the left edges. Copying and filtering the host graph after a match costs O(V + E). The working memory is the host graph plus one match map, O(V + E), while the frames are precomputed by the engine.",
        uses: [
            "Model transformation in software engineering",
            "Graph grammars and visual programming languages",
            "Chemical graph rewriting and rule-based simulation",
        ],
        references: [
            "H. Ehrig, K. Ehrig, U. Prange, and G. Taentzer, Fundamentals of Algebraic Graph Transformation, Springer, 2006",
            "A. Corradini, U. Montanari, F. Rossi, H. Ehrig, R. Heckel, and M. Löwe, Algebraic approaches to graph transformation, in Handbook of Graph Grammars and Computing by Graph Transformation, World Scientific, 1997",
            "G. Rozenberg (ed.), Handbook of Graph Grammars and Computing by Graph Transformation, World Scientific, 1997",
        ],
        workedExample:
            "On a triangle A-B-C with pendant C-D-E, the rule matches x->D, y->E. Deleting y = E is legal because E has only the matched edge D-E. The result keeps the triangle, the edge C-D, and adds z attached to D, giving A, B, C, D, z with edges A-B, B-C, C-A, C-D, D-z. Matching x->C, y->D is rejected because D keeps the unmatched edge D-E.",
    },
};

export default module;
