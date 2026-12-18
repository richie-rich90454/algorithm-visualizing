/**
 * sankoff-parsimony.ts – Sankoff Parsimony (small parsimony)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a tree whose leaves carry observed character states, parsimony asks
 * for an assignment of states to the internal nodes that minimizes the number
 * of state changes along the edges. Sankoff's dynamic program generalizes
 * Fitch's two-pass method to arbitrary degree and arbitrary state costs. For
 * every node v and state s it stores the cheapest cost of the subtree below v
 * when v is forced to s:
 *
 *   cost(v, s) = sum over children c of min_t ( cost(c, t) + [t != s] ).
 *
 * A leaf is free on its observed state and impossible elsewhere. The minimum
 * at the root is the parsimony score, and a second pass picks the cheapest
 * child state at each step to reconstruct an optimal assignment.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · k^2) – n nodes and k states
 *   Space: O(n · k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node currently processed is YELLOW (comparing).
 *   - A finalized cost row is GREEN (sorted).
 *   - The final assignment is CYAN (path) along the tree.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Correct for multifurcating trees, unlike the plain Fitch set merge.
 *   - With unit change costs it computes the same optimum as Fitch on binary
 *     trees.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    states?: Record<string, string>;
};

const DEFAULT_PARENTS: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
};

const DEFAULT_STATES: Record<string, string> = { D: "0", E: "1", F: "2", G: "2" };

const INF = Number.POSITIVE_INFINITY;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENTS),
    );
    const ids = task.ids ?? Object.keys(DEFAULT_PARENTS);
    const observed = task.states ?? DEFAULT_STATES;
    const alphabet = [...new Set(Object.values(observed))].sort();
    const states = alphabet.length > 0 ? alphabet : ["0"];
    const n = ids.length;

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent && parent !== id && ids.includes(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id);
            return parent === null || parent === undefined || !ids.includes(parent);
        }) ?? ids[0];

    const stateOf = new Map<string, EntityState>();
    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | Record<string, string>> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, ids).map((node) => ({
            ...node,
            state: stateOf.get(node.id) ?? "unvisited",
        })),
        edges: makeTreeEdges(parentMap, ids),
        description,
        codeLineNumber,
        layout: "tree",
        meta,
    });

    yield snap("Read the tree, the leaf states, and the state alphabet.", 0, {
        nodeCount: n,
        alphabet: states.join(""),
    });
    step += 1;

    if (n === 0) {
        yield snap("Empty tree – nothing to score.", 7, { score: 0 });
        return;
    }

    const cost = new Map<string, Map<string, number>>();
    const postorder: string[] = [];
    const seen = new Set<string>();
    const stack: Array<{ node: string; expanded: boolean }> = [
        { node: root as string, expanded: false },
    ];
    while (stack.length > 0) {
        const frame = stack.pop() as { node: string; expanded: boolean };
        if (frame.expanded) {
            postorder.push(frame.node);
        } else {
            if (seen.has(frame.node)) continue;
            seen.add(frame.node);
            stack.push({ node: frame.node, expanded: true });
            for (const child of [...(children.get(frame.node) ?? [])].reverse()) {
                stack.push({ node: child, expanded: false });
            }
        }
    }

    const rowText = (row: Map<string, number>): string =>
        states
            .map((s) => `${s}:${Number.isFinite(row.get(s) ?? INF) ? row.get(s) : "∞"}`)
            .join(" ");

    for (const node of postorder) {
        stateOf.set(`node-${node}`, "comparing");
        yield snap(`Processing ${node} in post-order.`, 1, { node });
        step += 1;

        const kids = children.get(node) ?? [];
        const row = new Map<string, number>();
        if (kids.length === 0) {
            for (const s of states) {
                row.set(s, observed[node] === s ? 0 : INF);
            }
            cost.set(node, row);
            stateOf.set(`node-${node}`, "sorted");
            yield snap(`Leaf ${node}: ${rowText(row)}.`, 2, { node, row: rowText(row) });
            step += 1;
            continue;
        }

        yield snap(`Evaluating every state of ${node}.`, 3, { node, states: states.length });
        step += 1;

        for (const s of states) {
            let total = 0;
            for (const child of kids) {
                const childRow = cost.get(child) ?? new Map<string, number>();
                let cheapest = INF;
                for (const t of states) {
                    const value = (childRow.get(t) ?? INF) + (t === s ? 0 : 1);
                    if (value < cheapest) {
                        cheapest = value;
                    }
                }
                total += cheapest;
            }
            row.set(s, total);
        }
        cost.set(node, row);
        stateOf.set(`node-${node}`, "sorted");
        yield snap(`cost(${node}) = {${rowText(row)}}.`, 4, { node, row: rowText(row) });
        step += 1;
    }

    const rootRow = cost.get(root as string) ?? new Map<string, number>();
    let rootState = states[0] as string;
    let score = INF;
    for (const s of states) {
        if ((rootRow.get(s) ?? INF) < score) {
            score = rootRow.get(s) as number;
            rootState = s;
        }
    }
    const assignment = new Map<string, string>([[root as string, rootState]]);
    yield snap(`The cheapest root state is ${rootState} with score ${score}.`, 5, {
        state: rootState,
        score,
    });
    step += 1;

    const preorder: string[] = [];
    const queue: string[] = [root as string];
    const reached = new Set<string>([root as string]);
    while (queue.length > 0) {
        const node = queue.shift() as string;
        preorder.push(node);
        for (const child of children.get(node) ?? []) {
            if (reached.has(child)) continue;
            reached.add(child);
            queue.push(child);
        }
    }

    for (const node of preorder) {
        if (node !== root) {
            const parent = parentMap.get(node);
            const parentState = parent ? (assignment.get(parent) ?? rootState) : rootState;
            const row = cost.get(node) ?? new Map<string, number>();
            let chosen = states[0] as string;
            let best = INF;
            for (const s of states) {
                const value = (row.get(s) ?? INF) + (s === parentState ? 0 : 1);
                if (value < best) {
                    best = value;
                    chosen = s;
                }
            }
            assignment.set(node, chosen);
        }
        stateOf.set(`node-${node}`, "path");
        yield snap(`Assigned ${node} the state ${assignment.get(node)}.`, 6, {
            node,
            state: assignment.get(node) ?? "",
        });
        step += 1;
    }

    for (const id of ids) {
        stateOf.set(`node-${id}`, "sorted");
    }
    const assignmentMeta: Record<string, string> = {};
    for (const id of ids) {
        assignmentMeta[id] = assignment.get(id) ?? "";
    }
    yield snap(
        `Done: minimum of ${score} change(s) with assignment ${ids.map((id) => `${id}=${assignmentMeta[id]}`).join(", ")}.`,
        7,
        { score, assignment: assignmentMeta },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Work bottom-up and ask, for every node and every possible state, how expensive its subtree becomes if the node is forced to that state. A child contributes its own cheapest state, plus one when that state differs from the parent's. The root's cheapest entry is the answer, and a top-down pass recovers the choices.",
        invariants: [
            "cost(v, s) is the minimum number of changes inside v's subtree when v is fixed to s.",
            "Leaves are free only on their observed state.",
            "The reconstructed child state minimizes cost(child, t) + [t != parent state].",
        ],
        correctness:
            "The recurrence enumerates every state of every child, so it considers all assignments consistent with v = s and keeps the cheapest per child independently; the subtrees are disjoint, so summing is exact. Induction over the post-order proves every row is optimal for its subtree. The root minimum is therefore the global optimum, and the top-down pass follows a chain of optimal choices to an assignment attaining it.",
        complexityRationale:
            "Each node evaluates k states and, for each, scans k states of every child, so a node with d children costs O(d · k^2) and the whole tree O(n · k^2). Storing one row of k values per node uses O(n · k) space.",
        uses: [
            "Phylogenetic inference with morphological or molecular characters",
            "Ancestral state reconstruction",
            "Weighted character coding where changes have different costs",
        ],
        references: [
            "Sankoff, Minimum mutation trees of sequences (1975)",
            "Fitch, Toward defining the course of evolution (1971)",
            "Semple and Steel, Phylogenetics, Chapter 5",
        ],
        workedExample:
            "With leaves D=0, E=1 under B and F=2, G=2 under C, B costs 1 for state 0 or 1 and more for 2, while C is free at 2. At the root, choosing 2 pays 1 for B and 0 for C, for a total of 1.",
    },
    id: "sankoff-parsimony",
    name: "Sankoff Parsimony",
    category: "tree",
    complexity: { time: "O(n·k²)", space: "O(n·k)" },
    defaultInput: {
        parentMap: DEFAULT_PARENTS,
        ids: ["A", "B", "C", "D", "E", "F", "G"],
        states: DEFAULT_STATES,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree, leaf states, and the state alphabet",
        "for each node in post-order",
        "for a leaf set cost 0 on its observed state and infinity elsewhere",
        "for an internal node and each state s",
        "cost(v, s) ← sum over children of the cheapest child state, plus 1 when it differs from s",
        "score ← the cheapest state at the root",
        "walk down in pre-order choosing the cheapest child state",
        "done: report the minimum score and an assignment",
    ],
};

export default module;
