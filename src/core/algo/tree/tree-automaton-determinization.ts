/**
 * tree-automaton-determinization.ts - Subset Construction for Tree Automata
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bottom-up tree automaton reads a tree from the leaves up. At each node a
 * transition takes the states of the children and produces a set of possible
 * parent states. Several states may be possible at once, so the automaton is
 * nondeterministic.
 *
 * The subset construction removes the nondeterminism. A state of the
 * deterministic automaton is a *set* of states of the original one, and the
 * transition on a symbol is the union of every original transition whose
 * child states belong to the child sets:
 *
 *     d(f, S1, S2) = union of f(q1, q2) for q1 in S1, q2 in S2
 *
 * The catch that makes the tree case different from the string case is that
 * there are two child sets to combine, so the deterministic transition table
 * is indexed by a pair of subsets, not by one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * |Q|^2) for a binary automaton on n nodes, worst case
 *   Space: O(n * |Q|) for the label of every node plus the transition table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being labeled is YELLOW (comparing).
 *   - Labeled nodes are GREEN (sorted); untouched ones are GRAY.
 *   - The root turns PINK (highlight) when its set is accepting.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The deterministic automaton accepts exactly the same trees as the
 *     original, because the node label is exactly the set of all possible
 *     original states.
 *   - The number of deterministic states is at most 2^|Q|.
 *   - A tree automaton can be complemented only after determinization.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TreeNode {
    label: string;
    children: TreeNode[];
}

interface Automaton {
    states: string[];
    accepting: string[];
    leaf: Record<string, string[]>;
    unary: Record<string, Array<[string, string]>>;
    binary: Record<string, Array<[string, string, string]>>;
}

interface Task {
    automaton: Automaton;
    tree: TreeNode;
}

const keyOf = (states: Set<string>): string =>
    states.size === 0 ? "∅" : [...states].sort().join(",");

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<Task> | null) ?? {};
    const automaton: Automaton = task.automaton ?? {
        states: ["p", "q"],
        accepting: ["q"],
        leaf: { a: ["p"] },
        unary: {
            g: [
                ["p", "q"],
                ["q", "p"],
            ],
        },
        binary: {
            f: [
                ["p", "p", "p"],
                ["p", "q", "q"],
                ["q", "p", "q"],
                ["q", "q", "p"],
            ],
        },
    };
    const tree: TreeNode = task.tree ?? {
        label: "f",
        children: [
            { label: "g", children: [{ label: "a", children: [] }] },
            {
                label: "f",
                children: [
                    { label: "a", children: [] },
                    { label: "a", children: [] },
                ],
            },
        ],
    };

    const accepting = new Set(automaton.accepting);

    // Number every tree node by its path so entities keep stable ids.
    const pathOf = new Map<TreeNode, string>();
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];

    const number = (node: TreeNode, path: string, parent: string | null): void => {
        pathOf.set(node, path);
        nodes.push({
            id: `node-${path}`,
            type: "node",
            label: node.label,
            value: node.label,
            state: "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parent === null ? "root" : `node-${parent}` },
        });
        if (parent !== null) {
            edges.push({
                id: `edge-${parent}-${path}`,
                sourceId: `node-${parent}`,
                targetId: `node-${path}`,
                label: "",
                state: "idle",
                directed: true,
            });
        }
        node.children.forEach((child, index) => {
            number(child, `${path}.${index}`, path);
        });
    };
    number(tree, "r", null);

    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const resultOf = new Map<string, Set<string>>();
    const transitions = new Map<string, string>();
    let step = 0;

    const snap = (
        description: string,
        line: number,
        current: string | null,
        subset: Set<string>,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const entity of nodes) {
            const path = entity.id.slice("node-".length);
            const result = resultOf.get(path);
            if (path === current) {
                entity.state = "comparing";
            } else if (result !== undefined) {
                entity.state = "sorted";
            } else {
                entity.state = "unvisited";
            }
        }
        const root = resultOf.get("r");
        const rootNode = nodeById.get("node-r");
        if (root !== undefined && rootNode !== undefined) {
            rootNode.state = [...root].some((state) => accepting.has(state))
                ? "highlight"
                : "sorted";
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                subset: keyOf(subset),
                size: subset.size,
                deterministicStates: [...resultOf.values()]
                    .map(keyOf)
                    .filter((key, i, all) => all.indexOf(key) === i).length,
                ...meta,
            },
        };
    };

    yield snap(
        "Start with the tree and the nondeterministic bottom-up automaton.",
        0,
        null,
        new Set(),
        {
            states: automaton.states.length,
        },
    );

    const walk = function* (node: TreeNode): Generator<VisualFrame, Set<string>, unknown> {
        const childSets: Set<string>[] = [];
        for (const child of node.children) {
            childSets.push(yield* walk(child));
        }

        const path = pathOf.get(node) as string;
        const result = new Set<string>();
        let line = 1;

        if (node.children.length === 0) {
            line = 1;
            for (const state of automaton.leaf[node.label] ?? []) {
                result.add(state);
            }
        } else if (node.children.length === 1) {
            line = 2;
            const childSet = childSets[0] ?? new Set<string>();
            for (const [childState, parentState] of automaton.unary[node.label] ?? []) {
                if (childSet.has(childState)) {
                    result.add(parentState);
                }
            }
        } else {
            line = 3;
            const left = childSets[0] ?? new Set<string>();
            const right = childSets[1] ?? new Set<string>();
            for (const [leftState, rightState, parentState] of automaton.binary[node.label] ?? []) {
                if (left.has(leftState) && right.has(rightState)) {
                    result.add(parentState);
                }
            }
        }

        resultOf.set(path, result);
        const childKeys = childSets.map(keyOf);
        const transitionKey = `${node.label}(${childKeys.join(";")})`;
        transitions.set(transitionKey, keyOf(result));

        yield snap(
            `${node.label}(${childKeys.join(", ")}) -> {${keyOf(result)}}.`,
            line,
            path,
            result,
            { node: path, transition: transitionKey, result: keyOf(result) },
        );
        yield snap(
            `Record the deterministic transition ${transitionKey} = {${keyOf(result)}}.`,
            4,
            path,
            result,
            { transition: transitionKey },
        );
        return result;
    };

    const rootSet = yield* walk(tree);

    const accepted = [...rootSet].some((state) => accepting.has(state));
    yield snap(
        accepted
            ? `The root set {${keyOf(rootSet)}} meets the accepting set - the tree is accepted.`
            : `The root set {${keyOf(rootSet)}} avoids the accepting set - the tree is rejected.`,
        5,
        null,
        rootSet,
        { accepting: accepted, table: transitions.size },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of guessing one state at a node, keep every state that could occur. A deterministic state is therefore a set, and combining two children means taking the union of all transitions over all pairs from the two sets. The label at the root is exactly the set of states the nondeterministic automaton could reach.",
        invariants: [
            "After a node is processed, its label equals the set of all states reachable by some run on its subtree.",
            "The deterministic transition for a symbol and child sets is the union of the matching original transitions.",
            "The label of a child never changes once it is recorded.",
        ],
        correctness:
            "Prove by induction on tree height. A leaf's label is the list of leaf transitions, which is exactly the reachable set. For an internal node, a state is reachable iff some transition applies to a pair of child states that are each reachable, which is exactly the union over the child sets. The deterministic automaton therefore reaches the same set at every node, so it accepts the same trees. Since a set has at most 2^|Q| possibilities, that bounds the number of deterministic states.",
        complexityRationale:
            "At a binary node the union scans |S1| * |S2| pairs, at most |Q|^2, and the tree has n nodes, giving O(n|Q|^2) time. Each node stores one set of at most |Q| states and the transition table stores at most one entry per distinct symbol-and-child-sets combination, so space is O(n|Q|).",
        uses: [
            "Complementation of tree automata, which requires determinization",
            "Deciding equivalence of tree automata and regular tree grammars",
            "XML and JSON schema validation with deterministic tree automata",
            "Teaching the subset construction in a branching setting",
        ],
        references: [
            "H. Comon, M. Dauchet, R. Gilleron, C. Loding, F. Jacquemard, D. Lugiez, S. Tison, and M. Tommasi, Tree Automata Techniques and Applications, 2007",
            "J. W. Thatcher and J. B. Wright, Generalized finite automata theory with an application to a decision problem of second-order logic, Mathematical Systems Theory 2 (1968)",
            "A. Vigny, Tree automata, in Handbook of Automata Theory, 2021",
        ],
        workedExample:
            "With states p, q, leaf a -> p, unary g: p -> q and q -> p, and binary f: (p,p) -> p, (p,q) -> q, (q,p) -> q, (q,q) -> p, consider f(g(a), a). The left child g(a) has set {q}, the right leaf has {p}, and the pair (q,p) gives q at the root. Running the original automaton, the only choices are q on the left and p on the right, so the root is q. The deterministic set is exactly {q}.",
    },
    id: "tree-automaton-determinization",
    name: "Tree Automaton Determinization",
    category: "tree",
    complexity: { time: "O(n * |Q|^2)", space: "O(n * |Q|)" },
    defaultInput: {
        automaton: {
            states: ["p", "q"],
            accepting: ["q"],
            leaf: { a: ["p"] },
            unary: {
                g: [
                    ["p", "q"],
                    ["q", "p"],
                ],
            },
            binary: {
                f: [
                    ["p", "p", "p"],
                    ["p", "q", "q"],
                    ["q", "p", "q"],
                    ["q", "q", "p"],
                ],
            },
        },
        tree: {
            label: "f",
            children: [
                { label: "g", children: [{ label: "a", children: [] }] },
                {
                    label: "f",
                    children: [
                        { label: "a", children: [] },
                        { label: "a", children: [] },
                    ],
                },
            ],
        },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "label every node bottom-up with the set of reachable states",
        "a leaf labeled a gets the set leaf(a)",
        "a unary node labeled g gets the union of g(q) over q in the child set",
        "a binary node labeled f gets the union of f(q1, q2) over child pairs",
        "each distinct symbol and child-set combination is one DFA transition",
        "accept when the root set contains an accepting state",
    ],
};

export default module;
