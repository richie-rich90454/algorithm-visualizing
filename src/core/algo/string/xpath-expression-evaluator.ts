/**
 * xpath-expression-evaluator.ts - Evaluate a subset of XPath 1.0.
 *
 * XPath selects nodes from an XML document with a location path. A path is a
 * sequence of steps separated by / (child) or // (descendant). Each step has
 * an axis, a node test, and zero or more predicates:
 *
 *   /bookstore/book[price>30]//title
 *
 * The evaluator keeps a node-set in document order and rewrites it once per
 * step: expand along the axis, keep the nodes that match the test, then filter
 * with each predicate using the candidate's position and the set size.
 *
 * Supported here: child, descendant, self, parent, and attribute axes; the
 * name, *, text(), and node() tests; and predicates of the forms [k],
 * [@a], [@a='v'], [name], [name='v'], [name>number], [position()=k], and
 * [last()].
 *
 *   Time:  O(s * n) for s steps over a document with n nodes
 *   Space: O(n) for the tree and the node-sets
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface XmlInput {
    name: string;
    attrs?: Record<string, string>;
    text?: string;
    children?: XmlInput[];
}

interface Node {
    id: string;
    kind: "root" | "element" | "text" | "attribute";
    name: string;
    value: string;
    attrs: Record<string, string>;
    children: Node[];
    parent: Node | null;
    order: number;
}

type Axis = "child" | "descendant" | "self" | "parent" | "attribute";

interface Predicate {
    kind: "position" | "last" | "attrExists" | "attrCompare" | "childExists" | "childCompare" | "positionEq";
    name?: string;
    op?: string;
    literal?: string;
    number?: number;
}

interface Step {
    axis: Axis;
    test: "name" | "any" | "text" | "node";
    name?: string;
    predicates: Predicate[];
}

class XPathError extends Error {}

function buildTree(document: XmlInput): { root: Node; attributes: Map<string, Node> } {
    const attributes = new Map<string, Node>();
    let counter = 0;

    const make = (input: XmlInput, parent: Node | null): Node => {
        const id = `n${counter}`;
        const order = counter;
        counter += 1;
        const kind: Node["kind"] = input.name === "#text" ? "text" : "element";
        const node: Node = {
            id,
            kind,
            name: input.name,
            value: input.text ?? "",
            attrs: input.attrs ?? {},
            children: [],
            parent,
            order,
        };
        Object.keys(node.attrs).forEach((key, index) => {
            const attribute: Node = {
                id: `${id}@${key}`,
                kind: "attribute",
                name: key,
                value: node.attrs[key] as string,
                attrs: {},
                children: [],
                parent: node,
                order: order + (index + 1) / 100,
            };
            attributes.set(attribute.id, attribute);
        });
        node.children = (input.children ?? []).map((child) => make(child, node));
        return node;
    };

    const root: Node = {
        id: "n-root",
        kind: "root",
        name: "#document",
        value: "",
        attrs: {},
        children: [],
        parent: null,
        order: -1,
    };
    root.children = [make(document, root)];
    return { root, attributes };
}

function descendants(node: Node): Node[] {
    const out: Node[] = [];
    const walk = (current: Node): void => {
        current.children.forEach((child) => {
            out.push(child);
            walk(child);
        });
    };
    walk(node);
    return out;
}

function textValue(node: Node): string {
    if (node.kind === "text") return node.value;
    if (node.kind === "attribute") return node.value;
    return node.children
        .filter((child) => child.kind === "text")
        .map((child) => child.value)
        .join("");
}

function compare(left: string, right: string, op: string): boolean {
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    const numeric = left.trim() !== "" && right.trim() !== "" && Number.isFinite(leftNumber) && Number.isFinite(rightNumber);
    if (numeric && op !== "=" && op !== "!=") {
        if (op === ">") return leftNumber > rightNumber;
        if (op === "<") return leftNumber < rightNumber;
        if (op === ">=") return leftNumber >= rightNumber;
        if (op === "<=") return leftNumber <= rightNumber;
    }
    if (op === "=") return left === right;
    if (op === "!=") return left !== right;
    if (op === ">") return left > right;
    if (op === "<") return left < right;
    if (op === ">=") return left >= right;
    if (op === "<=") return left <= right;
    return false;
}

function matchesPredicate(predicate: Predicate, node: Node, position: number, size: number): boolean {
    switch (predicate.kind) {
        case "position":
            return position === predicate.number;
        case "last":
            return position === size;
        case "positionEq":
            return position === predicate.number;
        case "attrExists":
            return node.kind === "element" && Object.prototype.hasOwnProperty.call(node.attrs, predicate.name ?? "");
        case "attrCompare": {
            const value = node.attrs[predicate.name ?? ""];
            return value !== undefined && compare(value, predicate.literal ?? "", predicate.op ?? "=");
        }
        case "childExists":
            return node.children.some((child) => child.kind === "element" && child.name === predicate.name);
        case "childCompare": {
            const child = node.children.find(
                (candidate) => candidate.kind === "element" && candidate.name === predicate.name,
            );
            return child !== undefined && compare(textValue(child), predicate.literal ?? "", predicate.op ?? "=");
        }
        default:
            return false;
    }
}

function parseExpression(expression: string): Step[] {
    type Token = { kind: string; value: string };
    const tokens: Token[] = [];
    let i = 0;
    while (i < expression.length) {
        const char = expression[i] as string;
        if (/\s/.test(char)) {
            i += 1;
            continue;
        }
        if (expression.startsWith("//", i)) {
            tokens.push({ kind: "dslash", value: "//" });
            i += 2;
            continue;
        }
        if (expression.startsWith("::", i)) {
            tokens.push({ kind: "dcolon", value: "::" });
            i += 2;
            continue;
        }
        if (expression.startsWith("..", i)) {
            tokens.push({ kind: "dotdot", value: ".." });
            i += 2;
            continue;
        }
        if (expression.startsWith("!=", i) || expression.startsWith(">=", i) || expression.startsWith("<=", i)) {
            tokens.push({ kind: "op", value: expression.slice(i, i + 2) });
            i += 2;
            continue;
        }
        if ("/[]@.()=<>*".includes(char)) {
            const names: Record<string, string> = { "/": "slash", "@": "at", ".": "dot", "*": "star" };
            const kind = "=<>".includes(char) ? "op" : (names[char] ?? char);
            tokens.push({ kind, value: char });
            i += 1;
            continue;
        }
        if (char === '"' || char === "'") {
            const quote = char;
            i += 1;
            let value = "";
            while (i < expression.length && expression[i] !== quote) {
                value += expression[i];
                i += 1;
            }
            i = Math.min(i + 1, expression.length);
            tokens.push({ kind: "literal", value });
            continue;
        }
        if (/\d/.test(char)) {
            let value = "";
            while (i < expression.length && /\d/.test(expression[i] as string)) {
                value += expression[i];
                i += 1;
            }
            tokens.push({ kind: "number", value });
            continue;
        }
        if (/[A-Za-z_-]/.test(char)) {
            let value = "";
            while (i < expression.length && /[A-Za-z0-9_-]/.test(expression[i] as string)) {
                value += expression[i];
                i += 1;
            }
            tokens.push({ kind: "name", value });
            continue;
        }
        throw new XPathError(`unexpected character "${char}"`);
    }

    let position = 0;
    const peek = (): Token | undefined => tokens[position];
    const take = (): Token => {
        const token = tokens[position];
        if (token === undefined) throw new XPathError("the expression ended unexpectedly");
        position += 1;
        return token;
    };
    const expect = (kind: string): Token => {
        const token = take();
        if (token.kind !== kind) throw new XPathError(`expected ${kind} but found "${token.value}"`);
        return token;
    };

    const steps: Step[] = [];
    let separator = "start";
    while (position < tokens.length) {
        if (peek()?.kind === "slash" || peek()?.kind === "dslash") {
            separator = take().kind;
        } else if (separator === "start" || separator === "slash" || separator === "dslash") {
            const step: Step = {
                axis: separator === "dslash" ? "descendant" : "child",
                test: "node",
                predicates: [],
            };
            let needsTest = true;
            if (peek()?.kind === "at") {
                take();
                step.axis = "attribute";
            } else if (peek()?.kind === "dotdot") {
                take();
                step.axis = "parent";
                needsTest = false;
            } else if (peek()?.kind === "dot") {
                take();
                step.axis = "self";
                needsTest = false;
            } else if (peek()?.kind === "name" && (peek()?.value === "child" || peek()?.value === "descendant" || peek()?.value === "self" || peek()?.value === "parent" || peek()?.value === "attribute")) {
                const axisName = take().value;
                if (peek()?.kind === "dcolon") take();
                step.axis = axisName as Axis;
            }
            if (needsTest) {
                const token = take();
                if (token.kind === "star") {
                    step.test = "any";
                } else if (token.kind === "name") {
                    if (peek()?.kind === "(") {
                        take();
                        expect(")");
                        if (token.value === "text") step.test = "text";
                        else if (token.value === "node") step.test = "node";
                        else throw new XPathError(`unknown node test ${token.value}()`);
                    } else {
                        step.test = "name";
                        step.name = token.value;
                    }
                } else {
                    throw new XPathError(`unexpected token "${token.value}" in a step`);
                }
            }
            while (peek()?.kind === "[") {
                take();
                const token = take();
                if (token.kind === "number") {
                    step.predicates.push({ kind: "position", number: Number(token.value) });
                } else if (token.kind === "at") {
                    const name = take().value;
                    if (peek()?.kind === "op") {
                        const op = take().value;
                        const literal = take().value;
                        step.predicates.push({ kind: "attrCompare", name, op, literal });
                    } else {
                        step.predicates.push({ kind: "attrExists", name });
                    }
                } else if (token.kind === "name") {
                    if (peek()?.kind === "(") {
                        take();
                        expect(")");
                        if (token.value === "last") {
                            step.predicates.push({ kind: "last" });
                        } else if (token.value === "position" && peek()?.kind === "op") {
                            take();
                            step.predicates.push({ kind: "positionEq", number: Number(take().value) });
                        } else {
                            throw new XPathError(`unknown predicate function ${token.value}()`);
                        }
                    } else if (peek()?.kind === "op") {
                        const op = take().value;
                        const literal = take().value;
                        step.predicates.push({ kind: "childCompare", name: token.value, op, literal });
                    } else {
                        step.predicates.push({ kind: "childExists", name: token.value });
                    }
                } else {
                    throw new XPathError(`unexpected predicate token "${token.value}"`);
                }
                expect("]");
            }
            steps.push(step);
            separator = "none";
        } else {
            throw new XPathError(`unexpected token "${peek()?.value ?? ""}"`);
        }
    }
    if (steps.length === 0) throw new XPathError("the expression has no steps");
    return steps;
}

function nodeLabel(node: Node): string {
    if (node.kind === "text") return `text("${node.value}")`;
    if (node.kind === "attribute") return `@${node.name}="${node.value}"`;
    if (node.kind === "element") {
        const text = textValue(node);
        return text === "" ? node.name : `${node.name}("${text}")`;
    }
    return node.name;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { expression?: string; document?: XmlInput } | null) ?? {};
    const expression = typeof task.expression === "string" ? task.expression : "/bookstore/book[price>30]//title";
    const document: XmlInput = task.document ?? {
        name: "bookstore",
        children: [
            {
                name: "book",
                attrs: { id: "b1" },
                children: [
                    { name: "title", children: [{ name: "#text", text: "Speech" }] },
                    { name: "price", children: [{ name: "#text", text: "29.99" }] },
                ],
            },
            {
                name: "book",
                attrs: { id: "b2" },
                children: [
                    { name: "title", children: [{ name: "#text", text: "Advanced XPath" }] },
                    { name: "price", children: [{ name: "#text", text: "49.95" }] },
                ],
            },
        ],
    };

    const { root, attributes } = buildTree(document);
    let step = 0;
    let current: Node[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        nodes: Node[] = current,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node, index) => ({
            id: node.id,
            type: "cell" as const,
            label: nodeLabel(node),
            value: nodeLabel(node),
            state: (index === nodes.length - 1 ? "comparing" : "visited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: index, col: 0, kind: node.kind, name: node.name },
        }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { expression, step: meta["step"] ?? -1, size: nodes.length, ...meta },
        };
    };

    yield frame(`Evaluate the XPath expression "${expression}".`, 0, [], { phase: "parse" });

    let steps: Step[];
    try {
        steps = parseExpression(expression);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        yield frame(`Stopped: ${message}.`, 0, [], { valid: false });
        return;
    }

    current = [root];
    yield frame(`Start the node-set at the document root.`, 1, current, { phase: "start" });

    for (let index = 0; index < steps.length; index += 1) {
        const stepDef = steps[index] as Step;
        const axisLabel =
            stepDef.axis === "descendant"
                ? "descendant"
                : stepDef.axis === "attribute"
                  ? "attribute"
                  : stepDef.axis;
        const testLabel = stepDef.test === "name" ? (stepDef.name ?? "") : stepDef.test;
        yield frame(`Step ${index + 1}: axis ${axisLabel}, test ${testLabel}.`, 2, current, { step: index });

        const expanded: Node[] = [];
        for (const node of current) {
            if (stepDef.axis === "child") expanded.push(...node.children);
            else if (stepDef.axis === "descendant") expanded.push(...descendants(node));
            else if (stepDef.axis === "self") expanded.push(node);
            else if (stepDef.axis === "parent" && node.parent !== null) expanded.push(node.parent);
            else if (stepDef.axis === "attribute") {
                for (const key of Object.keys(node.attrs)) {
                    const attribute = attributes.get(`${node.id}@${key}`);
                    if (attribute !== undefined) expanded.push(attribute);
                }
            }
        }
        const uniqueExpanded = [...new Map(expanded.map((node) => [node.id, node])).values()].sort(
            (a, b) => a.order - b.order,
        );
        yield frame(`Expanded ${current.length} context node(s) to ${uniqueExpanded.length} candidate(s).`, 3, uniqueExpanded, { step: index });

        const tested = uniqueExpanded.filter((node) => {
            if (stepDef.test === "node") return true;
            if (stepDef.test === "text") return node.kind === "text";
            if (stepDef.test === "any") return node.kind === "element" || node.kind === "attribute";
            if (node.kind !== "element" && node.kind !== "attribute") return false;
            return node.name === stepDef.name;
        });
        yield frame(`The node test ${testLabel} kept ${tested.length} node(s).`, 4, tested, { step: index });

        let filtered = tested;
        for (const predicate of stepDef.predicates) {
            const size = filtered.length;
            const kept: Node[] = [];
            filtered.forEach((node, position) => {
                if (matchesPredicate(predicate, node, position + 1, size)) kept.push(node);
            });
            filtered = kept;
            yield frame(`Predicate ${predicate.kind} left ${filtered.length} of ${size} node(s).`, 5, filtered, {
                step: index,
                predicate: predicate.kind,
            });
        }

        current = filtered;
        yield frame(`Replace the node-set with ${current.length} survivor(s) in document order.`, 6, current, {
            step: index,
        });
    }

    yield frame(
        `Done: ${current.length} node(s) selected: ${current.map(nodeLabel).join(", ") || "none"}.`,
        7,
        current,
        { valid: true, result: current.map(nodeLabel), phase: "done" },
    );
}

const module: AlgorithmModule = {
    id: "xpath-expression-evaluator",
    name: "XPath Expression Evaluator",
    category: "string",
    complexity: { time: "O(s * n)", space: "O(n)" },
    defaultInput: {
        expression: "/bookstore/book[price>30]//title",
        document: {
            name: "bookstore",
            children: [
                {
                    name: "book",
                    attrs: { id: "b1" },
                    children: [
                        { name: "title", children: [{ name: "#text", text: "Speech" }] },
                        { name: "price", children: [{ name: "#text", text: "29.99" }] },
                    ],
                },
                {
                    name: "book",
                    attrs: { id: "b2" },
                    children: [
                        { name: "title", children: [{ name: "#text", text: "Advanced XPath" }] },
                        { name: "price", children: [{ name: "#text", text: "49.95" }] },
                    ],
                },
            ],
        },
    },
    visualType: "grid",
    run,
    pseudocode: [
        "parse the expression into a sequence of location steps",
        "start the node-set at the document root for an absolute path",
        "for each step in order",
        "expand every context node along the step's axis",
        "keep only nodes that match the node test",
        "apply each predicate to filter the candidates",
        "replace the node-set with the survivors in document order",
        "done: return the final node-set",
    ],
    education: {
        intuition:
            "XPath treats a document as a tree of nodes and an expression as a pipeline of set transformations. Each step takes the current node-set, fans it out along an axis such as children or descendants, keeps the nodes whose type or name matches the test, and then shrinks the result with predicates. Predicates are evaluated per candidate with its position in the current list, which is why [1] means the first candidate and not the first child of every parent.",
        invariants: [
            "The node-set is always duplicate-free and sorted in document order.",
            "After step i the node-set contains exactly the nodes reachable by the first i steps.",
            "A predicate sees the list produced by the previous predicate, including its positions.",
            "Axes only move along parent and child links, so no node is invented.",
        ],
        correctness:
            "XPath 1.0 defines a location path by induction: the initial set is the context node, and each step maps a set to the union of its axis expansions filtered by the node test and then by each predicate in turn. The implementation performs exactly that union, removes duplicates, restores document order, and evaluates predicates with one-based positions against the current size. Therefore the final set equals the mathematical definition for every expression in the supported subset.",
        complexityRationale:
            "A step expands each context node along an axis; descendant expansion can visit every node once, so one step costs O(n) and s steps cost O(s * n). The tree, node-sets, and frames each use O(n) space.",
        uses: [
            "Selecting fields from XML configuration and documents",
            "Extracting values from SOAP and RSS payloads",
            "Driving assertions in XSLT and XML test suites",
            "Scraping structured markup with a declarative path",
        ],
        references: [
            "Clark and DeRose, XML Path Language (XPath) Version 1.0, W3C Recommendation (1999)",
            "Berglund et al., XML Path Language (XPath) 2.0, W3C Recommendation (2007)",
        ],
        workedExample:
            'On a bookstore with two books priced 29.99 and 49.95, /bookstore/book[price>30] keeps only the second book and //title then selects its descendant title, giving title "Advanced XPath".',
    },
};

export default module;
