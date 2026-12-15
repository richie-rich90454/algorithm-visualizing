/**
 * rooted-triples-consensus.ts - Rooted Triples Consensus (Aho's BUILD)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rooted triple (a b | c) says that a and b are closer to each other than
 * either is to c. Aho's BUILD algorithm turns a set of triples into the unique
 * rooted tree that displays all of them, if one exists. On each leaf set it
 * joins a and b for every triple, looks at the connected components of the
 * resulting graph, and makes them the children of a new node. If the graph is
 * a single component with more than one leaf, no tree can display the triples
 * and the input is declared inconsistent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + t) per level, O(n * (n + t)) overall
 *   Space: O(n + t) for the union-find and the triple lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The leaves of the current call are YELLOW (comparing).
 *   - Finished internal nodes are GREEN (sorted).
 *   - A failed call turns its leaves RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every triple is satisfied by the output when the input is consistent.
 *   - Components of one call are disjoint and cover the leaf set.
 *   - A connected graph on more than one leaf signals inconsistency.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";

type Triple = [string, string, string];

interface TriplesInput {
    leaves?: string[];
    triples?: Triple[];
}

const DEFAULT_LEAVES = ["A", "B", "C", "D", "E"];
const DEFAULT_TRIPLES: Triple[] = [
    ["A", "B", "C"],
    ["A", "B", "D"],
    ["C", "D", "E"],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TriplesInput | null) ?? {};
    const leaves = Array.isArray(task.leaves) && task.leaves.length > 0
        ? task.leaves.filter((l): l is string => typeof l === "string")
        : DEFAULT_LEAVES;
    const triples: Triple[] = Array.isArray(task.triples) && task.triples.length > 0
        ? task.triples.filter(
              (t): t is Triple =>
                  Array.isArray(t) &&
                  t.length === 3 &&
                  t.every((x) => typeof x === "string"),
          )
        : DEFAULT_TRIPLES;

    const parentOf = new Map<string, string | null>();
    for (const leaf of leaves) {
        parentOf.set(leaf, null);
    }
    const failed = new Set<string>();
    let internal = 0;
    let consistent = true;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        active: string | null = null,
    ): VisualFrame => {
        const ids = [...parentOf.keys()];
        const entities = ids.map((id) => {
            let state: EntityState = parentOf.get(id) === null ? "idle" : "sorted";
            if (failed.has(id)) {
                state = "error";
            } else if (id === active) {
                state = "comparing";
            }
            const parent = parentOf.get(id) ?? null;
            return {
                id: `node-${id}`,
                type: "node" as const,
                label: id,
                value: id,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: parent === null ? "root" : `node-${parent}` },
            };
        });
        const edges: VisualEdge[] = [];
        for (const id of ids) {
            const parent = parentOf.get(id);
            if (parent) {
                edges.push({
                    id: `edge-${parent}-${id}`,
                    sourceId: `node-${parent}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: "idle",
                    directed: true,
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: { nodes: ids.length, consistent, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(`Read ${leaves.length} leaves and ${triples.length} rooted triple(s).`, 0, {
        leaves: leaves.length,
        triples: triples.length,
    });

    const build = function* (set: string[], local: Triple[]): Generator<VisualFrame, string | null, unknown> {
        if (set.length === 1) {
            return set[0] as string;
        }
        yield emit(`Build a graph on {${set.join(", ")}} with one join per triple.`, 1, {
            size: set.length,
            triples: local.length,
        }, set[0] ?? null);

        const uf = new Map<string, string>(set.map((leaf) => [leaf, leaf]));
        const ufFind = (x: string): string => {
            let root = x;
            while (uf.get(root) !== root) {
                root = uf.get(root) as string;
            }
            while (uf.get(x) !== root) {
                const next = uf.get(x) as string;
                uf.set(x, root);
                x = next;
            }
            return root;
        };
        for (const [a, b, c] of local) {
            if (!set.includes(a) || !set.includes(b) || !set.includes(c)) {
                continue;
            }
            const ra = ufFind(a);
            const rb = ufFind(b);
            if (ra !== rb) {
                uf.set(ra, rb);
            }
            yield emit(`Triple (${a} ${b} | ${c}) joins ${a} and ${b}.`, 1, {
                a,
                b,
                c,
            }, a);
        }

        const groups = new Map<string, string[]>();
        for (const leaf of set) {
            const root = ufFind(leaf);
            const bucket = groups.get(root) ?? [];
            bucket.push(leaf);
            groups.set(root, bucket);
        }
        const components = [...groups.values()].sort((x, y) => x.length - y.length || (x[0] ?? "").localeCompare(y[0] ?? ""));
        yield emit(
            `The graph has ${components.length} component(s): ${components.map((g) => `{${g.join(",")}}`).join(" ")}.`,
            2,
            { components: components.length },
        );

        if (components.length === 1 && set.length > 1) {
            consistent = false;
            for (const leaf of set) {
                failed.add(leaf);
            }
            yield emit(
                `Only one component remains on ${set.length} leaves: the triples are inconsistent.`,
                3,
                { components: 1, consistent: false },
            );
            return null;
        }
        yield emit(`The split is valid: recurse on each of the ${components.length} component(s).`, 3, {
            components: components.length,
            consistent: true,
        });

        const childRoots: string[] = [];
        for (const component of components) {
            const inside = local.filter((t) => component.includes(t[0]) && component.includes(t[1]) && component.includes(t[2]));
            yield emit(
                `Recurse on {${component.join(", ")}} with ${inside.length} triple(s).`,
                4,
                { component: component.join(","), triples: inside.length },
                component[0] ?? null,
            );
            const childRoot = yield* build(component, inside);
            if (childRoot !== null) {
                childRoots.push(childRoot);
            }
        }

        internal += 1;
        const nodeId = `T${internal}`;
        parentOf.set(nodeId, null);
        for (const child of childRoots) {
            parentOf.set(child, nodeId);
        }
        yield emit(
            `Create node ${nodeId} with children ${childRoots.join(", ") || "none"}.`,
            5,
            { node: nodeId, children: childRoots.length },
            nodeId,
        );
        return nodeId;
    };

    yield* build(leaves, triples);
    yield emit(
        consistent
            ? `Every triple is displayed by the finished rooted tree.`
            : `The triples contradict each other, so no rooted tree displays them all.`,
        6,
        { consistent },
    );
    yield emit(
        consistent ? `Done: a rooted tree on ${leaves.length} leaves.` : `Done: the input is inconsistent.`,
        7,
        { consistent },
    );
}

const module: AlgorithmModule = {
    id: "rooted-triples-consensus",
    name: "Rooted Triples Consensus (BUILD)",
    category: "tree",
    complexity: { time: "O(n * (n + t))", space: "O(n + t)" },
    defaultInput: { leaves: DEFAULT_LEAVES, triples: DEFAULT_TRIPLES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the leaves and the rooted triples (a b | c)",
        "for the current leaf set, join a and b for every triple",
        "find the connected components of the union-find structure",
        "stop if there is a single component with more than one leaf",
        "recurse on each component with the triples it contains",
        "create a node whose children are the component roots",
        "repeat until every leaf is placed",
        "output the rooted tree",
    ],
    education: {
        intuition:
            "A rooted triple is a tiny tree on three leaves, and a big tree displays it when the two close leaves share a branch that excludes the third. BUILD works top-down: leaves that some triple wants together are stitched into the same component, and each component becomes one child of the current root. If stitching ever merges everything into a single blob while leaves remain, the requests are circular and no tree can satisfy them all.",
        invariants: [
            "Each component is a subset of the current leaf set, and the components partition it.",
            "A triple wholly inside a component is handled by the recursive call on that component.",
            "A triple that crosses components has already had its close pair joined, which is impossible unless the graph is connected.",
        ],
        correctness:
            "For a tree that displays all triples, the children of its root induce a partition of the leaves such that every triple's close pair lies in one block. The graph's components refine that partition, so merging them cannot violate any triple. Conversely, if the graph is connected on more than one leaf, then every pair is chained together and the recursive split cannot make progress, which happens exactly when the triples force a and b together and apart at the same time. Recursion terminates because each component is a strict subset, and the constructed nodes form a rooted tree.",
        complexityRationale:
            "At each level every leaf is touched once by the union-find pass and every triple is scanned once, which is O(n + t). The recursion depth is at most n, giving O(n * (n + t)) in the worst case. Union-find and the triple lists use O(n + t) space.",
        uses: [
            "Building a supertree from rooted triplets shared by gene trees",
            "Checking whether a set of triple constraints is consistent",
            "Teaching the connection between triplet sets and rooted trees",
        ],
        references: [
            "A. V. Aho, Y. Sagiv, T. G. Szymanski and J. D. Ullman, Inferring a tree from lowest common ancestors with an application to the optimization of relational expressions, SIAM Journal on Computing 10 (1981), 405-421",
            "D. Bryant, Building trees, hunting for trees, and comparing trees, PhD thesis, University of Canterbury, 1997",
            "C. Semple and M. Steel, Phylogenetics, Oxford University Press, 2003",
        ],
        workedExample:
            "With leaves A-E and triples (A B | C), (A B | D), (C D | E), the graph joins A-B and C-D, giving components {A,B}, {C,D}, {E}. The root gets these three children. Inside {A,B} no triple remains, so A and B become siblings, and the same happens for C and D. Every triple is displayed: for (C D | E), C and D share the node below the root that excludes E.",
    },
};

export default module;
