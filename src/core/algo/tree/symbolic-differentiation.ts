/**
 * symbolic-differentiation.ts – Differentiate an expression tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An arithmetic expression is a tree: leaves are constants and variables,
 * internal nodes are operators. The derivative is computed recursively by the
 * textbook rules, producing a new tree for every subtree. Constant folding and
 * algebraic identities then shrink the result. The final expression is also
 * evaluated numerically at a chosen point so it can be checked against a
 * difference quotient.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to differentiate, O(n^2) worst case for naive simplification
 *   Space: O(n) for the expression and derivative trees
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being differentiated is YELLOW (comparing).
 *   - Finished nodes are GREEN (sorted).
 *   - Leaves already handled are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The derivative of a sum is the sum of the derivatives.
 *   - The product rule introduces two copies of the original subtrees.
 *   - Simplification preserves the mathematical value of the expression.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type BinOp = "add" | "sub" | "mul" | "div" | "pow";
type UnOp = "sin" | "cos" | "ln" | "exp";

type Expr =
    | { op: "const"; value: number }
    | { op: "var"; name: string }
    | { op: BinOp; a: Expr; b: Expr }
    | { op: UnOp; a: Expr };

interface Task {
    expr?: Expr;
    x?: number;
}

const ZERO: Expr = { op: "const", value: 0 };
const ONE: Expr = { op: "const", value: 1 };

const DEFAULT_EXPR: Expr = {
    op: "add",
    a: { op: "sin", a: { op: "pow", a: { op: "var", name: "x" }, b: { op: "const", value: 2 } } },
    b: { op: "mul", a: { op: "const", value: 3 }, b: { op: "var", name: "x" } },
};

const format = (e: Expr): string => {
    switch (e.op) {
        case "const":
            return String(e.value);
        case "var":
            return e.name;
        case "add":
            return `(${format(e.a)} + ${format(e.b)})`;
        case "sub":
            return `(${format(e.a)} - ${format(e.b)})`;
        case "mul":
            return `(${format(e.a)} * ${format(e.b)})`;
        case "div":
            return `(${format(e.a)} / ${format(e.b)})`;
        case "pow":
            return `(${format(e.a)} ^ ${format(e.b)})`;
        default:
            return `${e.op}(${format(e.a)})`;
    }
};

const evaluate = (e: Expr, x: number): number => {
    switch (e.op) {
        case "const":
            return e.value;
        case "var":
            return x;
        case "add":
            return evaluate(e.a, x) + evaluate(e.b, x);
        case "sub":
            return evaluate(e.a, x) - evaluate(e.b, x);
        case "mul":
            return evaluate(e.a, x) * evaluate(e.b, x);
        case "div":
            return evaluate(e.a, x) / evaluate(e.b, x);
        case "pow":
            return Math.pow(evaluate(e.a, x), evaluate(e.b, x));
        case "sin":
            return Math.sin(evaluate(e.a, x));
        case "cos":
            return Math.cos(evaluate(e.a, x));
        case "ln":
            return Math.log(evaluate(e.a, x));
        default:
            return Math.exp(evaluate(e.a, x));
    }
};

const simplify = (e: Expr): Expr => {
    if (e.op === "const" || e.op === "var") {
        return e;
    }
    if (!("b" in e)) {
        return { op: e.op, a: simplify(e.a) };
    }
    const a = simplify(e.a);
    const b = simplify(e.b);
    const isConst = (value: Expr, n: number): boolean => value.op === "const" && value.value === n;

    if (e.op === "add") {
        if (isConst(a, 0)) {
            return b;
        }
        if (isConst(b, 0)) {
            return a;
        }
        if (a.op === "const" && b.op === "const") {
            return { op: "const", value: a.value + b.value };
        }
    } else if (e.op === "sub") {
        if (isConst(b, 0)) {
            return a;
        }
        if (a.op === "const" && b.op === "const") {
            return { op: "const", value: a.value - b.value };
        }
    } else if (e.op === "mul") {
        if (isConst(a, 0) || isConst(b, 0)) {
            return ZERO;
        }
        if (isConst(a, 1)) {
            return b;
        }
        if (isConst(b, 1)) {
            return a;
        }
        if (a.op === "const" && b.op === "const") {
            return { op: "const", value: a.value * b.value };
        }
    } else if (e.op === "div") {
        if (isConst(a, 0)) {
            return ZERO;
        }
        if (isConst(b, 1)) {
            return a;
        }
        if (a.op === "const" && b.op === "const" && b.value !== 0) {
            return { op: "const", value: a.value / b.value };
        }
    } else if (e.op === "pow") {
        if (isConst(b, 1)) {
            return a;
        }
        if (isConst(b, 0)) {
            return ONE;
        }
        if (a.op === "const" && b.op === "const") {
            return { op: "const", value: Math.pow(a.value, b.value) };
        }
    }
    return { op: e.op, a, b };
};

const differentiate = (e: Expr): Expr => {
    switch (e.op) {
        case "const":
            return ZERO;
        case "var":
            return ONE;
        case "add":
            return { op: "add", a: differentiate(e.a), b: differentiate(e.b) };
        case "sub":
            return { op: "sub", a: differentiate(e.a), b: differentiate(e.b) };
        case "mul":
            return {
                op: "add",
                a: { op: "mul", a: differentiate(e.a), b: e.b },
                b: { op: "mul", a: e.a, b: differentiate(e.b) },
            };
        case "div":
            return {
                op: "div",
                a: {
                    op: "sub",
                    a: { op: "mul", a: differentiate(e.a), b: e.b },
                    b: { op: "mul", a: e.a, b: differentiate(e.b) },
                },
                b: { op: "pow", a: e.b, b: { op: "const", value: 2 } },
            };
        case "pow":
            if (e.b.op === "const") {
                return {
                    op: "mul",
                    a: {
                        op: "mul",
                        a: { op: "const", value: e.b.value },
                        b: { op: "pow", a: e.a, b: { op: "const", value: e.b.value - 1 } },
                    },
                    b: differentiate(e.a),
                };
            }
            return {
                op: "mul",
                a: e,
                b: {
                    op: "add",
                    a: { op: "mul", a: differentiate(e.b), b: { op: "ln", a: e.a } },
                    b: { op: "div", a: { op: "mul", a: e.b, b: differentiate(e.a) }, b: e.a },
                },
            };
        case "sin":
            return { op: "mul", a: { op: "cos", a: e.a }, b: differentiate(e.a) };
        case "cos":
            return { op: "mul", a: { op: "sub", a: ZERO, b: { op: "sin", a: e.a } }, b: differentiate(e.a) };
        case "ln":
            return { op: "div", a: differentiate(e.a), b: e.a };
        default:
            return { op: "mul", a: { op: "exp", a: e.a }, b: differentiate(e.a) };
    }
};

/**
 * The Symbolic Differentiation generator.
 *
 * @param input `{ expr, x }` – an expression tree and a numeric test point.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const expr = task.expr ?? DEFAULT_EXPR;
    const x = task.x ?? 1.3;

    const ids: string[] = [];
    const parentMap = new Map<string, string | null>();
    const exprById = new Map<string, Expr>();
    const flatten = (node: Expr, parent: string | null): void => {
        const id = `e${ids.length}`;
        ids.push(id);
        parentMap.set(id, parent);
        exprById.set(id, node);
        if (node.op === "const" || node.op === "var") {
            return;
        }
        flatten(node.a, id);
        if ("b" in node) {
            flatten(node.b, id);
        }
    };
    flatten(expr, null);

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((node) => [node.id.slice("node-".length), node]));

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

    yield frame(`Parse the expression tree with ${ids.length} nodes and test it at x = ${x}.`, 0, {
        nodes: ids.length,
        x,
    });

    const derivativeById = new Map<string, Expr>();
    const postorder = [...ids].reverse();
    for (const id of postorder) {
        const node = exprById.get(id) as Expr;
        const entity = byId.get(id);
        if (entity) {
            entity.state = "comparing";
        }
        const simplified = simplify(differentiate(node));
        derivativeById.set(id, simplified);

        const line =
            node.op === "const"
                ? 1
                : node.op === "var"
                  ? 2
                  : node.op === "add" || node.op === "sub"
                    ? 3
                    : node.op === "mul"
                      ? 4
                      : 5;
        const rule =
            node.op === "const"
                ? "constant"
                : node.op === "var"
                  ? "variable"
                  : node.op === "add" || node.op === "sub"
                    ? "sum"
                    : node.op === "mul"
                      ? "product"
                      : "chain";
        yield frame(
            `${rule} rule at ${id} for ${format(node)} gives ${format(simplified)}.`,
            line,
            { node: id, rule, derivative: format(simplified) },
        );

        if (entity) {
            entity.state = "sorted";
        }
    }

    const rootDerivative = derivativeById.get(ids[0] as string) as Expr;
    yield frame(`Simplify the assembled derivative to ${format(rootDerivative)}.`, 6, {
        derivative: format(rootDerivative),
    });

    const value = evaluate(expr, x);
    const derivativeValue = evaluate(rootDerivative, x);
    for (const node of nodes) {
        node.state = "sorted";
    }
    yield frame(
        `At x = ${x} the expression is ${Math.round(value * 1e6) / 1e6} and its derivative is ${Math.round(derivativeValue * 1e6) / 1e6}.`,
        7,
        {
            expression: format(rootDerivative),
            value: Math.round(value * 1e6) / 1e6,
            derivativeValue: Math.round(derivativeValue * 1e6) / 1e6,
            x,
        },
    );
}

/** The Symbolic Differentiation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An expression tree mirrors the way a formula is built, so its derivative can be computed one node at a time. Each operator has a rule that expresses the derivative of the node in terms of the original subtrees and their derivatives. Applying the rules bottom-up builds a new tree, and algebraic simplification keeps it readable.",
        invariants: [
            "Every derivative tree evaluates to the true derivative at every point where the original is differentiable.",
            "Simplification rewrites an expression into one with the same value.",
            "The product rule duplicates the original factors, never the derivative alone.",
        ],
        correctness:
            "The rules are the standard theorems of calculus: linearity for sums, the product and quotient rules, the power rule, and the chain rule for composition. Each rule states the derivative of a node exactly in terms of its children's values and derivatives, so by structural induction on the expression tree the computed derivative is correct at every node. Simplification only applies identities such as x + 0 = x and x * 0 = 0, which preserve the value, so the final tree has the same derivative as the unsimplified one.",
        complexityRationale:
            "Each node is differentiated once and the produced tree has size proportional to the original subtree, so a single pass is linear. Naive simplification rebuilds subtrees at each node, which is quadratic in the worst case, and both trees use linear space.",
        uses: [
            "Computer algebra systems and symbolic math libraries",
            "Automatic differentiation in machine learning frameworks",
            "Gradient derivation for physics and engineering models",
        ],
        references: [
            "Sipser, Introduction to the Theory of Computation, for expression trees",
            "Griewank and Walther, Evaluating Derivatives: Principles and Techniques of Algorithmic Differentiation",
        ],
        workedExample:
            "For sin(x^2) + 3x the sin node applies the chain rule: cos(x^2) times the derivative of x^2, which is 2x. The product node differentiates 3x into 3 because the constant factor has derivative zero. The root adds them into 2x cos(x^2) + 3.",
    },
    id: "symbolic-differentiation",
    name: "Symbolic Differentiation",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { expr: DEFAULT_EXPR, x: 1.3 },
    visualType: "tree",
    run,
    pseudocode: [
        "parse the expression into a tree of nodes",
        "differentiate a constant as zero",
        "differentiate a variable as one",
        "sum rule: differentiate each side and add",
        "product rule: d(a)b + a d(b)",
        "chain rule: outer derivative times inner derivative",
        "simplify by folding constants and dropping zeros",
        "return the derivative expression at the root",
    ],
};

export default module;
