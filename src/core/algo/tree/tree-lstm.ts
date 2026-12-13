/**
 * tree-lstm.ts – Child-sum Tree-LSTM forward pass.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Tree-LSTM generalizes a recurrent network from sequences to trees. Each
 * node keeps a hidden state and a memory cell like an LSTM, but the input from
 * below is the sum of every child's hidden state, and each child gets its own
 * forget gate. Information therefore flows upward along the tree and the root
 * hidden state summarizes the whole structure.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n nodes
 *   Space: O(n) for the hidden states and cells
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being evaluated is YELLOW (comparing).
 *   - Children already evaluated are BLUE (visited).
 *   - Finished nodes are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A leaf has an empty child sum, so its cell is input times candidate.
 *   - The hidden state always lies in (-1, 1) because of the output squashing.
 *   - The order of children does not change the child sum.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface GateWeights {
    w: number;
    u: number;
    b: number;
}

interface Weights {
    input: GateWeights;
    forget: GateWeights;
    output: GateWeights;
    update: GateWeights;
}

interface Task {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    words?: Record<string, number>;
    weights?: Weights;
}

const DEFAULT_PARENT: Record<string, string | null> = { N1: "S", N2: "N1", V: "S" };
const DEFAULT_IDS = ["S", "N1", "N2", "V"];
const DEFAULT_WORDS: Record<string, number> = { S: 0.1, N1: 0.2, N2: 0.5, V: -0.3 };
const DEFAULT_WEIGHTS: Weights = {
    input: { w: 0.6, u: 0.4, b: 0.1 },
    forget: { w: 0.5, u: 0.3, b: 0.2 },
    output: { w: 0.7, u: 0.5, b: -0.1 },
    update: { w: 0.8, u: 0.6, b: 0.05 },
};

/**
 * The Tree-LSTM generator.
 *
 * @param input `{ parentMap, ids, words, weights }` – tree shape, leaf inputs,
 *        and the shared gate parameters.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT),
    );
    const ids = task.ids ?? DEFAULT_IDS;
    const words = task.words ?? DEFAULT_WORDS;
    const weights = task.weights ?? DEFAULT_WEIGHTS;

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent) {
            children.get(parent)?.push(id);
        }
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((node) => [node.id.slice("node-".length), node]));

    const sigmoid = (value: number): number => 1 / (1 + Math.exp(-value));
    const round = (value: number): number => Math.round(value * 1e6) / 1e6;
    const hidden = new Map<string, number>();
    const cell = new Map<string, number>();

    let step = 0;
    const frame = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return result;
    };

    yield frame(`Read the tree, ${ids.length} node inputs, and the shared gate weights.`, 0, {
        nodes: ids.length,
    });

    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (node: string): void => {
        if (seen.has(node)) {
            return;
        }
        seen.add(node);
        for (const child of children.get(node) ?? []) {
            visit(child);
        }
        order.push(node);
    };
    for (const id of ids) {
        if (!parentMap.get(id)) {
            visit(id);
        }
    }
    for (const id of ids) {
        visit(id);
    }
    yield frame(`Bottom-up order: ${order.join(", ")}.`, 1, { order });
    for (const id of order) {
        const entity = byId.get(id);
        if (entity) {
            entity.state = "comparing";
        }
        const x = words[id] ?? 0;
        const kids = children.get(id) ?? [];
        const hSum = kids.reduce((sum, child) => sum + (hidden.get(child) ?? 0), 0);
        yield frame(`Node ${id}: child hidden sum is ${round(hSum)}.`, 2, { node: id, hSum: round(hSum) });

        const gateIn = sigmoid(weights.input.w * x + weights.input.u * hSum + weights.input.b);
        const gateOut = sigmoid(weights.output.w * x + weights.output.u * hSum + weights.output.b);
        yield frame(
            `Node ${id}: input gate ${round(gateIn)}, output gate ${round(gateOut)}.`,
            3,
            { node: id, inputGate: round(gateIn), outputGate: round(gateOut) },
        );

        let cellSum = 0;
        for (const child of kids) {
            const gateForget = sigmoid(
                weights.forget.w * x + weights.forget.u * (hidden.get(child) ?? 0) + weights.forget.b,
            );
            const contribution = gateForget * (cell.get(child) ?? 0);
            cellSum += contribution;
            yield frame(
                `Node ${id}: forget gate for ${child} is ${round(gateForget)}, keeping ${round(contribution)}.`,
                4,
                { node: id, child, forgetGate: round(gateForget) },
            );
        }

        const candidate = Math.tanh(weights.update.w * x + weights.update.u * hSum + weights.update.b);
        const newCell = gateIn * candidate + cellSum;
        cell.set(id, newCell);
        yield frame(`Node ${id}: cell state is ${round(newCell)}.`, 5, { node: id, cell: round(newCell) });

        const newHidden = gateOut * Math.tanh(newCell);
        hidden.set(id, newHidden);
        if (entity) {
            entity.state = "sorted";
        }
        yield frame(`Node ${id}: hidden state is ${round(newHidden)}.`, 6, {
            node: id,
            h: round(newHidden),
            c: round(newCell),
        });
    }

    const root = ids.find((id) => !parentMap.get(id)) ?? ids[0] ?? "S";
    yield frame(`Root ${root} hidden state ${round(hidden.get(root) ?? 0)} summarizes the tree.`, 7, {
        root,
        h: round(hidden.get(root) ?? 0),
        c: round(cell.get(root) ?? 0),
    });
}

/** The Tree-LSTM module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Text has tree structure: a phrase is built from subphrases, not just from the previous word. A Tree-LSTM processes children first and then combines them at the parent. The parent sums child hidden states, lets each child decay through its own forget gate, and writes a new memory cell, so the root ends up encoding the whole subtree.",
        invariants: [
            "Every child is evaluated before its parent.",
            "The child sum is invariant to the order of children.",
            "Each forget gate sees exactly one child hidden state.",
            "The hidden state is bounded in (-1, 1).",
        ],
        correctness:
            "The recurrence mirrors the LSTM equations with the sequence input replaced by the child sum. Because the processing order is a reverse topological order, all child hidden states and cells are available when a parent is evaluated. The gates are squashed affine functions of the node input and the child sum, the cell accumulates the gated candidate plus each forgotten child cell, and the hidden state applies the output gate to the squashed cell. Induction over the tree shows each stored hidden state equals the value defined by the equations for its subtree.",
        complexityRationale:
            "Each node performs a constant amount of arithmetic per child plus a constant amount for its own gates, so the total work is proportional to the number of nodes and child edges, which is O(n) for a tree. Storing one hidden state and one cell per node uses O(n) space.",
        uses: [
            "Sentence representation for sentiment analysis",
            "Program and abstract syntax tree embeddings",
            "Molecular property prediction from parsed structures",
        ],
        references: [
            "Tai, Socher, Manning, Improved Semantic Representations From Tree-Structured Long Short-Term Memory Networks, ACL 2015",
            "Hochreiter and Schmidhuber, Long Short-Term Memory, Neural Computation 9 (1997)",
        ],
        workedExample:
            "For a leaf with input 0.5 the child sum is zero, so the input and output gates depend only on the input, the candidate is tanh of a similar affine value, and the cell is just input gate times candidate. Its parent then adds this child's hidden state into its own child sum and forgets the child cell through a gate before computing its own cell.",
    },
    id: "tree-lstm",
    name: "Tree-LSTM",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: DEFAULT_PARENT,
        ids: DEFAULT_IDS,
        words: DEFAULT_WORDS,
        weights: DEFAULT_WEIGHTS,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree, word inputs, and shared weights",
        "process nodes bottom-up from the leaves",
        "sum the hidden states of all children",
        "input and output gates read the input and child sum",
        "each forget gate reads one child's hidden state",
        "cell state is input times candidate plus forgotten child cells",
        "hidden state is output gate times tanh of the cell",
        "return the hidden state at the root",
    ],
};

export default module;
