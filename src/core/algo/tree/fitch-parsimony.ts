/**
 * fitch-parsimony.ts - Fitch Maximum Parsimony
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a tree whose leaves carry observed character states, parsimony asks
 * for the fewest state changes on the edges that explain the observations.
 * Fitch's algorithm answers this with one postorder pass. Each node keeps the
 * set of states that are optimal for its subtree. At an internal node, count
 * how many child sets contain each state: if m children agree on a state, the
 * other (k - m) children must change, and only the states reaching m survive.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k) for n nodes and at most k states per set
 *   Space: O(n * k) for the stored state sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - Its children are ORANGE (active); finished nodes are GREEN (sorted).
 *   - The frame meta records the state counts and the running score.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The score equals the Sankoff dynamic program for equal change costs.
 *   - The surviving set always contains at least one optimal state.
 *   - For a binary node the rule reduces to intersection, or union plus one.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    leafStates?: Record<string, string>;
};

const DEFAULT_PARENTS: Record<string, string | null> = {
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
    H: "G",
};

const DEFAULT_LEAF_STATES: Record<string, string> = {
    D: "0",
    E: "1",
    F: "1",
    H: "0",
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENTS),
    );
    breakParentCycles(parentMap);
    const ids = task.ids ?? [
        ...new Set([
            ...parentMap.keys(),
            ...[...parentMap.values()].filter((p): p is string => p !== null),
        ]),
    ];
    const leafStates = task.leafStates ?? DEFAULT_LEAF_STATES;
    const alphabet = [...new Set(Object.values(leafStates))].sort();

    const children = new Map<string, string[]>();
    for (const id of ids) children.set(id, []);
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent && parent !== id && ids.includes(parent)) children.get(parent)?.push(id);
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id);
            return parent === null || parent === undefined || !ids.includes(parent);
        }) ?? ids[0];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((node) => [node.id, node]));

    const order: string[] = [];
    if (root !== undefined) {
        const stack: Array<{ id: string; expanded: boolean }> = [{ id: root, expanded: false }];
        while (stack.length > 0) {
            const top = stack[stack.length - 1] as { id: string; expanded: boolean };
            if (top.expanded) {
                order.push(top.id);
                stack.pop();
                continue;
            }
            top.expanded = true;
            const kids = children.get(top.id) ?? [];
            for (let i = kids.length - 1; i >= 0; i -= 1) {
                stack.push({ id: kids[i] as string, expanded: false });
            }
        }
    }

    const stateSets = new Map<string, string[]>();
    const processed = new Set<string>();
    let score = 0;

    let step = 0;
    let current = "";
    let childSet: string[] = [];
    const statesFor = (id: string): EntityState =>
        id === current
            ? "comparing"
            : childSet.includes(id)
              ? "active"
              : processed.has(id)
                ? "sorted"
                : "unvisited";

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) node.state = statesFor(String(node.value));
        for (const edge of edges) {
            const child = String(byId.get(edge.targetId)?.value ?? "");
            edge.state =
                child === current
                    ? "active"
                    : childSet.includes(child)
                      ? "path"
                      : processed.has(child)
                        ? "sorted"
                        : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Running Fitch parsimony on ${ids.length} node(s) with ${Object.keys(leafStates).length} observed leaf state(s).`,
        0,
        { nodes: ids.length, score: 0 },
    );

    if (root === undefined) {
        yield snap("The tree is empty, so the parsimony score is 0.", 8, { score: 0 });
        return;
    }

    yield snap(`Postorder: ${order.join(" -> ")}.`, 1, { postorder: order.join(","), score: 0 });

    for (const id of order) {
        current = id;
        const kids = children.get(id) ?? [];
        childSet = [...kids];
        if (kids.length === 0) {
            const observed = leafStates[id];
            const states =
                observed === undefined ? (alphabet.length > 0 ? alphabet : ["?"]) : [observed];
            stateSets.set(id, states);
            processed.add(id);
            yield snap(`Leaf ${id} contributes state(s) ${states.join("/")}.`, 2, {
                node: id,
                stateSet: states.join("/"),
                score,
            });
            continue;
        }

        const counts = new Map<string, number>();
        for (const child of kids) {
            for (const state of stateSets.get(child) ?? []) {
                counts.set(state, (counts.get(state) ?? 0) + 1);
            }
        }
        const countText = [...counts.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([state, count]) => `${state}:${count}`)
            .join(" ");
        yield snap(`Node ${id} counts child states (${countText}).`, 3, {
            node: id,
            counts: countText,
            score,
            children: kids.join(","),
        });

        let best = 0;
        for (const count of counts.values()) best = Math.max(best, count);
        yield snap(`The largest agreement at ${id} is m = ${best}.`, 4, {
            node: id,
            m: best,
            score,
        });

        const increment = kids.length - best;
        score += increment;
        yield snap(
            increment === 0
                ? `Every child shares a state, so ${id} adds no changes.`
                : `${kids.length} children but only ${best} agree, so add ${increment} change(s).`,
            5,
            { node: id, increment, score },
        );

        const surviving = [...counts.entries()]
            .filter(([, count]) => count === best)
            .map(([state]) => state)
            .sort();
        stateSets.set(id, surviving);
        processed.add(id);
        yield snap(`Keep {${surviving.join(", ")}} at ${id}; running score is ${score}.`, 6, {
            node: id,
            stateSet: surviving.join(","),
            score,
        });
    }

    current = root;
    childSet = [];
    yield snap(`The root ${root} is processed; the score can no longer change.`, 7, {
        root,
        rootStates: (stateSets.get(root) ?? []).join(","),
        score,
    });

    yield snap(`Done: ${score} state change(s) explain the observed leaves.`, 8, {
        score,
        rootStates: (stateSets.get(root) ?? []).join(","),
        nodes: ids.length,
    });
}

const module: AlgorithmModule = {
    id: "fitch-parsimony",
    name: "Fitch Parsimony",
    category: "tree",
    complexity: { time: "O(n * k)", space: "O(n * k)" },
    defaultInput: {
        parentMap: DEFAULT_PARENTS,
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        leafStates: DEFAULT_LEAF_STATES,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and the observed state of every leaf",
        "process the nodes in postorder",
        "for a leaf, its state set is the single observed state",
        "for an internal node, count how many child sets contain each state",
        "let m be the largest of those counts",
        "add the number of children minus m to the parsimony score",
        "keep only the states whose count equals m",
        "continue until the root has been processed",
        "done: the total score is the minimum number of state changes",
    ],
    education: {
        intuition:
            "A state that many children already share is cheap to keep at the parent, because only the remaining children need an edge change. Fitch's rule does exactly that locally: keep the states with the widest child agreement and charge one change for every child that disagrees. Because each subtree is summarized by its optimal state set, the local choices compose into a globally optimal score.",
        invariants: [
            "The set at a node contains exactly the states that attain the minimum subtree cost.",
            "The running score equals the minimum number of changes inside every processed subtree.",
            "A child whose state is absent from the parent set contributes one change at its edge.",
        ],
        correctness:
            "For equal change costs, the Sankoff recurrence at a node is cost(s) = sum over children of (min cost of the child + 0 if s is in the child's optimal set, else 1). Writing m for the minimum child cost and c(s) for how many children contain s gives cost(s) = sum m + (k - c(s)). Minimizing over s keeps the states with maximum c(s) and adds k - max c(s). Fitch's rule is therefore exactly the Sankoff recurrence restricted to optimal states, and induction over the postorder proves the root score is optimal.",
        complexityRationale:
            "Each node is processed once. Combining children scans every state in every child set, and the total size of all sets is at most O(n * k), so the time is O(n * k). Storing one set per node and the child lists uses O(n * k) space.",
        uses: [
            "Scoring phylogenetic trees under maximum parsimony",
            "Reconstructing ancestral character states in comparative biology",
            "Teaching the difference between parsimony and likelihood methods",
        ],
        references: [
            "Fitch, Toward Defining the Course of Evolution: Minimum Change for a Specific Tree Topology, 1971",
            "Sankoff, Minimal Mutation Trees of Sequences, 1975",
            "Semple and Steel, Phylogenetics, chapter on parsimony",
        ],
        workedExample:
            "For leaves D=0 and E=1 under B, the sets {0} and {1} disagree, so B keeps {0,1} and the score rises by 1. If F=1 and H=0 under C and G, the sets at C combine to {0,1} with another change. The root then sees how many of B and C share a state and adds only the remaining disagreements.",
    },
};

export default module;
