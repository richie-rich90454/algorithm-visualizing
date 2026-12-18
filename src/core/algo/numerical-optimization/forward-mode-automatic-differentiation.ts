/**
 * forward-mode-automatic-differentiation.ts - Forward-Mode Automatic Differentiation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Forward-mode AD evaluates an expression once while carrying a value and a
 * derivative together, a pair called a dual number. Leaves start with the
 * known value of x and derivative one, or a constant and derivative zero.
 * Each operation combines the dual numbers of its children by the sum,
 * product, or chain rule. When the root is reached its pair holds both the
 * function value and the exact derivative, with no symbolic expansion and no
 * finite-difference error.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(nodes) arithmetic operations
 *   Space: O(nodes) for the value and derivative of every node
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Every operation is a tree node with an edge to its parent.
 *   - The node being evaluated is highlighted in post-order.
 *   - Evaluated nodes keep their value and derivative in the label.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Expr =
    | { op: "var" }
    | { op: "const"; value: number }
    | { op: "add" | "sub" | "mul"; left: Expr; right: Expr }
    | { op: "sin" | "cos" | "exp"; arg: Expr };

interface Node {
    id: number;
    op: string;
    left: number;
    right: number;
    parent: number;
    depth: number;
    label: string;
}

const DEFAULT_EXPR: Expr = {
    op: "mul",
    left: {
        op: "add",
        left: { op: "mul", left: { op: "var" }, right: { op: "var" } },
        right: { op: "mul", left: { op: "const", value: 3 }, right: { op: "var" } },
    },
    right: { op: "sin", arg: { op: "var" } },
};

/** Validate and copy an expression, or return null when it is malformed. */
function normalize(value: unknown, depth: number): Expr | null {
    if (depth > 5 || value === null || typeof value !== "object") return null;
    const expr = value as Record<string, unknown>;
    switch (expr["op"]) {
        case "var":
            return { op: "var" };
        case "const": {
            const constant = expr["value"];
            if (typeof constant !== "number" || !Number.isFinite(constant)) return null;
            return { op: "const", value: constant };
        }
        case "add":
        case "sub":
        case "mul": {
            const left = normalize(expr["left"], depth + 1);
            const right = normalize(expr["right"], depth + 1);
            if (left === null || right === null) return null;
            return { op: expr["op"], left, right };
        }
        case "sin":
        case "cos":
        case "exp": {
            const arg = normalize(expr["arg"], depth + 1);
            if (arg === null) return null;
            return { op: expr["op"], arg };
        }
        default:
            return null;
    }
}

/** Forward-mode differentiation over a fixed expression tree. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { expr?: unknown; x?: number } | null) ?? {};
    const expr = normalize(task.expr, 0) ?? DEFAULT_EXPR;
    const x = typeof task.x === "number" && Number.isFinite(task.x) ? task.x : 1;

    const nodes: Node[] = [];
    const build = (current: Expr, depth: number): number => {
        if (current.op === "var") {
            const id = nodes.length;
            nodes.push({ id, op: "var", left: -1, right: -1, parent: -1, depth, label: "x" });
            return id;
        }
        if (current.op === "const") {
            const id = nodes.length;
            nodes.push({
                id,
                op: "const",
                left: -1,
                right: -1,
                parent: -1,
                depth,
                label: `${current.value}`,
            });
            return id;
        }
        if (current.op === "add" || current.op === "sub" || current.op === "mul") {
            const left = build(current.left, depth + 1);
            const right = build(current.right, depth + 1);
            const id = nodes.length;
            nodes.push({ id, op: current.op, left, right, parent: -1, depth, label: current.op });
            nodes[left]!.parent = id;
            nodes[right]!.parent = id;
            return id;
        }
        const child = build("arg" in current ? current.arg : current.left, depth + 1);
        const id = nodes.length;
        nodes.push({
            id,
            op: current.op,
            left: child,
            right: -1,
            parent: -1,
            depth,
            label: current.op,
        });
        nodes[child]!.parent = id;
        return id;
    };
    const root = build(expr, 0);

    const values: number[] = Array.from({ length: nodes.length }, () => 0);
    const derivs: number[] = Array.from({ length: nodes.length }, () => 0);

    const drawing = (current: number): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const entities: VisualEntity[] = nodes.map((node) => {
            const evaluated = node.id < current;
            const state: EntityState =
                node.id === current ? "active" : evaluated ? "path" : "unvisited";
            return {
                id: `node-${node.id}`,
                type: "node",
                label:
                    evaluated || node.id === current
                        ? `${node.label} ${values[node.id]?.toFixed(3)} / ${derivs[node.id]?.toFixed(3)}`
                        : node.label,
                value: node.id,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: node.parent >= 0 ? `node-${node.parent}` : "",
                    depth: node.depth,
                    op: node.op,
                },
            };
        });
        const edges: VisualEdge[] = nodes
            .filter((node) => node.parent >= 0)
            .map((node) => ({
                id: `edge-${node.id}-${node.parent}`,
                sourceId: `node-${node.id}`,
                targetId: `node-${node.parent}`,
                label: "",
                state: "idle",
                directed: true,
            }));
        return { entities, edges };
    };

    let step = 0;
    const frame = (line: number, description: string, current: number): VisualFrame => {
        const picture = drawing(current);
        return {
            stepNumber: step,
            entities: picture.entities,
            edges: picture.edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                x,
                nodes: nodes.length,
                nodeId: current,
                op: current >= 0 ? (nodes[current]?.op ?? "") : "",
                value: current >= 0 ? (values[current] ?? 0) : 0,
                derivative: current >= 0 ? (derivs[current] ?? 0) : 0,
                values: [...values],
                derivs: [...derivs],
            },
        };
    };

    yield frame(
        0,
        `Expression with ${nodes.length} nodes: evaluate it at x = ${x} while carrying derivatives.`,
        -1,
    );
    step += 1;
    yield frame(
        3,
        "Children come before parents in post-order, so each node's inputs are ready when it is visited.",
        -1,
    );
    step += 1;

    for (const node of nodes) {
        let line = 3;
        if (node.op === "var") {
            values[node.id] = x;
            derivs[node.id] = 1;
            line = 1;
        } else if (node.op === "const") {
            values[node.id] = Number(node.label);
            derivs[node.id] = 0;
            line = 2;
        } else if (node.op === "add" || node.op === "sub") {
            const sign = node.op === "add" ? 1 : -1;
            values[node.id] = (values[node.left] ?? 0) + sign * (values[node.right] ?? 0);
            derivs[node.id] = (derivs[node.left] ?? 0) + sign * (derivs[node.right] ?? 0);
            line = 4;
        } else if (node.op === "mul") {
            values[node.id] = (values[node.left] ?? 0) * (values[node.right] ?? 0);
            derivs[node.id] =
                (derivs[node.left] ?? 0) * (values[node.right] ?? 0) +
                (values[node.left] ?? 0) * (derivs[node.right] ?? 0);
            line = 5;
        } else {
            const inner = values[node.left] ?? 0;
            const innerDeriv = derivs[node.left] ?? 0;
            if (node.op === "sin") {
                values[node.id] = Math.sin(inner);
                derivs[node.id] = Math.cos(inner) * innerDeriv;
            } else if (node.op === "cos") {
                values[node.id] = Math.cos(inner);
                derivs[node.id] = -Math.sin(inner) * innerDeriv;
            } else {
                values[node.id] = Math.exp(inner);
                derivs[node.id] = Math.exp(inner) * innerDeriv;
            }
            line = 6;
        }
        yield frame(
            line,
            `Node ${node.id} (${node.op}) evaluates to ${values[node.id]?.toFixed(4)} with derivative ${derivs[node.id]?.toFixed(4)}.`,
            node.id,
        );
        step += 1;
    }

    yield frame(
        7,
        `Done: the root gives value ${values[root]?.toFixed(4)} and derivative ${derivs[root]?.toFixed(4)}.`,
        root,
    );
}

/** The forward-mode AD module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Symbolic differentiation produces a huge expression, and finite differences lose precision. Forward-mode AD takes the middle road: walk the expression once and carry a value together with its derivative. The chain rule is applied locally at each node, so the result is exact to floating point and costs the same as evaluating the function.",
        invariants: [
            "Each node's pair equals the value and derivative of the subexpression it roots.",
            "A variable leaf has derivative one and a constant leaf has derivative zero.",
            "The root's derivative is the derivative of the whole expression with respect to x.",
        ],
        correctness:
            "By induction over the post-order: leaves are correct by definition. For an addition the derivative of a sum is the sum of derivatives, for a product the product rule gives a' b + a b', and for a composition the chain rule gives g'(a) a'. Each rule uses only the already correct pairs of the children, so the pair at every node, and in particular at the root, is exactly the value and derivative of its subexpression.",
        complexityRationale:
            "Every node is visited once and each visit performs a constant number of arithmetic operations, so time is linear in the number of nodes. Storing a value and a derivative per node takes linear space.",
        uses: [
            "Gradient computation in machine learning frameworks",
            "Sensitivity analysis in engineering models",
            "Derivative-based optimization and root finding",
        ],
        references: [
            "Griewank and Walther, Evaluating Derivatives: Principles and Techniques of Algorithmic Differentiation, 2008",
            "Baydin et al., Automatic Differentiation in Machine Learning: a Survey, JMLR 2018",
        ],
        workedExample:
            "For f(x) = (x^2 + 3x) sin x at x = 1, the leaves give x as (1, 1) and 3 as (3, 0). The product x*x is (1, 2), 3*x is (3, 3), and their sum is (4, 5). The sine is (0.8415, 0.5403). Multiplying the two pairs gives value 3.3659 and derivative 5*0.8415 + 4*0.5403 = 6.3686.",
    },
    id: "forward-mode-automatic-differentiation",
    name: "Forward-Mode Automatic Differentiation",
    category: "numerical-optimization",
    complexity: { time: "O(nodes)", space: "O(nodes)" },
    defaultInput: { expr: DEFAULT_EXPR, x: 1 },
    visualType: "tree",
    run,
    pseudocode: [
        "parse the expression into a tree of operations and leaves",
        "seed the variable leaf with value x and derivative one",
        "give each constant leaf derivative zero",
        "evaluate the children of a node before the node",
        "for addition and subtraction, combine values and derivatives directly",
        "for multiplication, value is a times b and derivative is a' b + a b'",
        "for a function g, value is g(a) and derivative is g'(a) times a'",
        "done: the root holds both the function value and its derivative",
    ],
};

export default module;
