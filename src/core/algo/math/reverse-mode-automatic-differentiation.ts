/**
 * reverse-mode-automatic-differentiation.ts – Reverse-Mode Automatic Differentiation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reverse-mode automatic differentiation evaluates an expression once in the
 * forward direction, recording every intermediate value, and then walks the
 * recorded graph backward to obtain the derivative of the output with respect
 * to every input. Each node stores an adjoint: the derivative of the output
 * with respect to that node's value. The backward pass multiplies each
 * adjoint by the local derivative of the operation and accumulates the result
 * into the node's inputs. This is the algorithm behind backpropagation, and it
 * computes a full gradient for roughly the cost of two forward evaluations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) – one pass over the graph in each direction
 *   Space: O(V + E) – values and adjoints for every node and edge
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each operation is a node; edges point from an input to its consumer.
 *   - The node being evaluated is YELLOW (comparing).
 *   - The node receiving accumulated adjoints is PINK (highlight).
 *   - Finished nodes are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The forward pass and the backward pass each visit every edge once.
 *   - Leaves end with the exact gradient, not a finite-difference estimate.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type OpKind = "leaf" | "mul" | "sin" | "add";

interface TapeNode {
    id: number;
    op: OpKind;
    label: string;
    inputs: number[];
    value: number;
    adjoint: number;
}

interface Task {
    x?: number;
    y?: number;
}

const SPEC: Array<{ op: OpKind; label: string; inputs: number[] }> = [
    { op: "leaf", label: "x", inputs: [] },
    { op: "leaf", label: "y", inputs: [] },
    { op: "mul", label: "x*y", inputs: [0, 1] },
    { op: "sin", label: "sin(x)", inputs: [0] },
    { op: "add", label: "x*y+sin(x)", inputs: [2, 3] },
];

const POSITIONS: Array<[number, number]> = [
    [60, 70],
    [60, 210],
    [230, 70],
    [230, 210],
    [400, 140],
];

function fmt(value: number): string {
    if (Number.isInteger(value)) return String(value);
    return value.toFixed(4);
}

function evaluate(node: TapeNode, nodes: TapeNode[]): number {
    if (node.op === "leaf") return node.value;
    if (node.op === "mul") return nodes[node.inputs[0] as number]!.value * nodes[node.inputs[1] as number]!.value;
    if (node.op === "sin") return Math.sin(nodes[node.inputs[0] as number]!.value);
    return nodes[node.inputs[0] as number]!.value + nodes[node.inputs[1] as number]!.value;
}

function localDerivative(node: TapeNode, input: number, nodes: TapeNode[]): number {
    if (node.op === "mul") {
        const other = node.inputs[0] === input ? node.inputs[1] : node.inputs[0];
        return nodes[other as number]!.value;
    }
    if (node.op === "sin") return Math.cos(nodes[input]!.value);
    return 1;
}

function nodeEntity(node: TapeNode, state: EntityState): VisualEntity {
    const [x, y] = POSITIONS[node.id] ?? [0, 0];
    return {
        id: `node-${node.id}`,
        type: "node" as const,
        label: `${node.label}=${fmt(node.value)}`,
        value: node.value,
        state,
        x,
        y,
        width: 60,
        height: 60,
        metadata: { index: node.id, adjoint: node.adjoint },
    };
}

function makeFrame(
    step: number,
    nodes: TapeNode[],
    description: string,
    codeLineNumber: number,
    nodeStates: Map<number, EntityState>,
    activeEdges: Set<string>,
    phase: string,
    extra: Record<string, number | string | boolean | number[]> = {},
): VisualFrame {
    const entities: VisualEntity[] = nodes.map((node) => nodeEntity(node, nodeStates.get(node.id) ?? "idle"));
    const edges: VisualEdge[] = [];
    for (const node of nodes) {
        for (const input of node.inputs) {
            const id = `edge-${input}-${node.id}`;
            edges.push({
                id,
                sourceId: `node-${input}`,
                targetId: `node-${node.id}`,
                label: node.op === "sin" ? "sin" : node.op === "mul" ? "×" : "+",
                state: activeEdges.has(id) ? "active" : "idle",
                directed: true,
            });
        }
    }
    return {
        stepNumber: step,
        entities,
        edges,
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            phase,
            values: nodes.map((node) => node.value),
            adjoints: nodes.map((node) => node.adjoint),
            ...extra,
        },
    };
}

/**
 * The reverse-mode automatic differentiation generator.
 *
 * @param input `{ x, y }` – the two leaf values.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const x = typeof task.x === "number" ? task.x : 2;
    const y = typeof task.y === "number" ? task.y : 3;

    const nodes: TapeNode[] = SPEC.map((spec, id) => ({
        id,
        op: spec.op,
        label: spec.label,
        inputs: spec.inputs,
        value: id === 0 ? x : id === 1 ? y : 0,
        adjoint: 0,
    }));

    let step = 0;
    const states = new Map<number, EntityState>();
    const noEdges = new Set<string>();

    yield makeFrame(
        step,
        nodes,
        `Graph for f(x, y) = x*y + sin(x) with x = ${x} and y = ${y}.`,
        0,
        states,
        noEdges,
        "build",
    );
    step += 1;

    // Forward pass: evaluate every operation in topological order.
    for (const node of nodes) {
        if (node.op === "leaf") continue;
        node.value = evaluate(node, nodes);
        states.set(node.id, "comparing");
        yield makeFrame(
            step,
            nodes,
            `Forward: ${node.label} = ${fmt(node.value)}.`,
            1,
            states,
            noEdges,
            "forward",
        );
        step += 1;
        states.set(node.id, "visited");
    }

    yield makeFrame(
        step,
        nodes,
        `Forward values recorded: ${nodes.map((node) => `${node.label}=${fmt(node.value)}`).join(", ")}.`,
        2,
        states,
        noEdges,
        "forward-done",
    );
    step += 1;

    // Seed the output adjoint.
    const output = nodes[nodes.length - 1] as TapeNode;
    output.adjoint = 1;
    states.set(output.id, "highlight");
    yield makeFrame(
        step,
        nodes,
        `Seed the output adjoint: df/d${output.label} = 1.`,
        3,
        states,
        noEdges,
        "seed",
    );
    step += 1;

    // Backward pass: accumulate adjoints into the inputs.
    for (let i = nodes.length - 1; i >= 0; i -= 1) {
        const node = nodes[i] as TapeNode;
        states.set(node.id, "highlight");
        yield makeFrame(
            step,
            nodes,
            `Backward: visiting ${node.label} with adjoint ${fmt(node.adjoint)}.`,
            4,
            states,
            noEdges,
            "backward",
        );
        step += 1;

        for (const input of node.inputs) {
            const derivative = localDerivative(node, input, nodes);
            const edgeId = `edge-${input}-${node.id}`;
            const active = new Set<string>([edgeId]);
            yield makeFrame(
                step,
                nodes,
                `Local derivative of ${node.label} with respect to ${nodes[input]!.label} is ${fmt(derivative)}.`,
                5,
                states,
                active,
                "local-derivative",
            );
            step += 1;

            const contribution = derivative * node.adjoint;
            nodes[input]!.adjoint += contribution;
            states.set(input, "active");
            yield makeFrame(
                step,
                nodes,
                `Accumulate ${fmt(contribution)} into ${nodes[input]!.label}: adjoint = ${fmt(nodes[input]!.adjoint)}.`,
                6,
                states,
                active,
                "accumulate",
            );
            step += 1;
        }

        states.set(node.id, "sorted");
    }

    const gradient = [nodes[0]!.adjoint, nodes[1]!.adjoint];
    yield makeFrame(
        step,
        nodes,
        `Gradient at the leaves: (${fmt(gradient[0] as number)}, ${fmt(gradient[1] as number)}).`,
        7,
        new Map(nodes.map((node) => [node.id, "sorted" as EntityState])),
        noEdges,
        "done",
        { gradient },
    );
}

/** The Reverse-Mode Automatic Differentiation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "reverse-mode-automatic-differentiation",
    name: "Reverse-Mode Automatic Differentiation",
    category: "math",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { x: 2, y: 3 },
    visualType: "graph",
    run,
    pseudocode: [
        "build the graph of leaves and operations",
        "forward pass: evaluate each node in topological order",
        "store every node value and its input edges",
        "seed the output adjoint with 1",
        "backward pass: visit nodes in reverse topological order",
        "for each input edge, multiply the adjoint by the local derivative",
        "accumulate the product into the input node's adjoint",
        "return the adjoints of the leaves as the gradient",
    ],
    education: {
        intuition:
            "A program is a chain of simple operations. If the chain is recorded as a graph, the derivative of the final answer with respect to any intermediate value can be pushed backward one operation at a time. Each operation only needs its own local derivative, so the chain rule does the rest.",
        invariants: [
            "After the forward pass, every node holds the value its expression evaluates to.",
            "During the backward pass, a node's adjoint equals the derivative of the output with respect to that node.",
            "An edge is processed exactly once, when its target node is visited in reverse order.",
        ],
        correctness:
            "By the chain rule, the derivative of the output with respect to an input is the sum over all paths from the input to the output of the product of local derivatives along the path. Reverse accumulation visits each node after all of its consumers, so when its adjoint is complete it distributes that adjoint weighted by each local derivative to its inputs. Summing these contributions therefore computes exactly the path sum.",
        complexityRationale:
            "The forward pass touches each node and edge once, and the backward pass does the same, so time is O(V + E). Values, adjoints, and edges are stored for every node, giving O(V + E) space.",
        uses: [
            "Training neural networks with backpropagation",
            "Gradient-based optimization of differentiable programs",
            "Sensitivity analysis in scientific computing",
        ],
        references: [
            "Baydin, Pearlmutter, Radul, and Siskind, Automatic Differentiation in Machine Learning: a Survey, 2018",
            "Griewank and Walther, Evaluating Derivatives: Principles and Techniques of Algorithmic Differentiation, 2008",
        ],
        workedExample:
            "For f(x, y) = x*y + sin(x) at x = 2, y = 3: the forward values are x*y = 6, sin(2) ≈ 0.9093, and f ≈ 6.9093. Seeding df/df = 1 and walking back gives df/d(x*y) = 1 and df/d sin(x) = 1. The multiplication contributes y = 3 to x and x = 2 to y, while the sine contributes cos(2) ≈ -0.4161 to x. The final gradient is (3 - 0.4161, 2) = (2.5839, 2).",
    },
};

export default module;
