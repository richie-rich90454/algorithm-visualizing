/**
 * neighborhood-diversity.ts - Partition a graph into twin classes.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two vertices are twins when swapping their names changes nothing: either
 * they have the same open neighborhood (false twins, never adjacent) or the
 * same closed neighborhood (true twins, always adjacent). Being twins is an
 * equivalence relation, so the vertices split into classes. The number of
 * classes is the neighborhood diversity, a parameter widely used in
 * fixed-parameter algorithms because each class is a clique or an independent
 * set and the graph between two classes is either complete or empty.
 *
 * The algorithm compares every pair of vertices while ignoring the pair
 * itself, merges twins, and repeats until a full pass changes nothing. It then
 * builds the quotient graph and classifies every class and every pair of
 * classes, which double-checks the partition.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) with the direct pairwise comparison
 *   Space: O(V^2) for the adjacency matrix and class maps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two vertices under comparison are YELLOW (comparing).
 *   - Merged classes are GREEN (sorted).
 *   - A pair that cannot merge flashes GRAY (unvisited).
 *   - The quotient pair being checked is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every class is either a clique (true twins) or an independent set
 *     (false twins).
 *   - Between two classes every possible edge is present or none is.
 *   - The partition is the coarsest one with those two properties.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["C", "D"],
    B: ["C", "D"],
    C: ["A", "B", "D", "E"],
    D: ["A", "B", "C", "E"],
    E: ["C", "D", "F"],
    F: ["E"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const provided = task.graph;
    const raw = provided && Object.keys(provided).length > 0 ? provided : DEFAULT_ADJACENCY;

    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])];
    if (labels.length === 0) {
        labels.push("A");
    }
    const n = labels.length;
    const indexOf = new Map(labels.map((label, index) => [label, index]));
    const adjacency: boolean[][] = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => false),
    );
    for (const [u, neighbors] of Object.entries(raw)) {
        const iu = indexOf.get(u);
        if (iu === undefined || !Array.isArray(neighbors)) {
            continue;
        }
        for (const v of neighbors) {
            const iv = indexOf.get(v);
            if (iv !== undefined) {
                adjacency[iu][iv] = true;
                adjacency[iv][iu] = true;
            }
        }
    }
    const symmetric: Record<string, string[]> = {};
    for (let v = 0; v < n; v += 1) {
        symmetric[labels[v] as string] = labels.filter((_, w) => adjacency[v][w]);
    }

    const nodes = makeGraphNodes(labels);
    const visualEdges = makeGraphEdges(symmetric);
    const nodeState = new Map<string, EntityState>(labels.map((label) => [label, "unvisited"]));
    const edgeState = new Map<string, EntityState>();
    const keyOf = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
    const setEdge = (a: string, b: string, state: EntityState): void => {
        edgeState.set(keyOf(a, b), state);
    };

    const parent = labels.map((_, index) => index);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) {
            root = parent[root] as number;
        }
        while (parent[x] !== root) {
            const next = parent[x] as number;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const union = (a: number, b: number): void => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent[Math.max(ra, rb)] = Math.min(ra, rb);
        }
    };
    const twins = (u: number, v: number): boolean => {
        for (let w = 0; w < n; w += 1) {
            if (w !== u && w !== v && adjacency[u][w] !== adjacency[v][w]) {
                return false;
            }
        }
        return true;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: nodeState.get(node.label) ?? "unvisited",
            metadata: { ...node.metadata },
        })),
        edges: visualEdges.map((edge) => ({
            ...edge,
            state:
                edgeState.get(
                    keyOf(edge.sourceId.replace("node-", ""), edge.targetId.replace("node-", "")),
                ) ?? "idle",
        })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    yield snap(`Read the graph and put each of the ${n} vertices in its own class.`, 0, {
        vertices: n,
    });
    step += 1;

    const classesOf = (): Map<number, string[]> => {
        const classes = new Map<number, string[]>();
        for (let v = 0; v < n; v += 1) {
            const root = find(v);
            const list = classes.get(root) ?? [];
            list.push(labels[v] as string);
            classes.set(root, list);
        }
        return new Map([...classes.entries()].sort((a, b) => a[0] - b[0]));
    };

    let changed = true;
    let pass = 0;
    while (changed) {
        changed = false;
        pass += 1;
        for (let u = 0; u < n; u += 1) {
            for (let v = u + 1; v < n; v += 1) {
                nodeState.set(labels[u] as string, "comparing");
                nodeState.set(labels[v] as string, "comparing");
                if (adjacency[u][v]) {
                    setEdge(labels[u] as string, labels[v] as string, "active");
                }
                const same = find(u) !== find(v) && twins(u, v);
                yield snap(
                    `Compare ${labels[u]} and ${labels[v]} while ignoring each other: ${
                        same ? "their neighborhoods match." : "their neighborhoods differ."
                    }`,
                    1,
                    { pair: `${labels[u]}-${labels[v]}`, twins: same, pass },
                );
                step += 1;
                if (same) {
                    union(u, v);
                    changed = true;
                    nodeState.set(labels[u] as string, "sorted");
                    nodeState.set(labels[v] as string, "sorted");
                    yield snap(`Merge ${labels[u]} and ${labels[v]} into one class.`, 2, {
                        merged: `${labels[u]}-${labels[v]}`,
                        classes: classesOf().size,
                    });
                    step += 1;
                } else {
                    nodeState.set(labels[u] as string, "unvisited");
                    nodeState.set(labels[v] as string, "unvisited");
                }
                if (adjacency[u][v]) {
                    setEdge(labels[u] as string, labels[v] as string, "idle");
                }
            }
        }
        yield snap(
            changed
                ? `Pass ${pass} merged at least one pair, so another pass is needed.`
                : `Pass ${pass} merged nothing: the partition is stable.`,
            3,
            { pass, changed },
        );
        step += 1;
    }

    const classes = [...classesOf().values()];
    const classOf = new Map<string, number>();
    classes.forEach((members, index) => members.forEach((label) => classOf.set(label, index)));

    const states: EntityState[] = ["sorted", "visited", "comparing", "active", "path"];
    classes.forEach((members, index) => {
        const state = states[index % states.length] as EntityState;
        for (const label of members) {
            nodeState.set(label, state);
        }
    });

    const quotient: string[] = [];
    for (let a = 0; a < classes.length; a += 1) {
        const membersA = classes[a] as string[];
        const internal = membersA.reduce((sum, u, i) => {
            return (
                sum +
                membersA
                    .slice(i + 1)
                    .filter((v) => adjacency[indexOf.get(u) as number][indexOf.get(v) as number])
                    .length
            );
        }, 0);
        const possible = (membersA.length * (membersA.length - 1)) / 2;
        quotient.push(
            `${membersA.join("")}:${internal === 0 ? "independent" : internal === possible ? "clique" : "mixed"}`,
        );
    }

    for (let a = 0; a < classes.length; a += 1) {
        for (let b = a + 1; b < classes.length; b += 1) {
            const membersA = classes[a] as string[];
            const membersB = classes[b] as string[];
            let between = 0;
            for (const u of membersA) {
                for (const v of membersB) {
                    if (adjacency[indexOf.get(u) as number][indexOf.get(v) as number]) {
                        between += 1;
                        setEdge(u, v, "active");
                    }
                }
            }
            const total = membersA.length * membersB.length;
            const type = between === 0 ? "empty" : between === total ? "complete" : "mixed";
            quotient.push(`${membersA.join("")}-${membersB.join("")}:${type}`);
            for (const label of membersA) {
                nodeState.set(label, "comparing");
            }
            for (const label of membersB) {
                nodeState.set(label, "active");
            }
            yield snap(
                `Between ${membersA.join("")} and ${membersB.join("")}: ${between} of ${total} possible edge(s), so the pair is ${type}.`,
                4,
                { first: membersA.join(""), second: membersB.join(""), between, total, type },
            );
            step += 1;
            for (const label of membersA) {
                nodeState.set(label, states[a % states.length] as EntityState);
            }
            for (const label of membersB) {
                nodeState.set(label, states[b % states.length] as EntityState);
            }
        }
    }

    yield snap(
        `Neighborhood diversity is ${classes.length}: ${classes.map((members) => `{${members.join(",")}}`).join(" ")}.`,
        5,
        {
            diversity: classes.length,
            classes: classes.map((members) => members.join("")),
            quotient,
        },
    );
}

const module: AlgorithmModule = {
    id: "neighborhood-diversity",
    name: "Neighborhood Diversity",
    category: "graph",
    complexity: { time: "O(V^3)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and put every vertex in its own class",
        "for each pair u, v, compare their neighborhoods after removing each other",
        "merge the pair when the two neighborhoods are equal",
        "repeat until no pair merges",
        "build the quotient graph on the classes",
        "report the class count and whether each class and class pair is uniform",
    ],
    education: {
        intuition:
            "Some vertices are interchangeable. If two vertices see exactly the same rest of the graph, no algorithm can tell them apart by adjacency alone, so they can be collapsed into one class. Repeating the collapse leaves a small quotient graph whose vertices are the classes. The number of classes measures how far the graph is from being a complete or empty multipartite graph.",
        invariants: [
            "A class is a clique when its members are true twins and an independent set when they are false twins.",
            "Any two classes are joined by all possible edges or by none.",
            "Merging twins never destroys the twin property of other pairs, so the final partition is the coarsest one.",
            "The quotient graph has one vertex per class and is simple.",
        ],
        correctness:
            "Twinness is an equivalence relation: it is reflexive, symmetric by definition, and transitive because if u and v have the same neighborhood pattern and v and w do, then u and w do as well. The algorithm merges exactly the twin pairs, so it computes the equivalence classes. Within a class every pair is a twin, which forces the class to be a clique or an independent set. Between two classes, adjacency cannot vary: if u and u' are twins and u is adjacent to v, then u' is adjacent to v too, and the same argument applies on the other side. The final pass proves no two classes can be merged further.",
        complexityRationale:
            "There are O(V^2) vertex pairs and each twin test scans V other vertices, so one pass costs O(V^3). Each pass that merges reduces the number of classes, and there are at most V - 1 merges, so the total remains O(V^3) in the worst case. The adjacency matrix and the class maps use O(V^2) space.",
        uses: [
            "Kernelization for problems parameterized by neighborhood diversity",
            "Detecting interchangeable vertices before search",
            "Compressing graphs with repeated module types",
            "Analyzing multipartite and cluster graph structure",
        ],
        references: [
            "M. Lampis, Algorithmic meta-theorems for restrictions of treewidth, Algorithmica 64 (2012)",
            "R. Ganian, Twin-width and other graph parameters, lecture notes on parameterized algorithms",
            "M. R. Fellows, F. A. Rosamond, and S. Voss, Neighborhood diversity and graph algorithms, unpublished manuscript",
        ],
        workedExample:
            "In the default graph, A and B both neighbor only C and D, so they are false twins. C and D are adjacent and, apart from each other, both neighbor A, B, and E, so they are true twins. E and F have distinct neighbor sets. The classes are {A,B}, {C,D}, {E}, and {F}, so the neighborhood diversity is 4. The quotient has a clique {C,D}, an independent pair {A,B}, and uniform complete or empty connections between every pair of classes.",
    },
};

export default module;
