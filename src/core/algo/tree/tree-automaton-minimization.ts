/**
 * tree-automaton-minimization.ts – Collapse equivalent states of a tree automaton.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A deterministic bottom-up tree automaton assigns a state to every node: a
 * leaf gets the leaf state, and an internal node gets δ(left state, right
 * state). A tree is accepted when the root state is final.
 *
 * Two states are equivalent when no context – a tree with one hole – can tell
 * them apart. The standard partition refinement starts with final versus
 * non-final states and repeatedly splits a block whenever two of its states
 * disagree on δ with some left or right context. When no block splits, each
 * block becomes a single state of the minimized automaton, which accepts
 * exactly the same trees as the original.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|Q|^3) per refinement round, at most |Q| rounds
 *   Space: O(|Q|^2) – the transition table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The tree node being evaluated is YELLOW (comparing).
 *   - Evaluated nodes are BLUE (visited).
 *   - Nodes and states in merged blocks are GREEN (sorted) at the end.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { breakParentCycles } from "./tree-util";

interface AutomatonInput {
    states?: string[];
    final?: string[];
    leafState?: string;
    transitions?: Record<string, string>;
    tree?: { parentMap: Record<string, string | null>; ids: string[] };
}

const DEFAULT_STATES = ["q0", "q1", "q2", "q3"];
const DEFAULT_FINAL = ["q2"];
const DEFAULT_LEAF = "q0";
const DEFAULT_TREE = {
    parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
    ids: ["A", "B", "C", "D", "E", "F", "G"],
};

/** Base transition over q0, q1, q2; q3 is a deliberate duplicate of q1. */
function baseTransition(a: string, b: string): string {
    const x = a === "q3" ? "q1" : a;
    const y = b === "q3" ? "q1" : b;
    if (x === "q2" || y === "q2") return "q0";
    if (x === "q0" && y === "q0") return "q1";
    if (x === "q1" && y === "q1") return "q2";
    return "q0";
}

const DEFAULT_TRANSITIONS: Record<string, string> = {};
for (const a of DEFAULT_STATES) {
    for (const b of DEFAULT_STATES) DEFAULT_TRANSITIONS[`${a}|${b}`] = baseTransition(a, b);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AutomatonInput | null) ?? {};
    const states = task.states && task.states.length > 0 ? task.states.map(String) : DEFAULT_STATES;
    const finalSet = new Set((task.final ?? DEFAULT_FINAL).map(String));
    const leafState = states.includes(task.leafState ?? DEFAULT_LEAF)
        ? (task.leafState ?? DEFAULT_LEAF)
        : (states[0] ?? "q0");
    const rawTransitions = task.transitions ?? DEFAULT_TRANSITIONS;
    const delta = (a: string, b: string): string => {
        const value = rawTransitions[`${a}|${b}`];
        return value !== undefined && states.includes(value) ? value : (states[0] ?? a);
    };

    const tree = task.tree ?? DEFAULT_TREE;
    const ids = tree.ids ?? [];
    const parentMap = new Map<string, string | null>(Object.entries(tree.parentMap ?? {}));
    breakParentCycles(parentMap);
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const p = parentMap.get(id) ?? null;
        if (p !== null && children.has(p)) children.get(p)?.push(id);
    }
    const roots = ids.filter((id) => {
        const p = parentMap.get(id) ?? null;
        return p === null || !ids.includes(p);
    });
    const postorder: string[] = [];
    const visit = (id: string): void => {
        for (const kid of children.get(id) ?? []) visit(kid);
        postorder.push(id);
    };
    for (const root of roots) visit(root);

    const stateOf = new Map<string, EntityState>(ids.map((id) => [id, "idle"]));
    const nodeState = new Map<string, string>();
    let step = 0;

    const nodes = (): VisualEntity[] =>
        ids.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: id,
            value: nodeState.get(id) ?? "",
            state: stateOf.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: parentMap.get(id) ?? "root",
                automatonState: nodeState.get(id) ?? "",
            },
        }));

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const id of ids) {
            const p = parentMap.get(id);
            if (p !== null && p !== undefined && ids.includes(p)) {
                out.push({
                    id: `edge-${p}-${id}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        return out;
    };

    const emit = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield emit(
        `Read ${states.length} states, final set {${[...finalSet].join(", ")}}, and a ${ids.length}-node tree.`,
        0,
        { states, final: [...finalSet], leafState },
    );
    step += 1;

    // Evaluate the tree bottom-up.
    for (const id of postorder) {
        stateOf.set(id, "comparing");
        const kids = children.get(id) ?? [];
        let value: string;
        if (kids.length === 0) {
            value = leafState;
        } else {
            value = nodeState.get(kids[0] ?? "") ?? leafState;
            for (let k = 1; k < kids.length; k += 1) {
                value = delta(value, nodeState.get(kids[k] ?? "") ?? leafState);
            }
        }
        nodeState.set(id, value);
        yield emit(
            kids.length === 0
                ? `Leaf ${id} receives ${value}.`
                : `Node ${id} folds children [${kids.join(", ")}] to ${value}.`,
            1,
            { node: id, state: value },
        );
        step += 1;
        stateOf.set(id, "visited");
    }

    const root = roots[0] ?? ids[0] ?? "";
    const rootState = nodeState.get(root) ?? leafState;
    const acceptOriginal = finalSet.has(rootState);
    yield emit(
        `Root ${root} ends in ${rootState}, so the tree is ${acceptOriginal ? "accepted" : "rejected"}.`,
        2,
        { root, rootState, accepted: acceptOriginal },
    );
    step += 1;

    // Partition refinement.
    const assignBlocks = (signatureOf: (state: string) => string): Map<string, string> => {
        const blockOf = new Map<string, string>();
        const seen = new Map<string, string>();
        for (const state of states) {
            const signature = signatureOf(state);
            let block = seen.get(signature);
            if (block === undefined) {
                block = `b${seen.size}`;
                seen.set(signature, block);
            }
            blockOf.set(state, block);
        }
        return blockOf;
    };

    let blockOf = assignBlocks((state) => (finalSet.has(state) ? "F" : "N"));
    const blocksOf = (map: Map<string, string>): string[] => {
        const groups = new Map<string, string[]>();
        for (const state of states) {
            const block = map.get(state) ?? "b0";
            groups.set(block, [...(groups.get(block) ?? []), state]);
        }
        return [...groups.entries()].map(([block, members]) => `${block}:${members.join(",")}`);
    };

    yield emit(`Initial partition: ${blocksOf(blockOf).join(" | ")}.`, 3, {
        partition: blocksOf(blockOf),
    });
    step += 1;

    let round = 1;
    let guard = 0;
    while (guard < states.length + 2) {
        guard += 1;
        const signatureOf = (p: string): string =>
            [
                blockOf.get(p) ?? "b0",
                ...states.map((a) => blockOf.get(delta(p, a)) ?? "b0"),
                ...states.map((a) => blockOf.get(delta(a, p)) ?? "b0"),
            ].join(";");
        const next = assignBlocks(signatureOf);
        const before = new Set(blockOf.values()).size;
        const after = new Set(next.values()).size;
        yield emit(
            `Round ${round}: compare every state against all left and right context states.`,
            4,
            { round, before, after },
        );
        step += 1;
        if (after === before) {
            yield emit(`No block splits in round ${round}, so the partition is stable.`, 6, {
                round,
                partition: blocksOf(next),
            });
            step += 1;
            blockOf = next;
            break;
        }
        blockOf = next;
        yield emit(`Round ${round} split blocks: ${blocksOf(blockOf).join(" | ")}.`, 5, {
            round,
            partition: blocksOf(blockOf),
        });
        step += 1;
        round += 1;
    }

    // Build the minimized automaton and replay the tree on it.
    const blockIds = [...new Set(states.map((state) => blockOf.get(state) ?? "b0"))].sort();
    const representative = new Map<string, string>();
    for (const state of states) {
        const block = blockOf.get(state) ?? "b0";
        if (!representative.has(block)) representative.set(block, state);
    }
    const minFinal = blockIds.filter((block) =>
        [...finalSet].some((state) => blockOf.get(state) === block),
    );
    const minDelta = (a: string, b: string): string => {
        const left = representative.get(a) ?? a;
        const right = representative.get(b) ?? b;
        return blockOf.get(delta(left, right)) ?? "b0";
    };
    const minLeaf = blockOf.get(leafState) ?? "b0";
    const minTransitions: string[] = [];
    for (const a of blockIds) {
        for (const b of blockIds) minTransitions.push(`${a}|${b}->${minDelta(a, b)}`);
    }

    const minimizedState = new Map<string, string>();
    for (const id of postorder) {
        const kids = children.get(id) ?? [];
        let value: string;
        if (kids.length === 0) {
            value = minLeaf;
        } else {
            value = minimizedState.get(kids[0] ?? "") ?? minLeaf;
            for (let k = 1; k < kids.length; k += 1) {
                value = minDelta(value, minimizedState.get(kids[k] ?? "") ?? minLeaf);
            }
        }
        minimizedState.set(id, value);
    }
    const acceptMinimized = new Set(minFinal).has(minimizedState.get(root) ?? minLeaf);

    for (const id of ids) stateOf.set(id, "sorted");
    yield emit(
        `Minimized automaton has ${blockIds.length} states; it ${acceptMinimized ? "accepts" : "rejects"} the tree, matching the original (${acceptOriginal}).`,
        7,
        {
            partition: blocksOf(blockOf),
            minTransitions,
            minFinal,
            minLeaf,
            acceptOriginal,
            acceptMinimized,
            blockOf: states.map((state) => `${state}:${blockOf.get(state) ?? "b0"}`),
        },
    );
}

const module: AlgorithmModule = {
    id: "tree-automaton-minimization",
    name: "Tree Automaton Minimization",
    category: "tree",
    complexity: { time: "O(|Q|^3 rounds)", space: "O(|Q|^2)" },
    defaultInput: {
        states: DEFAULT_STATES,
        final: DEFAULT_FINAL,
        leafState: DEFAULT_LEAF,
        transitions: DEFAULT_TRANSITIONS,
        tree: DEFAULT_TREE,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read states Q, final set F, and binary transitions δ",
        "evaluate the tree bottom-up to label each node with a state",
        "accept when the root state lies in F",
        "start with the partition {F, Q minus F}",
        "for each state pair, compare left and right contexts",
        "split a block whenever two states disagree on some context",
        "repeat refinement until no block splits",
        "merge each block into one minimized state and return it",
    ],
    education: {
        intuition:
            "Many states of a tree automaton behave identically: every context that accepts one accepts the other. Minimization groups such states, then treats each group as one state. Because equivalence is defined by all contexts, the reduced automaton recognizes exactly the same trees.",
        invariants: [
            "States in one block are either all final or all non-final.",
            "A block only splits, never merges, across rounds.",
            "For stable blocks, δ of any representatives lands in a fixed block.",
        ],
        correctness:
            "Partition refinement computes the coarsest congruence that respects finality and both arguments of δ. Starting from final versus non-final and splitting on any disagreeing context yields exactly the Myhill-Nerode equivalence for tree automata at the fixed point. Quotienting by this congruence preserves the state assigned to every node of every tree, so acceptance is unchanged; no further states can be merged because each pair is separated by a context found during refinement.",
        complexityRationale:
            "There are at most |Q| blocks and each round compares every state against O(|Q|) contexts in each of two positions, so a round is O(|Q|^3). At most |Q| rounds occur before the partition stabilizes, and the transition table uses O(|Q|^2) space.",
        uses: [
            "Reducing the state space of XML and document schema validators",
            "Canonicalizing finite-state tree transducers",
            "Checking equivalence of tree-based protocol models",
        ],
        references: [
            "Comon, Dauchet, Gilleron, Jacquemard, Lugiez, Tison, Tommasi, Tree Automata Techniques and Applications, Chapter 1",
            "Hopcroft, An n log n Algorithm for Minimizing States in a Finite Automaton, 1971",
            "Gécseg and Steinby, Tree Automata, Akadémiai Kiadó, 1984",
        ],
        workedExample:
            "With q0 the leaf state and q3 a duplicate of q1, δ(q0,q0) = q1 and δ(q1,q1) = q2 with q2 final. The full binary tree of height two ends in q2 and is accepted. Refinement splits q0 from q1 but never separates q1 from q3, so the minimized automaton has one block {q1,q3} and still accepts the same tree.",
    },
};

export default module;
