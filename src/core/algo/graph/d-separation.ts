/**
 * d-separation.ts – Conditional Independence in a Bayesian Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two vertex sets X and Y are d-separated by Z in a directed acyclic graph
 * when every path between them is blocked. A path is blocked at a collider
 * (two arrows meeting head to head) unless the collider or one of its
 * descendants is in Z; every other vertex blocks a path exactly when it is in
 * Z. This is the graph-theoretic test behind conditional independence in
 * Bayesian networks.
 *
 * The classic algorithm avoids reasoning about paths one by one. It first
 * restricts the DAG to the ancestors of X, Y, and Z, then moralizes that
 * subgraph (undirect every edge and marry every pair of parents), deletes Z,
 * and asks whether any vertex of X can still reach a vertex of Y. A path
 * survives moralization exactly when it is an unblocked path, which is why the
 * reachability answer is the d-separation answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) for the ancestor walk, moralization, and search
 *   Space: O(V + E) for the adjacency, ancestor set, and moral graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - X vertices are PURPLE (pivot), Y vertices are CYAN (highlight).
 *   - Z vertices turn RED (error) when they are deleted.
 *   - Original arcs stay dark; moral edges added between parents are BLUE.
 *   - Vertices reached by the final search are ORANGE (visited), and a
 *     found path is drawn CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - d-separation is symmetric in X and Y.
 *   - Conditioning on a collider can open a path, unlike conditioning on a
 *     chain or fork vertex.
 *   - In a DAG, d-separation implies conditional independence for every
 *     distribution that factorizes according to the graph.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualFrame,
} from "@/types";
import { makeGraphNodes } from "./graph-util";

type Arc = [string, string];

interface DSepInput {
    edges?: Arc[];
    x?: string[];
    y?: string[];
    z?: string[];
}

const DEFAULT_EDGES: Arc[] = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
    ["D", "E"],
];

function unique(list: string[]): string[] {
    return [...new Set(list)];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DSepInput | null) ?? {};
    const arcs = task.edges ?? DEFAULT_EDGES;
    const x = unique(task.x ?? ["B"]);
    const y = unique(task.y ?? ["C"]);
    const z = unique(task.z ?? ["A"]);

    const vertices = unique([...arcs.flatMap(([a, b]) => [a, b]), ...x, ...y, ...z]).sort();
    const nodes = makeGraphNodes(vertices);

    const parents = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const children = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const [a, b] of arcs) {
        if (a === b || !parents.has(b) || !children.has(a)) {
            continue;
        }
        parents.get(b)?.push(a);
        children.get(a)?.push(b);
    }

    const baseEdges: VisualEdge[] = arcs
        .filter(([a, b]) => a !== b && vertices.includes(a) && vertices.includes(b))
        .map(([a, b]) => ({
            id: `edge-${a}-${b}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: "",
            state: "idle" as EntityState,
            directed: true,
        }));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        entityStates: Map<string, EntityState>,
        edges: VisualEdge[],
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({
            ...node,
            state: entityStates.get(node.label) ?? ("unvisited" as EntityState),
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    const states = new Map<string, EntityState>(vertices.map((v) => [v, "unvisited"]));
    for (const v of x) states.set(v, "pivot");
    for (const v of y) states.set(v, "highlight");
    for (const v of z) states.set(v, "idle");

    yield snap(
        `Test whether ${x.join(", ")} and ${y.join(", ")} are d-separated by {${z.join(", ")}}.`,
        0,
        states,
        baseEdges,
        { separated: false, phase: "start" },
    );

    // Ancestor closure of X, Y, and Z.
    const ancestral = new Set<string>([...x, ...y, ...z]);
    const stack = [...ancestral];
    while (stack.length > 0) {
        const current = stack.pop() as string;
        for (const parent of parents.get(current) ?? []) {
            if (!ancestral.has(parent)) {
                ancestral.add(parent);
                stack.push(parent);
            }
        }
    }

    for (const v of vertices) {
        if (ancestral.has(v) && states.get(v) === "unvisited") states.set(v, "visited");
        if (!ancestral.has(v)) states.set(v, "idle");
    }
    const ancestralEdges = baseEdges.filter(
        (edge) => ancestral.has(edge.sourceId.slice(5)) && ancestral.has(edge.targetId.slice(5)),
    );
    yield snap(
        `Keep only ancestors of X ∪ Y ∪ Z: {${[...ancestral].sort().join(", ")}}.`,
        1,
        states,
        ancestralEdges,
        { separated: false, phase: "ancestors", ancestral: [...ancestral].sort() },
    );

    // Moralize: undirect the arcs and marry every pair of parents.
    const moral = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    const moralEdges: VisualEdge[] = [];
    const addMoral = (a: string, b: string, source: "original" | "marriage"): void => {
        if (a === b || !ancestral.has(a) || !ancestral.has(b)) return;
        if (moral.get(a)?.has(b)) return;
        moral.get(a)?.add(b);
        moral.get(b)?.add(a);
        moralEdges.push({
            id: `moral-${a}-${b}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: source === "marriage" ? "marry" : "",
            state: source === "marriage" ? "active" : "idle",
            directed: false,
        });
    };
    for (const [a, b] of arcs) addMoral(a, b, "original");
    for (const v of [...ancestral].sort()) {
        const ps = (parents.get(v) ?? []).filter((p) => ancestral.has(p)).sort();
        for (let i = 0; i < ps.length; i += 1) {
            for (let j = i + 1; j < ps.length; j += 1) {
                addMoral(ps[i] as string, ps[j] as string, "marriage");
            }
        }
    }
    for (const v of vertices) {
        if (ancestral.has(v) && states.get(v) === "unvisited") states.set(v, "visited");
    }
    yield snap(
        "Moralize: undirect every arc and connect each pair of parents (marriage edges in blue).",
        2,
        states,
        moralEdges,
        { separated: false, phase: "moralize", moralEdges: moralEdges.length },
    );

    // Delete Z from the moral graph.
    for (const v of z) states.set(v, "error");
    const afterDeletion = moralEdges.filter(
        (edge) => !z.includes(edge.sourceId.slice(5)) && !z.includes(edge.targetId.slice(5)),
    );
    yield snap(
        z.length > 0
            ? `Delete {${z.join(", ")}} from the moral graph.`
            : "Z is empty, so nothing is deleted from the moral graph.",
        3,
        states,
        afterDeletion,
        { separated: false, phase: "delete", deleted: z.length },
    );

    // Reachability from X to Y in the moral graph minus Z.
    const allowed = (v: string): boolean => !z.includes(v);
    const seen = new Set<string>();
    const queue: string[] = [];
    for (const start of x) {
        if (allowed(start) && !seen.has(start)) {
            seen.add(start);
            queue.push(start);
        }
    }
    const previous = new Map<string, string | null>();
    for (const start of queue) previous.set(start, null);
    let found: string | null = null;
    for (let i = 0; i < queue.length; i += 1) {
        const current = queue[i] as string;
        if (y.includes(current)) {
            found = current;
            break;
        }
        for (const next of [...(moral.get(current) ?? [])].sort()) {
            if (allowed(next) && !seen.has(next)) {
                seen.add(next);
                previous.set(next, current);
                queue.push(next);
                states.set(next, y.includes(next) ? "highlight" : "visited");
            }
        }
        yield snap(
            `Search reaches ${current}; frontier is {${queue.slice(i + 1).join(", ")}}.`,
            4,
            states,
            afterDeletion,
            { separated: false, phase: "search", reached: [...seen].sort().join(",") },
        );
    }

    const separated = found === null;
    const path: string[] = [];
    if (found !== null) {
        let cursor: string | null = found;
        while (cursor !== null) {
            path.push(cursor);
            cursor = previous.get(cursor) ?? null;
        }
        path.reverse();
    }
    for (const v of path) states.set(v, "path");
    const finalEdges = afterDeletion.map((edge) => {
        const a = edge.sourceId.slice(5);
        const b = edge.targetId.slice(5);
        const onPath =
            path.some((v) => v === a) &&
            path.some((v) => v === b) &&
            Math.abs(path.indexOf(a) - path.indexOf(b)) === 1;
        return onPath ? { ...edge, state: "path" as EntityState } : edge;
    });
    yield snap(
        separated
            ? `No path survives: ${x.join(", ")} and ${y.join(", ")} are d-separated by {${z.join(", ")}}.`
            : `Path ${path.join(" → ")} survives: the sets are d-connected given {${z.join(", ")}}.`,
        5,
        states,
        finalEdges,
        { separated, phase: "done", path: path.join("-") },
    );
}

const module: AlgorithmModule = {
    id: "d-separation",
    name: "d-Separation",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        edges: DEFAULT_EDGES,
        x: ["B"],
        y: ["C"],
        z: ["A"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the DAG and the disjoint vertex sets X, Y, Z",
        "keep only the ancestors of X ∪ Y ∪ Z",
        "moralize: undirect edges and marry every pair of parents",
        "delete every vertex of Z from the moral graph",
        "search for a path from any vertex of X to any vertex of Y",
        "done: separated exactly when no such path exists",
    ],
    education: {
        intuition:
            "In a Bayesian network, information flows along paths except at colliders. A chain or fork transmits only while its middle vertex is unobserved, while a collider transmits only once it (or a descendant) is observed. d-separation turns that rule into a reachability question: moralize the relevant subgraph so colliders become ordinary triangles, delete the observed vertices, and see whether X still reaches Y.",
        invariants: [
            "Every vertex kept in the ancestral graph has all of its ancestors kept as well.",
            "Moralization preserves exactly the unblocked paths among the ancestral vertices.",
            "Deleting Z removes precisely the non-collider transit vertices that are observed.",
            "Reachability is symmetric, so testing X to Y or Y to X gives the same answer.",
        ],
        correctness:
            "Any path between X and Y lies inside the ancestral graph, because every vertex on it is an ancestor of an endpoint or of an observed vertex that makes a collider active. Moralization turns each collider into a clique on its parents, so the path can be rerouted through that clique exactly when the collider is observed or has an observed descendant. After deleting Z, a remaining path corresponds to an unblocked path and vice versa, so X reaches Y if and only if the sets are d-connected.",
        complexityRationale:
            "The ancestor walk touches each vertex and arc at most once. Moralization examines each arc and each parent pair, whose total number is bounded by the sum of squared degrees, and the final search is a single breadth-first traversal. All phases are linear in the size of the graph.",
        uses: [
            "Deciding conditional independence queries in Bayesian networks",
            "Selecting adjustment sets for causal effect estimation",
            "Pruning variable-elimination and sampling algorithms",
            "Validating learned graph structure against domain knowledge",
        ],
        references: [
            "J. Pearl, Probabilistic Reasoning in Intelligent Systems, 1988",
            "D. Koller and N. Friedman, Probabilistic Graphical Models, 2009",
            "D. Geiger, T. Verma, and J. Pearl, Identifying independence in Bayesian networks, Networks 20 (1990)",
        ],
        workedExample:
            "With arcs A→B, A→C, B→D, C→D, and D→E, ask whether B and C are separated by {A}. The two paths are B←A→C, blocked because A is observed, and B→D←C, blocked because D is an unobserved collider. No path survives, so B and C are conditionally independent given A. Conditioning on D instead opens the second path, so B and C become dependent.",
    },
};

export default module;
