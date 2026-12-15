/**
 * camin-sokal-parsimony.ts - Camin-Sokal Parsimony
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Camin-Sokal parsimony scores a character on a rooted tree when evolution is
 * irreversible: a 0 may become a 1, but a 1 can never return to 0. For one
 * character the cheapest assignment is found by a post-order dynamic program
 * that keeps two costs per node, f(u, 0) and f(u, 1), the cheapest cost of the
 * subtree below u when u carries that state. From a 0 a child may be 0 for
 * free or 1 at the price of one gain; from a 1 every child must stay 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k) - every node and character is processed once
 *   Space: O(n * k) for the two cost tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being evaluated is YELLOW (comparing).
 *   - Nodes already evaluated are GREEN (sorted).
 *   - Observed leaves are BLUE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Both states are kept at every node, since either may be cheaper.
 *   - A character whose leaves are all 1 scores 0: the whole tree stays 1.
 *   - The total score is the sum of the independent character scores.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface CaminInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    states?: Record<string, Record<string, number>>;
}

const DEFAULT_PARENT: Record<string, string | null> = { B: "A", C: "A", D: "B", E: "B" };
const DEFAULT_IDS = ["A", "B", "C", "D", "E"];
const DEFAULT_STATES: Record<string, Record<string, number>> = {
    C: { c1: 0, c2: 0 },
    D: { c1: 1, c2: 0 },
    E: { c1: 0, c2: 1 },
};
const INF = 1_000_000;

const show = (value: number): number | string => (value >= INF ? "inf" : value);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CaminInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT),
    );
    const ids = [...new Set(task.ids ?? DEFAULT_IDS)];
    for (const [child, parent] of parentMap) {
        if (!ids.includes(child)) {
            ids.push(child);
        }
        if (parent !== null && !ids.includes(parent)) {
            ids.push(parent);
        }
    }
    const states = task.states ?? DEFAULT_STATES;
    const characters = [...new Set(Object.values(states).flatMap((s) => Object.keys(s)))].sort();

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id) ?? null;
            return parent === null || !ids.includes(parent);
        }) ?? ids[0];

    const baseNodes = makeTreeNodes(parentMap, ids);
    const baseEdges = makeTreeEdges(parentMap, ids);
    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, "unvisited");
    }
    const observed = (id: string): boolean =>
        Object.values(states[id] ?? {}).length > 0 && (children.get(id) ?? []).length === 0;

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: baseNodes.map((n) => ({
                ...n,
                state: stateOf.get(n.label) ?? "unvisited",
                metadata: { ...n.metadata },
            })),
            edges: baseEdges.map((e) => ({ ...e }) as VisualEdge),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    if (root === undefined) {
        yield emit("The tree is empty: the score is 0.", 6, { totalScore: 0 });
        return;
    }

    yield emit(`Read ${ids.length} nodes and ${characters.length} character(s).`, 0, {
        root,
        characters: characters.length,
    });

    const postOrder: string[] = [];
    const stack: string[] = [root];
    const seen = new Set<string>();
    while (stack.length > 0) {
        const u = stack.pop() as string;
        if (seen.has(u)) {
            continue;
        }
        seen.add(u);
        postOrder.push(u);
        for (const child of children.get(u) ?? []) {
            stack.push(child);
        }
    }
    postOrder.reverse();

    let totalScore = 0;
    for (const character of characters) {
        const f0 = new Map<string, number>();
        const f1 = new Map<string, number>();
        for (const id of ids) {
            stateOf.set(id, observed(id) ? "highlight" : "unvisited");
        }

        for (const id of ids) {
            if ((children.get(id) ?? []).length > 0) {
                continue;
            }
            const value = states[id]?.[character];
            if (value === 0) {
                f0.set(id, 0);
                f1.set(id, INF);
            } else if (value === 1) {
                f0.set(id, INF);
                f1.set(id, 0);
            } else {
                f0.set(id, 0);
                f1.set(id, 0);
            }
            stateOf.set(id, "comparing");
            yield emit(
                `Character ${character}: leaf ${id} is ${value === undefined ? "unknown" : value}; set its two costs.`,
                1,
                {
                    character,
                    node: id,
                    f0: show(f0.get(id) ?? 0),
                    f1: show(f1.get(id) ?? 0),
                },
            );
            stateOf.set(id, "sorted");
        }

        for (const u of postOrder) {
            const kids = children.get(u) ?? [];
            if (kids.length === 0) {
                continue;
            }
            stateOf.set(u, "comparing");
            yield emit(`Process ${u} after all of its children.`, 2, { character, node: u });

            let cost0 = 0;
            let cost1 = 0;
            for (const child of kids) {
                const c0 = f0.get(child) ?? 0;
                const c1 = f1.get(child) ?? 0;
                cost0 += Math.min(c0, 1 + c1);
                cost1 += c1;
            }
            f0.set(u, cost0);
            yield emit(
                `f(${u}, 0) = sum over children of min(f(c, 0), 1 + f(c, 1)) = ${show(cost0)}.`,
                3,
                { character, node: u, state: 0, cost: show(cost0) },
            );
            f1.set(u, cost1);
            yield emit(`f(${u}, 1) = sum over children of f(c, 1) = ${show(cost1)}.`, 4, {
                character,
                node: u,
                state: 1,
                cost: show(cost1),
            });
            stateOf.set(u, "sorted");
        }

        const score = Math.min(f0.get(root) ?? 0, f1.get(root) ?? 0);
        totalScore += score;
        yield emit(`Character ${character} costs ${show(score)}; total is ${totalScore}.`, 5, {
            character,
            score: show(score),
            totalScore,
        });
    }

    yield emit(`The Camin-Sokal score is ${totalScore}.`, 6, { totalScore });
}

const module: AlgorithmModule = {
    id: "camin-sokal-parsimony",
    name: "Camin-Sokal Parsimony",
    category: "tree",
    complexity: { time: "O(n * k)", space: "O(n * k)" },
    defaultInput: { parentMap: DEFAULT_PARENT, ids: DEFAULT_IDS, states: DEFAULT_STATES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the rooted tree and the observed leaf states",
        "for a leaf with state s, set f(s) = 0 and f(other) = infinity",
        "process the nodes from the leaves up to the root",
        "f(u, 0) = sum over children of min(f(c, 0), 1 + f(c, 1))",
        "f(u, 1) = sum over children of f(c, 1)",
        "the score of a character is min(f(root, 0), f(root, 1))",
        "the total score sums the character scores",
    ],
    education: {
        intuition:
            "Reversible parsimony lets a character flip back and forth, but many data sets describe traits that can only be gained, such as the appearance of a structure. Camin-Sokal models exactly that: 0 to 1 costs one step, 1 to 0 is forbidden. The dynamic program keeps, for every node, the cheapest cost of its subtree under each of the two states, so a parent can price a gain only where a child actually needs it.",
        invariants: [
            "f(u, s) is the minimum number of gains inside the subtree of u when u has state s.",
            "A child of a node in state 1 must also be in state 1, because losses are forbidden.",
            "Observed leaves have zero cost in their observed state and infinite cost in the other.",
        ],
        correctness:
            "The recurrence is a shortest-path relaxation on the state assignments of the subtree. For state 0 at u, each child independently contributes either its 0-cost or its 1-cost plus the one gain on the edge, and the minimum is taken per child because the children are independent. For state 1 at u, no child may lose the character, so only the 1-cost is available. By induction from the leaves, f(root, s) is the cheapest assignment with the root in s, and the smaller of the two is the optimal score.",
        complexityRationale:
            "Every node is evaluated once per character, and the work per node is proportional to its number of children, which sums to O(n) per character. Two cost values per node per character are stored, giving O(n * k) space for k characters.",
        uses: [
            "Scoring irreversible morphological characters in cladistics",
            "Reconstructing gain-only traits such as the origin of a complex organ",
            "Teaching the difference between reversible and directed parsimony",
        ],
        references: [
            "J. H. Camin and R. R. Sokal, A method for deducing branching sequences in phylogeny, Evolution 19 (1965), 311-326",
            "D. Sankoff, Minimal mutation trees of sequences, SIAM Journal on Applied Mathematics 28 (1975), 35-42",
            "W. P. Maddison and D. R. Maddison, MacClade: Analysis of Phylogeny and Character Evolution, Sinauer, 1992",
        ],
        workedExample:
            "On A with children B and C, and B with children D and E, one character has D = 1, E = 0, C = 0. The leaves get f(D) = (inf, 0), f(E) = (0, inf), f(C) = (0, inf). For B: f(0) = min(inf, 1 + 0) + min(0, 1 + inf) = 1, and f(1) = 0 + inf = inf. For A: f(0) = min(1, 1 + inf) + min(0, 1 + inf) = 1, and f(1) = inf + inf = inf. The score is min(1, inf) = 1, one gain on the edge to D.",
    },
};

export default module;
