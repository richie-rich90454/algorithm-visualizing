/**
 * felsenstein-pruning.ts - Felsenstein's Pruning Algorithm
 *
 * Likelihood of leaf observations on a tree under a two-state substitution
 * model. Each node keeps a message: the probability of the observed leaves
 * below it given each possible state at the node. Leaves are indicator
 * vectors, and an internal node multiplies child messages pushed through the
 * transition matrix. The root message is averaged over the prior.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface PruningInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    observations?: Record<string, number>;
    transition?: number;
    prior?: number[];
}

type Pair = [number, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PruningInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F"];
    const observations: Record<string, number> = task.observations ?? { D: 0, E: 1, F: 1 };
    const p = Math.min(0.5, Math.max(0, task.transition ?? 0.1));
    const prior: Pair = [Math.max(0, task.prior?.[0] ?? 0.5), Math.max(0, task.prior?.[1] ?? 0.5)];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    for (const [child, parent] of parentMap) {
        if (parent && children.has(parent)) {
            children.get(parent)?.push(child);
        }
    }
    const roots = ids.filter((id) => !parentMap.get(id));
    const root = roots[0] ?? ids[0] ?? "";

    const order: string[] = [];
    const ordered = new Set<string>();
    const visit = (id: string): void => {
        if (ordered.has(id)) {
            return;
        }
        ordered.add(id);
        order.push(id);
        for (const child of children.get(id) ?? []) {
            visit(child);
        }
    };
    if (root !== "") {
        visit(root);
    }
    for (const id of ids) {
        if (!order.includes(id)) {
            visit(id);
        }
    }
    const postorder = [...order].reverse();

    const message = new Map<string, Pair>();
    const format = (pair: Pair): string => `[${pair[0].toFixed(3)}, ${pair[1].toFixed(3)}]`;

    let step = 0;
    const emit = (
        states: Record<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => {
                const id = node.id.replace("node-", "");
                const pair = message.get(id);
                return {
                    ...node,
                    label: pair ? `${id}:${format(pair)}` : id,
                    state: states[id] ?? "idle",
                };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    if (ids.length === 0) {
        yield emit({}, "Empty tree - the likelihood of no observations is 1.", 0, {
            likelihood: 1,
        });
        return;
    }

    yield emit(
        {},
        `Root the tree at ${root} and visit nodes in postorder ${postorder.join(", ")}.`,
        0,
        {
            transition: p,
            prior,
        },
    );

    const leafStates: Record<string, EntityState> = {};
    for (const id of ids) {
        if ((children.get(id) ?? []).length === 0) {
            const observed = observations[id];
            message.set(id, observed === 0 ? [1, 0] : observed === 1 ? [0, 1] : [1, 1]);
            leafStates[id] = "visited";
        }
    }
    yield emit(
        leafStates,
        `Leaf messages are indicators of the observed states: ${Object.entries(observations)
            .map(([id, value]) => `${id}=${value}`)
            .join(", ")}.`,
        1,
        {
            observations,
        },
    );

    for (const id of postorder) {
        const kids = children.get(id) ?? [];
        if (kids.length === 0) {
            continue;
        }
        const next: Pair = [0, 0];
        for (let state = 0; state < 2; state += 1) {
            const stateStates: Record<string, EntityState> = {};
            for (const nodeId of ids) {
                stateStates[nodeId] =
                    nodeId === id ? "active" : message.has(nodeId) ? "visited" : "idle";
            }
            yield emit(
                stateStates,
                `At ${id}, suppose its state is ${state}; combine the child messages.`,
                2,
                {
                    node: id,
                    state,
                },
            );
            let product = 1;
            for (const child of kids) {
                const childMessage = message.get(child) ?? [1, 1];
                const through =
                    (state === 0 ? 1 - p : p) * childMessage[0] +
                    (state === 1 ? 1 - p : p) * childMessage[1];
                product *= through;
                const childStates: Record<string, EntityState> = {};
                for (const nodeId of ids) {
                    childStates[nodeId] =
                        nodeId === id
                            ? "active"
                            : nodeId === child
                              ? "comparing"
                              : message.has(nodeId)
                                ? "visited"
                                : "idle";
                }
                yield emit(
                    childStates,
                    `Child ${child} contributes ${format(childMessage)} through the transition, giving ${through.toFixed(3)}.`,
                    3,
                    {
                        node: id,
                        state,
                        child,
                        contribution: through,
                    },
                );
            }
            next[state] = product;
            const productStates: Record<string, EntityState> = {};
            for (const nodeId of ids) {
                productStates[nodeId] =
                    nodeId === id ? "active" : message.has(nodeId) ? "visited" : "idle";
            }
            yield emit(
                productStates,
                `Multiply the child contributions: message ${id}[${state}] = ${product.toFixed(3)}.`,
                4,
                {
                    node: id,
                    state,
                    value: product,
                },
            );
        }
        message.set(id, next);
    }

    const rootMessage = message.get(root) ?? [1, 1];
    const likelihood = prior[0] * rootMessage[0] + prior[1] * rootMessage[1];
    yield emit(
        {},
        `Average the root message ${format(rootMessage)} over the prior ${format(prior)}.`,
        5,
        {
            rootMessage,
            prior,
        },
    );

    const finalStates: Record<string, EntityState> = {};
    for (const id of ids) {
        finalStates[id] = "sorted";
    }
    yield emit(
        finalStates,
        `Total likelihood of the observed leaves is ${likelihood.toPrecision(10)}.`,
        6,
        {
            likelihood,
        },
    );
}

const module: AlgorithmModule = {
    id: "felsenstein-pruning",
    name: "Felsenstein Pruning",
    category: "tree",
    complexity: { time: "O(n * k^2)", space: "O(n * k)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C" },
        ids: ["A", "B", "C", "D", "E", "F"],
        observations: { D: 0, E: 1, F: 1 },
        transition: 0.1,
        prior: [0.5, 0.5],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and order nodes postorder",
        "set every leaf message to one for its observed state",
        "for an internal node, consider each possible state",
        "   combine each child message through the transition matrix",
        "   multiply the child contributions together",
        "average the root message over the prior",
        "return the total likelihood of the observed leaves",
    ],
    education: {
        intuition:
            "Felsenstein's pruning is belief propagation on a tree. Each node summarizes the evidence below it with one number per possible state. A leaf's summary is simply which state was observed, and an internal node pushes each child's summary through the probability of changing state on that edge, then multiplies the independent child contributions. Averaging the root summary over the prior yields the likelihood of all observations.",
        invariants: [
            "message[v][s] is the probability of the observed leaves below v given state s at v.",
            "Every message entry is between 0 and 1.",
            "Child subtrees contribute independently once the parent state is fixed.",
        ],
        correctness:
            "By the law of total probability, the probability of the leaves below an internal node given its state is the sum over each child's state of the transition probability times the child's conditional probability, multiplied across independent children. Leaves reduce to indicator vectors. Applying this recurrence in postorder computes every conditional probability exactly, and the final prior-weighted sum is the marginal likelihood of the observations.",
        complexityRationale:
            "Each edge is processed once for each pair of parent and child states, so with k states the work is O(n * k^2). Each node stores one message of k numbers, giving O(n * k) space.",
        uses: [
            "Maximum-likelihood phylogenetics and ancestral state inference",
            "Exact inference in hidden Markov models on tree-shaped graphs",
            "Evidence propagation in tree-structured Bayesian networks",
        ],
        references: [
            "Felsenstein, Evolutionary Trees from DNA Sequences: A Maximum Likelihood Approach, Journal of Molecular Evolution, 1981",
            "Rabiner, A Tutorial on Hidden Markov Models, Proceedings of the IEEE, 1989",
        ],
        workedExample:
            "For a cherry with leaves observed 0 and 1 under transition probability 0.1, the parent message for state 0 is (0.9)(0.1) = 0.09 and for state 1 is (0.1)(0.9) = 0.09. With a uniform prior the cherry alone has likelihood 0.09, showing how conflicting observations lower the evidence.",
    },
};

export default module;
