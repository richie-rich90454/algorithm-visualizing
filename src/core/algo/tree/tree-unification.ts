/**
 * tree-unification.ts – First-Order Unification of Two Term Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two terms are represented as trees. Nodes labeled `?name` are variables;
 * every other label is a function symbol (a leaf is a constant). Unification
 * finds the most general substitution of variables that makes the two terms
 * syntactically equal, or reports that none exists.
 *
 * The algorithm keeps a work stack of pairs. For each pair it dereferences
 * both sides through the current substitution:
 *
 *   - the same variable on both sides already agrees,
 *   - a variable is bound to the other side after an occurs check,
 *   - equal function symbols push their child pairs,
 *   - anything else is a mismatch and unification fails.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · α(n)) with union-find style dereferencing; O(n^2) worst case
 *          with the plain substitution map used here
 *   Space: O(n) – substitution and work stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being unified is YELLOW (comparing).
 *   - Matched function nodes are PURPLE (highlight).
 *   - A variable being bound is ORANGE (pivot); its target is GREEN (sorted).
 *   - A failed pair is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The occurs check keeps the substitution acyclic.
 *   - On success, applying the substitution makes both terms identical.
 *   - The result is the most general unifier, not just any unifier.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Parents = Record<string, string | null>;

interface TermInput {
    ids?: string[];
    parentMap?: Parents;
    labels?: Record<string, string>;
}

const DEFAULT_LEFT: TermInput = {
    ids: ["l0", "l1", "l2", "l3", "l4"],
    parentMap: { l0: null, l1: "l0", l2: "l0", l3: "l0", l4: "l2" },
    labels: { l0: "f", l1: "?x", l2: "g", l3: "?y", l4: "?x" },
};

const DEFAULT_RIGHT: TermInput = {
    ids: ["r0", "r1", "r2", "r3", "r4", "r5"],
    parentMap: { r0: null, r1: "r0", r2: "r0", r3: "r0", r4: "r2", r5: "r3" },
    labels: { r0: "f", r1: "?x", r2: "g", r3: "h", r4: "a", r5: "?x" },
};

const isVariable = (label: string): boolean => label.startsWith("?");

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { left?: TermInput; right?: TermInput } | null) ?? {};
    const left = task.left ?? DEFAULT_LEFT;
    const right = task.right ?? DEFAULT_RIGHT;

    interface Entry {
        label: string;
        children: string[];
        parent: string | null;
    }
    const registry = new Map<string, Entry>();
    const sides: Array<{ prefix: string; data: TermInput }> = [
        { prefix: "L:", data: left },
        { prefix: "R:", data: right },
    ];
    for (const { prefix, data } of sides) {
        const ids = data.ids ?? [];
        for (const id of ids) {
            registry.set(`${prefix}${id}`, {
                label: data.labels?.[id] ?? "?",
                children: [],
                parent: null,
            });
        }
        for (const id of ids) {
            const parent = data.parentMap?.[id] ?? null;
            const key = `${prefix}${id}`;
            const entry = registry.get(key) as Entry;
            entry.parent = parent === null ? null : `${prefix}${parent}`;
            if (parent !== null) {
                registry.get(`${prefix}${parent}`)?.children.push(key);
            }
        }
    }

    const leftRoot = `${"L:"}${left.ids?.[0] ?? ""}`;
    const rightRoot = `${"R:"}${right.ids?.[0] ?? ""}`;

    const subst = new Map<string, string>();

    const deref = (node: string): string => {
        let current = node;
        const seen = new Set<string>();
        while (!seen.has(current)) {
            seen.add(current);
            const label = registry.get(current)?.label ?? "";
            if (isVariable(label) && subst.has(label)) {
                current = subst.get(label) as string;
            } else {
                break;
            }
        }
        return current;
    };

    const occurs = (name: string, node: string, seen = new Set<string>()): boolean => {
        const current = deref(node);
        if (seen.has(current)) return false;
        seen.add(current);
        if ((registry.get(current)?.label ?? "") === name) return true;
        return (registry.get(current)?.children ?? []).some((child) => occurs(name, child, seen));
    };

    const resolveTerm = (node: string, seen = new Set<string>()): string => {
        const current = deref(node);
        const entry = registry.get(current);
        const label = entry?.label ?? "?";
        if (isVariable(label)) return label;
        if (seen.has(current)) return label;
        seen.add(current);
        const kids = entry?.children ?? [];
        if (kids.length === 0) return label;
        return `${label}(${kids.map((child) => resolveTerm(child, seen)).join(",")})`;
    };

    const substitutionText = (): string =>
        [...subst.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([name, target]) => `${name} → ${resolveTerm(target)}`)
            .join(", ");

    // Build the two visual trees with side-prefixed entity ids.
    const visualNodes: ReturnType<typeof makeTreeNodes> = [];
    const visualEdges: ReturnType<typeof makeTreeEdges> = [];
    for (const { prefix, data } of sides) {
        const ids = data.ids ?? [];
        const prefixed = new Map<string, string | null>();
        for (const id of ids) {
            const parent = data.parentMap?.[id] ?? null;
            prefixed.set(`${prefix}${id}`, parent === null ? null : `${prefix}${parent}`);
        }
        const prefixedIds = ids.map((id) => `${prefix}${id}`);
        visualNodes.push(
            ...makeTreeNodes(prefixed, prefixedIds).map((node, index) => ({
                ...node,
                label: data.labels?.[ids[index] as string] ?? "?",
            })),
        );
        visualEdges.push(...makeTreeEdges(prefixed, prefixedIds));
    }

    let step = 0;
    let marks = new Map<string, EntityState>();
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: visualNodes.map((node) => ({
            ...node,
            state: marks.get(node.id) ?? "unvisited",
        })),
        edges: visualEdges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: { substitution: substitutionText(), ...meta },
    });
    const markPair = (u: string, v: string, state: EntityState): void => {
        marks = new Map();
        marks.set(`node-${u}`, state);
        marks.set(`node-${v}`, state);
    };

    marks = new Map();
    if (registry.has(leftRoot)) marks.set(`node-${leftRoot}`, "pivot");
    if (registry.has(rightRoot)) marks.set(`node-${rightRoot}`, "pivot");
    yield snap("Push the pair of term roots onto the work stack.", 0, { pairs: 1 });

    if (!registry.has(leftRoot) || !registry.has(rightRoot)) {
        yield snap("One of the terms is empty – there is nothing to unify.", 7, {
            success: false,
        });
        return;
    }

    const stack: Array<[string, string]> = [[leftRoot, rightRoot]];
    let success = true;
    let failure = "";

    while (stack.length > 0) {
        const [rawU, rawV] = stack.pop() as [string, string];
        const u = deref(rawU);
        const v = deref(rawV);
        const labelU = registry.get(u)?.label ?? "?";
        const labelV = registry.get(v)?.label ?? "?";

        markPair(u, v, "comparing");
        yield snap(`Pair ${resolveTerm(u)} with ${resolveTerm(v)} after dereferencing.`, 1, {
            pair: `${resolveTerm(u)} = ${resolveTerm(v)}`,
            remaining: stack.length,
        });

        if (u === v) continue;

        if (isVariable(labelU) && isVariable(labelV) && labelU === labelV) {
            markPair(u, v, "sorted");
            yield snap(`${labelU} and ${labelV} are the same variable, so they agree.`, 2, {
                variable: labelU,
            });
            continue;
        }

        if (isVariable(labelU) || isVariable(labelV)) {
            const variable = isVariable(labelU) ? labelU : labelV;
            const variableNode = isVariable(labelU) ? u : v;
            const targetNode = isVariable(labelU) ? v : u;
            const found = occurs(variable, targetNode);
            markPair(variableNode, targetNode, found ? "error" : "pivot");
            yield snap(
                found
                    ? `Occurs check: ${variable} appears inside ${resolveTerm(targetNode)} – binding would create a cycle.`
                    : `Occurs check: ${variable} does not appear in ${resolveTerm(targetNode)} – binding is safe.`,
                3,
                { variable, occurs: found },
            );
            if (found) {
                failure = `${variable} occurs in ${resolveTerm(targetNode)}`;
                success = false;
                markPair(variableNode, targetNode, "error");
                yield snap(`Unification fails: ${failure}.`, 6, { failure, success: false });
                break;
            }
            subst.set(variable, targetNode);
            marks = new Map();
            marks.set(`node-${variableNode}`, "pivot");
            marks.set(`node-${targetNode}`, "sorted");
            yield snap(`Bind ${variable} → ${resolveTerm(targetNode)}.`, 4, {
                variable,
                target: resolveTerm(targetNode),
            });
            continue;
        }

        const childrenU = registry.get(u)?.children ?? [];
        const childrenV = registry.get(v)?.children ?? [];
        if (labelU === labelV && childrenU.length === childrenV.length) {
            markPair(u, v, "highlight");
            for (let index = childrenU.length - 1; index >= 0; index -= 1) {
                stack.push([childrenU[index] as string, childrenV[index] as string]);
            }
            yield snap(`${labelU} matches ${labelV}; push ${childrenU.length} child pair(s).`, 5, {
                symbol: labelU,
                children: childrenU.length,
            });
            continue;
        }

        failure = `${labelU} does not match ${labelV}`;
        success = false;
        markPair(u, v, "error");
        yield snap(`Unification fails: ${failure}.`, 6, { failure, success: false });
        break;
    }

    if (success) {
        marks = new Map();
        yield snap("No pair disagreed, so unification did not fail.", 6, { success: true });
    }

    const unified = success ? resolveTerm(leftRoot) : "";
    const finalMarks = new Map<string, EntityState>(
        [...registry.keys()].map((id) => [`node-${id}`, success ? "path" : "unvisited"]),
    );
    marks = finalMarks;
    yield snap(
        success
            ? `Done – the most general unifier gives ${unified}.`
            : `Done – the terms do not unify (${failure}).`,
        7,
        {
            success,
            unified,
            bindings: subst.size,
        },
    );
}

const module: AlgorithmModule = {
    id: "tree-unification",
    name: "First-Order Tree Unification",
    category: "tree",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { left: DEFAULT_LEFT, right: DEFAULT_RIGHT },
    visualType: "tree",
    run,
    pseudocode: [
        "push the pair (root of A, root of B)",
        "dereference each node through the current substitution",
        "if both sides are the same variable, they already agree",
        "if one side is a variable, run the occurs check",
        "if the variable does not occur in the other term, bind it",
        "if both sides are the same function symbol, push the child pairs",
        "if any pair disagrees, report that unification fails",
        "done: the accumulated substitution is the most general unifier",
    ],
    education: {
        intuition:
            "Unification is the tree version of solving equations by substitution. Whenever a variable meets a term, record that the variable stands for the term; whenever two compound terms meet, their symbols must match and their children must unify pairwise. The occurs check prevents a variable from being bound to a term that contains it, which would create an infinite term.",
        invariants: [
            "The substitution is acyclic because every binding passes the occurs check.",
            "Every processed pair is equal after applying the substitution recorded so far.",
            "Dereferencing follows bindings to a representative that is either a function node or an unbound variable.",
        ],
        correctness:
            "Each step preserves the property that all processed pairs are made equal by the current substitution: binding a variable to the other side equalizes that pair, and matching function symbols reduces equality of the parents to equality of their children. If the process ends with an empty stack, the substitution is a unifier. It is most general because every binding was forced by the structure of the two terms, so any other unifier must agree with it up to further instantiation. A mismatch or a failed occurs check means no unifier can exist, since both sides were irreducible.",
        complexityRationale:
            "Every pair pushed corresponds to a node pair, so there are O(n) pairs, but each dereference may walk a chain of bindings up to O(n) long and resolveTerm rebuilds terms for display. The work stack and substitution table are O(n).",
        uses: [
            "Type inference in Hindley-Milner compilers",
            "Logic programming and Prolog resolution",
            "Term rewriting and theorem provers",
            "Matching abstract syntax trees in program analysis",
        ],
        references: [
            "J. A. Robinson, A machine-oriented logic based on the resolution principle, J. ACM 12 (1965)",
            "F. Baader and T. Nipkow, Term Rewriting and All That, Cambridge University Press (1998)",
            "A. Martelli and U. Montanari, An efficient unification algorithm, ACM TOPLAS 4 (1982)",
        ],
        workedExample:
            "Unifying f(?x, g(?x), ?y) with f(?x, g(a), h(?x)) first pairs ?x with ?x, which already agrees. Then g with g pushes ?x against a, binding ?x = a. Finally ?y is bound to h(?x), which resolves to h(a). The most general unifier is ?x = a, ?y = h(a).",
    },
};

export default module;
