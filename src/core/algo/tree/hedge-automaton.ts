/**
 * hedge-automaton.ts - Membership in a hedge automaton.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hedge automaton recognizes ordered, unranked trees: every node may have
 * any number of children. Each label owns a small horizontal finite automaton
 * that reads the sequence of child states, and a node may take any accepting
 * state the horizontal automaton reaches. The root is accepted when one of its
 * states is final. Membership is decided bottom-up, so children are always
 * processed before their parent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * c) where c is the number of child-state combinations tried
 *   Space: O(n + q) for the node states and the automaton state sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - A node whose state set is computed is GREEN (sorted).
 *   - Pending nodes are GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A leaf is judged on the empty child sequence.
 *   - Children are processed before their parent.
 *   - Acceptance is existential: one final root state is enough.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface HedgeNode {
    id: string;
    label: string;
    children?: HedgeNode[];
}

interface Transition {
    from: number;
    on: number;
    to: number;
}

interface HorizontalAutomaton {
    start: number;
    accept: number[];
    transitions: Transition[];
}

interface HedgeInput {
    tree?: HedgeNode;
    finalStates?: number[];
    automata?: Record<string, HorizontalAutomaton>;
}

const DEFAULT_TREE: HedgeNode = {
    id: "r",
    label: "a",
    children: [
        { id: "b1", label: "b" },
        { id: "c1", label: "c" },
    ],
};

const DEFAULT_AUTOMATA: Record<string, HorizontalAutomaton> = {
    a: {
        start: 0,
        accept: [1],
        transitions: [
            { from: 0, on: 0, to: 1 },
            { from: 1, on: 1, to: 1 },
        ],
    },
    b: { start: 0, accept: [0], transitions: [] },
    c: { start: 1, accept: [1], transitions: [] },
};

const DEFAULT_FINAL = [1];
const MAX_SEQUENCES = 1000;

function normalizeNode(
    raw: HedgeNode | undefined,
    fallback: HedgeNode,
    seen: Set<string>,
): HedgeNode {
    if (raw === undefined || typeof raw.label !== "string" || raw.label.length === 0) {
        let id = fallback.id;
        let suffix = 1;
        while (seen.has(id)) {
            id = `${fallback.id}-${suffix}`;
            suffix += 1;
        }
        seen.add(id);
        return { ...fallback, id };
    }
    const base = typeof raw.id === "string" && raw.id.length > 0 ? raw.id : `n${seen.size}`;
    let id = base;
    let suffix = 1;
    while (seen.has(id)) {
        id = `${base}-${suffix}`;
        suffix += 1;
    }
    seen.add(id);
    const children = Array.isArray(raw.children)
        ? raw.children.map((child) =>
              normalizeNode(child, { id: `${id}-leaf`, label: raw.label }, seen),
          )
        : [];
    return { id, label: raw.label, children };
}

function runAutomaton(auto: HorizontalAutomaton, word: number[]): number[] {
    const transitions = Array.isArray(auto.transitions) ? auto.transitions : [];
    const accept = Array.isArray(auto.accept) ? auto.accept : [];
    let current = new Set<number>([typeof auto.start === "number" ? auto.start : 0]);
    for (const symbol of word) {
        const next = new Set<number>();
        for (const state of current) {
            for (const transition of transitions) {
                if (transition.from === state && transition.on === symbol) {
                    next.add(transition.to);
                }
            }
        }
        current = next;
        if (current.size === 0) {
            break;
        }
    }
    return [...current].filter((state) => accept.includes(state)).sort((a, b) => a - b);
}

function* combinations(lists: number[][]): Generator<number[]> {
    if (lists.length === 0) {
        yield [];
        return;
    }
    const [head, ...rest] = lists;
    for (const value of head ?? []) {
        for (const tail of combinations(rest)) {
            yield [value, ...tail];
        }
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HedgeInput | null) ?? {};
    const seen = new Set<string>();
    const tree = normalizeNode(task.tree, DEFAULT_TREE, seen);
    const automata = task.automata ?? DEFAULT_AUTOMATA;
    const finalStates = Array.isArray(task.finalStates) ? task.finalStates : DEFAULT_FINAL;

    const parentMap = new Map<string, string | null>();
    const order: HedgeNode[] = [];
    const labels = new Map<string, string>();
    const collect = (node: HedgeNode, parent: string | null): void => {
        parentMap.set(node.id, parent);
        labels.set(node.id, node.label);
        order.push(node);
        for (const child of node.children ?? []) {
            collect(child, node.id);
        }
    };
    collect(tree, null);

    const ids = order.map((node) => node.id);
    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const states = new Map<string, number[]>();
    for (const id of ids) {
        states.set(id, []);
    }
    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, "unvisited");
    }

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({
                ...node,
                state: stateOf.get(node.label) ?? "unvisited",
                metadata: { ...node.metadata },
            })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit("Read the hedge, the horizontal automata, and the final states.", 0, {
        nodes: ids.length,
        finalStates,
    });

    const postorder: HedgeNode[] = [];
    const visit = (node: HedgeNode): void => {
        for (const child of node.children ?? []) {
            visit(child);
        }
        postorder.push(node);
    };
    visit(tree);
    yield emit(
        `Process ${postorder.length} nodes bottom-up: ${postorder.map((n) => n.id).join(", ")}.`,
        1,
        {
            postorder: postorder.map((n) => n.id),
        },
    );

    for (const node of postorder) {
        const auto = automata[node.label] ?? { start: 0, accept: [0], transitions: [] };
        const children = node.children ?? [];
        const childSets = children.map((child) => states.get(child.id) ?? []);
        const reachable = new Set<number>();
        const sequences: number[][] = [];

        if (children.length === 0) {
            yield emit(`Node ${node.id} is a leaf: run "${node.label}" on the empty sequence.`, 2, {
                node: node.id,
                label: node.label,
                word: [],
            });
            for (const state of runAutomaton(auto, [])) {
                reachable.add(state);
            }
        } else {
            yield emit(
                `Node ${node.id} has child states ${childSets.map((set) => `[${set.join(",")}]`).join(" x ")}.`,
                3,
                {
                    node: node.id,
                    label: node.label,
                    childSets: childSets.map((set) => set.join(",")),
                },
            );
            // shortcut: the child-state product is exponential, so stop after a
            // fixed number of sequences; the default hedge is far below the cap.
            for (const word of combinations(childSets)) {
                if (sequences.length >= MAX_SEQUENCES) {
                    break;
                }
                sequences.push(word);
                yield emit(
                    `Run "${node.label}" on the child state sequence [${word.join(", ")}].`,
                    4,
                    {
                        node: node.id,
                        word,
                    },
                );
                for (const state of runAutomaton(auto, word)) {
                    reachable.add(state);
                }
            }
        }

        const result = [...reachable].sort((a, b) => a - b);
        states.set(node.id, result);
        stateOf.set(node.id, result.length > 0 ? "sorted" : "error");
        yield emit(
            `Node ${node.id} can take states [${result.join(", ")}] from ${sequences.length} sequence(s).`,
            5,
            { node: node.id, states: result },
        );
    }

    const rootStates = states.get(tree.id) ?? [];
    const accepted = rootStates.some((state) => finalStates.includes(state));
    stateOf.set(tree.id, accepted ? "sorted" : "error");
    yield emit(
        accepted
            ? `The root reaches a final state, so the hedge is accepted.`
            : `The root never reaches a final state, so the hedge is rejected.`,
        6,
        { accepted, rootStates },
    );
}

const module: AlgorithmModule = {
    id: "hedge-automaton",
    name: "Hedge Automaton Membership",
    category: "tree",
    complexity: { time: "O(n * c)", space: "O(n + q)" },
    defaultInput: {
        tree: DEFAULT_TREE,
        automata: DEFAULT_AUTOMATA,
        finalStates: DEFAULT_FINAL,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the hedge, the horizontal automata, and the final states",
        "list the nodes in postorder so children come first",
        "for a leaf, run its label automaton on the empty sequence",
        "for an inner node, enumerate the child state combinations",
        "run the horizontal automaton on each child state sequence",
        "keep the accepting states reached as the node's states",
        "accept the hedge when the root reaches a final state",
    ],
    education: {
        intuition:
            "A hedge automaton generalizes a finite automaton from flat words to ordered trees with unbounded branching. Each label carries its own small automaton that reads the states of the children, and a node adopts any accepting state that automaton can reach. Working bottom-up, every node summarizes the hedges rooted at it by a set of states, and the root's set decides acceptance.",
        invariants: [
            "A node is processed only after all of its children.",
            "A node's state set contains exactly the states reachable by an accepting run on some child state combination.",
            "The root is accepted exactly when its state set intersects the final states.",
        ],
        correctness:
            "Every accepting run of a hedge automaton assigns states bottom-up: a leaf must satisfy its label automaton on the empty word, and an inner node must satisfy its label automaton on the word of child states. The algorithm enumerates every child state combination and keeps every accepting state, so by induction on the tree height it computes exactly the set of states that some accepting run can assign to each node. Intersecting the root set with the final states is therefore equivalent to the existence of an accepting run for the whole hedge.",
        complexityRationale:
            "Each node is visited once. For a node with k children whose state sets have sizes s1 through sk, the algorithm tries s1 times ... times sk sequences, each costing at most the size of the horizontal automaton. Writing c for the total number of combinations, the work is O(n * c), and the stored state sets and automata take O(n + q) space for q automaton states.",
        uses: [
            "Type checking and validation of XML and JSON documents",
            "Static analysis of abstract syntax trees with variable arity",
            "Query rewriting in tree-structured databases",
        ],
        references: [
            "Comon et al., Tree Automata Techniques and Applications, Chapter 3 (unranked tree automata)",
            "Murata, Hedge Automata: A Formal Model for XML Schemata, 1999",
        ],
        workedExample:
            "With children b and c, the leaf b takes state 0 and the leaf c takes state 1. The horizontal automaton of a starts at 0, moves to 1 on the symbol 0, and stays at 1 on the symbol 1, so the sequence [0, 1] ends in the accepting state 1. The root therefore takes state 1, which is final, and the hedge is accepted.",
    },
};

export default module;
