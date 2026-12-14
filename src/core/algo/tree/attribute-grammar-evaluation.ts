/**
 * attribute-grammar-evaluation.ts - Evaluate an attribute grammar on a tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An attribute grammar decorates each node of a parse tree with attributes.
 * Synthesized attributes flow upward from children, inherited attributes flow
 * downward from the parent, and a rule may read both. Evaluation builds one
 * instance per attribute and node, resolves every reference to a concrete
 * instance, and processes the dependency graph in topological order. A cycle
 * in the rules leaves instances unschedulable, which is reported instead of
 * looping forever.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(i + d), i = attribute instances, d = dependency edges
 *   Space: O(i + d) for instances, edges, and values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node owning the current instance is YELLOW (comparing).
 *   - Nodes with all attributes evaluated are GREEN (sorted).
 *   - Nodes stuck in a cycle are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Inherited attributes read the parent; synthesized ones read children.
 *   - Every instance is evaluated exactly once in a valid grammar.
 *   - A dependency cycle makes the grammar ill-formed.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeNodeSpec {
    id: string;
    label: string;
    children?: TreeNodeSpec[];
}

type AttributeKind = "synthesized" | "inherited";
type AttributeOp = "constant" | "copy" | "sum" | "product" | "max" | "min" | "succ" | "double";

interface AttributeRule {
    name: string;
    kind: AttributeKind;
    op: AttributeOp;
    deps: string[];
    constant?: number;
    fallback?: number;
}

interface AttributeInput {
    tree?: TreeNodeSpec;
    rules?: Record<string, AttributeRule[]>;
}

const DEFAULT_TREE: TreeNodeSpec = {
    id: "add-1",
    label: "add",
    children: [
        {
            id: "mul-1",
            label: "mul",
            children: [
                { id: "num-1", label: "num" },
                { id: "num-2", label: "num" },
            ],
        },
        {
            id: "boost-1",
            label: "boost",
            children: [
                {
                    id: "scale-1",
                    label: "scale",
                    children: [
                        { id: "num-3", label: "num" },
                        { id: "num-4", label: "num" },
                    ],
                },
            ],
        },
    ],
};

const depthRule: AttributeRule = {
    name: "depth",
    kind: "inherited",
    op: "succ",
    deps: ["parent.depth"],
    fallback: -1,
};
const factorRule: AttributeRule = {
    name: "factor",
    kind: "inherited",
    op: "copy",
    deps: ["parent.factor"],
    fallback: 1,
};

const DEFAULT_RULES: Record<string, AttributeRule[]> = {
    num: [depthRule, factorRule, { name: "value", kind: "synthesized", op: "constant", deps: [], constant: 1 }],
    add: [depthRule, factorRule, { name: "value", kind: "synthesized", op: "sum", deps: ["children.value"] }],
    mul: [depthRule, factorRule, { name: "value", kind: "synthesized", op: "product", deps: ["children.value"] }],
    scale: [depthRule, factorRule, { name: "value", kind: "synthesized", op: "product", deps: ["child.0.value", "self.factor"] }],
    boost: [
        depthRule,
        { name: "factor", kind: "inherited", op: "double", deps: ["parent.factor"], fallback: 1 },
        { name: "value", kind: "synthesized", op: "copy", deps: ["child.0.value"] },
    ],
};

function normalizeNode(raw: TreeNodeSpec | undefined, fallback: TreeNodeSpec, seen: Set<string>): TreeNodeSpec {
    if (raw === undefined || typeof raw.label !== "string" || raw.label.length === 0) {
        return fallback;
    }
    const base = typeof raw.id === "string" && raw.id.length > 0 ? raw.id : `${raw.label}-${seen.size}`;
    let id = base;
    let suffix = 1;
    while (seen.has(id)) {
        id = `${base}-${suffix}`;
        suffix += 1;
    }
    seen.add(id);
    const children = Array.isArray(raw.children)
        ? raw.children.map((child) => normalizeNode(child, { id: `${id}-leaf`, label: raw.label }, seen))
        : [];
    return { id, label: raw.label, children };
}

function evaluate(op: AttributeOp, values: number[], rule: AttributeRule): number {
    const fallback = rule.fallback ?? 0;
    const numbers = values.length > 0 ? values : [fallback];
    switch (op) {
        case "constant":
            return rule.constant ?? 0;
        case "copy":
            return numbers[0] ?? fallback;
        case "sum":
            return values.reduce((sum, value) => sum + value, 0);
        case "product":
            return values.reduce((product, value) => product * value, 1);
        case "max":
            return Math.max(...numbers);
        case "min":
            return Math.min(...numbers);
        case "succ":
            return (numbers[0] ?? fallback) + 1;
        case "double":
            return (numbers[0] ?? fallback) * 2;
        default:
            return fallback;
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AttributeInput | null) ?? {};
    const seen = new Set<string>();
    const tree = normalizeNode(task.tree, DEFAULT_TREE, seen);
    const rules = task.rules ?? DEFAULT_RULES;

    const parentMap = new Map<string, string | null>();
    const ids: string[] = [];
    const order: TreeNodeSpec[] = [];
    const collect = (node: TreeNodeSpec, parent: string | null): void => {
        parentMap.set(node.id, parent);
        ids.push(node.id);
        order.push(node);
        for (const child of node.children ?? []) {
            collect(child, node.id);
        }
    };
    collect(tree, null);
    const byId = new Map(order.map((node) => [node.id, node]));

    const instances: string[] = [];
    const owner = new Map<string, string>();
    const ruleOf = new Map<string, AttributeRule>();
    for (const node of order) {
        const labelRules = rules[node.label];
        if (!Array.isArray(labelRules)) {
            continue;
        }
        for (const rule of labelRules) {
            if (
                typeof rule?.name !== "string" ||
                (rule.kind !== "synthesized" && rule.kind !== "inherited") ||
                !Array.isArray(rule.deps)
            ) {
                continue;
            }
            const key = `${node.id}:${rule.name}`;
            if (ruleOf.has(key)) {
                continue;
            }
            instances.push(key);
            owner.set(key, node.id);
            ruleOf.set(key, rule);
        }
    }

    const resolve = (nodeId: string, reference: string): string[] => {
        const parts = reference.split(".");
        if (parts[0] === "self" && parts[1] !== undefined) {
            return [`${nodeId}:${parts[1]}`];
        }
        if (parts[0] === "parent" && parts[1] !== undefined) {
            const parent = parentMap.get(nodeId) ?? null;
            return parent === null ? [] : [`${parent}:${parts[1]}`];
        }
        if (parts[0] === "child" && parts[2] !== undefined) {
            const child = (byId.get(nodeId)?.children ?? [])[Number(parts[1])];
            return child === undefined ? [] : [`${child.id}:${parts[2]}`];
        }
        if (parts[0] === "children" && parts[1] !== undefined) {
            return (byId.get(nodeId)?.children ?? []).map((child) => `${child.id}:${parts[1]}`);
        }
        return [];
    };

    const dependsOn = new Map<string, string[]>();
    for (const key of instances) {
        const nodeId = owner.get(key) as string;
        const rule = ruleOf.get(key) as AttributeRule;
        const resolved = new Set<string>();
        for (const reference of rule.deps) {
            for (const dependency of resolve(nodeId, reference)) {
                if (ruleOf.has(dependency)) {
                    resolved.add(dependency);
                }
            }
        }
        dependsOn.set(key, [...resolved].sort());
    }

    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, "unvisited");
    }
    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({
                ...node,
                state: stateOf.get(node.label) ?? "unvisited",
                metadata: { ...node.metadata },
            })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit("Read the parse tree and the attribute rules.", 0, {
        nodes: ids.length,
        labels: order.map((node) => `${node.id}:${node.label}`),
    });
    yield emit(`Create ${instances.length} attribute instances, one per attribute and node.`, 1, {
        instances: instances.length,
        attributes: [...new Set(instances.map((key) => key.split(":")[1] ?? ""))],
    });

    for (const key of instances) {
        const [nodeId, attribute] = key.split(":");
        stateOf.set(nodeId as string, "comparing");
        yield emit(
            `Resolve references of ${attribute} at ${nodeId}: [${(dependsOn.get(key) ?? []).join(", ")}].`,
            2,
            { instance: key, dependencies: dependsOn.get(key) ?? [] },
        );
        stateOf.set(nodeId as string, "idle");
    }

    const edgeCount = [...dependsOn.values()].reduce((sum, list) => sum + list.length, 0);
    yield emit(`Dependency graph built with ${instances.length} instances and ${edgeCount} edges.`, 3, {
        instances: instances.length,
        dependencies: edgeCount,
    });

    const indegree = new Map<string, number>();
    const dependents = new Map<string, string[]>();
    for (const key of instances) {
        indegree.set(key, (dependsOn.get(key) ?? []).length);
        for (const dependency of dependsOn.get(key) ?? []) {
            const list = dependents.get(dependency) ?? [];
            list.push(key);
            dependents.set(dependency, list);
        }
    }
    const ready = instances.filter((key) => (indegree.get(key) ?? 0) === 0).sort();
    const values = new Map<string, number>();
    const done: string[] = [];

    while (ready.length > 0) {
        const key = ready.shift() as string;
        const nodeId = owner.get(key) as string;
        const rule = ruleOf.get(key) as AttributeRule;
        stateOf.set(nodeId, "comparing");
        yield emit(`Pick ${key}: all of its dependencies are done.`, 4, {
            instance: key,
            ready: ready.length + 1,
            done: done.length,
        });
        const numbers = (dependsOn.get(key) ?? []).map((dependency) => values.get(dependency) ?? 0);
        const value = evaluate(rule.op, numbers, rule);
        values.set(key, value);
        done.push(key);
        for (const dependent of dependents.get(key) ?? []) {
            const remaining = (indegree.get(dependent) ?? 0) - 1;
            indegree.set(dependent, remaining);
            if (remaining === 0) {
                ready.push(dependent);
                ready.sort();
            }
        }
        const nodeDone = [...ruleOf.keys()]
            .filter((candidate) => owner.get(candidate) === nodeId)
            .every((candidate) => values.has(candidate));
        stateOf.set(nodeId, nodeDone ? "sorted" : "idle");
        yield emit(`${key} = ${value} (${rule.op}).`, 5, {
            instance: key,
            value,
            remaining: instances.length - done.length,
        });
    }

    const cycle = done.length < instances.length;
    if (cycle) {
        for (const key of instances) {
            if (!values.has(key)) {
                stateOf.set(owner.get(key) as string, "error");
            }
        }
        yield emit(
            `${instances.length - done.length} instance(s) remain blocked, so the rules contain a cycle.`,
            6,
            { cycle: true, blocked: instances.filter((key) => !values.has(key)) },
        );
    } else {
        yield emit("Every instance was scheduled once, so the rules are acyclic.", 6, {
            cycle: false,
            evaluated: done.length,
        });
    }

    const rootSynthesized = [...ruleOf.entries()]
        .filter(([key, rule]) => owner.get(key) === tree.id && rule.kind === "synthesized")
        .map(([key]) => [key.split(":")[1] ?? key, values.get(key) ?? null]);
    yield emit(`Report the root's synthesized attributes: ${rootSynthesized.map(([name, value]) => `${name}=${value}`).join(", ")}.`, 7, {
        rootId: tree.id,
        rootSynthesized: Object.fromEntries(rootSynthesized.map(([name, value]) => [name ?? "", value])),
        values: Object.fromEntries([...values.entries()].sort(([a], [b]) => a.localeCompare(b))),
        cycle,
    });
}

const module: AlgorithmModule = {
    id: "attribute-grammar-evaluation",
    name: "Attribute Grammar Evaluation",
    category: "tree",
    complexity: { time: "O(i + d)", space: "O(i + d)" },
    defaultInput: { tree: DEFAULT_TREE, rules: DEFAULT_RULES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the parse tree and the attribute rules",
        "create one instance per attribute at each node",
        "resolve each reference to a concrete attribute instance",
        "build the dependency graph",
        "repeatedly pick an instance whose dependencies are all done",
        "evaluate its operation and store the value",
        "if instances remain with no ready node, report a cycle",
        "report the root's synthesized attributes",
    ],
    education: {
        intuition:
            "Attribute grammars attach meaning to a syntax tree. Inherited attributes carry context down from the parent, synthesized attributes summarize children back up, and a rule may mix both. Instead of guessing an order, the evaluator treats each attribute instance as a task with prerequisites and runs a topological sort, which both finds a valid order and exposes cycles.",
        invariants: [
            "An instance is evaluated only after every instance it references.",
            "Each instance is evaluated at most once.",
            "A rule reference always resolves within the same tree.",
        ],
        correctness:
            "The dependency graph has an edge from a referenced instance to the instance that reads it. Kahn's algorithm emits exactly the instances with no unprocessed prerequisite, so every emitted value is computed from already known values. If all instances are emitted, the order is a valid evaluation and each value equals the rule applied to its dependencies. If some remain, each has an unmet prerequisite, and following those edges must eventually revisit an instance, proving a cycle.",
        complexityRationale:
            "Building instances and resolving references touches each rule and reference once. Kahn's algorithm processes each instance and each dependency edge once, so the total is linear in instances plus edges. The value table and the graph both use space proportional to that input.",
        uses: [
            "Compiler front ends that type-check and annotate syntax trees",
            "Structured document validation and transformation",
            "Teaching the separation between syntax and semantics",
        ],
        references: [
            "Knuth, Semantics of Context-Free Languages, Mathematical Systems Theory, 1968",
            "Paakki, Attribute Grammar Paradigms: A High-Level Methodology in Language Implementation, ACM Computing Surveys, 1995",
        ],
        workedExample:
            "In the default arithmetic tree, every num contributes value 1 with factor inherited as 1, so mul evaluates to 1. The boost node doubles the factor to 2 for its child scale, whose single num child contributes 1, so scale evaluates to 2. The root add sums 1 and 2 to give 3, while depth increases by one at each level.",
    },
};

export default module;
