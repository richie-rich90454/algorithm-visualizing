/**
 * tree-anti-unification.ts – Least General Generalization of Two Term Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Anti-unification is the dual of unification: instead of making two terms
 * equal, it finds the most specific term that generalizes both. Nodes are
 * compared top-down:
 *
 *   - if both have the same label and arity, keep the label and recurse,
 *   - otherwise replace the differing subtrees by a variable,
 *   - the same pair of subtrees always receives the same variable.
 *
 * The last rule is what makes the result *least* general rather than merely a
 * common generalization. The output is a term whose instances include both
 * inputs, with no unnecessary variables.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · m) – each node pair is visited once per matching recursion
 *   Space: O(n + m) – pair memo, generalization tree, and work stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being generalized is YELLOW (comparing).
 *   - Matching symbols are PURPLE (highlight).
 *   - New or reused variables are ORANGE (pivot); the new generalization node
 *     is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - lgg(t, t) = t.
 *   - Every common generalization of t1 and t2 is an instance of lgg(t1, t2).
 *   - Repeated disagreeing pairs share one variable.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

type Parents = Record<string, string | null>;

interface TermInput {
    ids?: string[];
    parentMap?: Parents;
    labels?: Record<string, string>;
}

const DEFAULT_LEFT: TermInput = {
    ids: ["l0", "l1", "l2", "l3", "l4", "l5", "l6"],
    parentMap: { l0: null, l1: "l0", l2: "l0", l3: "l0", l4: "l1", l5: "l2", l6: "l3" },
    labels: { l0: "f", l1: "g", l2: "h", l3: "g", l4: "a", l5: "b", l6: "a" },
};

const DEFAULT_RIGHT: TermInput = {
    ids: ["r0", "r1", "r2", "r3", "r4", "r5", "r6"],
    parentMap: { r0: null, r1: "r0", r2: "r0", r3: "r0", r4: "r1", r5: "r2", r6: "r3" },
    labels: { r0: "f", r1: "g", r2: "h", r3: "g", r4: "c", r5: "b", r6: "c" },
};

const isVariable = (label: string): boolean => label.startsWith("?");

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { left?: TermInput; right?: TermInput } | null) ?? {};
    const left = task.left ?? DEFAULT_LEFT;
    const right = task.right ?? DEFAULT_RIGHT;

    interface Entry {
        label: string;
        children: string[];
    }
    const registry = new Map<string, Entry>();
    const sides: Array<{ prefix: string; data: TermInput }> = [
        { prefix: "L:", data: left },
        { prefix: "R:", data: right },
    ];
    for (const { prefix, data } of sides) {
        const ids = data.ids ?? [];
        for (const id of ids) {
            registry.set(`${prefix}${id}`, { label: data.labels?.[id] ?? "?", children: [] });
        }
        const parents = new Map<string, string | null>(
            ids.map((id) => [id, data.parentMap?.[id] ?? null]),
        );
        breakParentCycles(parents);
        for (const id of ids) {
            const parent = parents.get(id) ?? null;
            if (parent !== null)
                registry.get(`${prefix}${parent}`)?.children.push(`${prefix}${id}`);
        }
    }

    const leftRoot = `L:${left.ids?.[0] ?? ""}`;
    const rightRoot = `R:${right.ids?.[0] ?? ""}`;

    // Generalization tree state, built incrementally.
    const gParent = new Map<string, string | null>();
    const gChildren = new Map<string, string[]>();
    const gLabel = new Map<string, string>();
    const gIds: string[] = [];
    let gCounter = 0;
    const createG = (label: string, parent: string | null): string => {
        const id = `g${gCounter}`;
        gCounter += 1;
        gIds.push(id);
        gParent.set(id, parent);
        gChildren.set(id, []);
        gLabel.set(id, label);
        if (parent !== null) gChildren.get(parent)?.push(id);
        return id;
    };
    const resolveG = (id: string): string => {
        const label = gLabel.get(id) ?? "?";
        const kids = gChildren.get(id) ?? [];
        if (isVariable(label) || kids.length === 0) return label;
        return `${label}(${kids.map((child) => resolveG(child)).join(",")})`;
    };

    const canonicalTerm = (node: string): string => {
        const entry = registry.get(node);
        const label = entry?.label ?? "?";
        const kids = entry?.children ?? [];
        if (kids.length === 0) return label;
        return `${label}(${kids.map((child) => canonicalTerm(child)).join(",")})`;
    };

    const memo = new Map<string, string>();
    let variableCounter = 0;

    let step = 0;
    let marks = new Map<string, EntityState>();
    const leftIds = left.ids ?? [];
    const rightIds = right.ids ?? [];
    const leftParents = new Map<string, string | null>(
        leftIds.map((id) => {
            const parent = left.parentMap?.[id] ?? null;
            return [`L:${id}`, parent === null ? null : `L:${parent}`];
        }),
    );
    const rightParents = new Map<string, string | null>(
        rightIds.map((id) => {
            const parent = right.parentMap?.[id] ?? null;
            return [`R:${id}`, parent === null ? null : `R:${parent}`];
        }),
    );
    const leftPrefixed = leftIds.map((id) => `L:${id}`);
    const rightPrefixed = rightIds.map((id) => `R:${id}`);
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const lNodes = makeTreeNodes(leftParents, leftPrefixed).map((node) => ({
            ...node,
            label: left.labels?.[node.id.slice("node-L:".length)] ?? "?",
        }));
        const rNodes = makeTreeNodes(rightParents, rightPrefixed).map((node) => ({
            ...node,
            label: right.labels?.[node.id.slice("node-R:".length)] ?? "?",
        }));
        const gNodes = makeTreeNodes(gParent, gIds).map((node) => ({
            ...node,
            label: gLabel.get(node.id.slice("node-".length)) ?? "?",
        }));
        const lEdges = makeTreeEdges(leftParents, leftPrefixed);
        const rEdges = makeTreeEdges(rightParents, rightPrefixed);
        const gEdges = makeTreeEdges(gParent, gIds);
        return {
            stepNumber: step++,
            entities: [...lNodes, ...rNodes, ...gNodes].map((node) => ({
                ...node,
                state: marks.get(node.id) ?? "unvisited",
            })),
            edges: [...lEdges, ...rEdges, ...gEdges].map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { generalization: gIds.length > 0 ? resolveG(gIds[0] as string) : "", ...meta },
        };
    };

    marks = new Map();
    yield snap("Start with the pair of term roots.", 0, { pairs: 1 });

    if (!registry.has(leftRoot) || !registry.has(rightRoot)) {
        yield snap("One of the terms is empty – nothing to generalize.", 6, { variables: 0 });
        return;
    }

    function* lgg(
        u: string,
        v: string,
        parentG: string | null,
    ): Generator<VisualFrame, string, unknown> {
        const labelU = registry.get(u)?.label ?? "?";
        const labelV = registry.get(v)?.label ?? "?";
        const kidsU = registry.get(u)?.children ?? [];
        const kidsV = registry.get(v)?.children ?? [];

        marks = new Map([
            [`node-${u}`, "comparing"],
            [`node-${v}`, "comparing"],
        ]);
        yield snap(`Generalize ${canonicalTerm(u)} with ${canonicalTerm(v)}.`, 1, {
            pair: `${u}|${v}`,
        });

        if (labelU === labelV && kidsU.length === kidsV.length) {
            marks = new Map([
                [`node-${u}`, "highlight"],
                [`node-${v}`, "highlight"],
            ]);
            yield snap(`Both sides are ${labelU} with arity ${kidsU.length}, so keep it.`, 2, {
                symbol: labelU,
            });
            const gid = createG(labelU, parentG);
            marks = new Map([[`node-${gid}`, "sorted"]]);
            yield snap(`Attach ${labelU} to the generalization tree.`, 5, { node: gid });
            if (kidsU.length > 0) {
                yield snap(`Recurse into the ${kidsU.length} child pair(s).`, 4, {
                    children: kidsU.length,
                });
                for (let index = 0; index < kidsU.length; index += 1) {
                    yield* lgg(kidsU[index] as string, kidsV[index] as string, gid);
                }
            }
            return gid;
        }

        const keyParts = [canonicalTerm(u), canonicalTerm(v)].sort();
        const pairKey = keyParts.join(" || ");
        let name = memo.get(pairKey);
        const reused = name !== undefined;
        if (name === undefined) {
            name = `?v${variableCounter}`;
            variableCounter += 1;
            memo.set(pairKey, name);
        }
        marks = new Map([
            [`node-${u}`, "pivot"],
            [`node-${v}`, "pivot"],
        ]);
        yield snap(
            reused
                ? `This pair was seen before, so reuse ${name}.`
                : `The heads differ, so create a fresh variable ${name}.`,
            3,
            { variable: name, reused },
        );
        const gid = createG(name, parentG);
        marks = new Map([[`node-${gid}`, "sorted"]]);
        yield snap(`Attach ${name} to the generalization tree.`, 5, { node: gid });
        return gid;
    }

    const rootG = yield* lgg(leftRoot, rightRoot, null);
    const generalization = resolveG(rootG);
    const finalMarks = new Map<string, EntityState>();
    for (const id of [...registry.keys()]) finalMarks.set(`node-${id}`, "path");
    for (const id of gIds) finalMarks.set(`node-${id}`, "path");
    marks = finalMarks;
    yield snap(`Done – the least general generalization is ${generalization}.`, 6, {
        variables: variableCounter,
    });
}

const module: AlgorithmModule = {
    id: "tree-anti-unification",
    name: "Tree Anti-Unification",
    category: "tree",
    complexity: { time: "O(n · m)", space: "O(n + m)" },
    defaultInput: { left: DEFAULT_LEFT, right: DEFAULT_RIGHT },
    visualType: "tree",
    run,
    pseudocode: [
        "start with the pair of term roots",
        "take the next pair of nodes",
        "if labels and arities agree, keep the symbol",
        "otherwise make a variable, reusing one for a repeated pair",
        "recurse on the children of a matching symbol",
        "attach the result to the generalization tree",
        "done: the generalization is the least general one",
    ],
    education: {
        intuition:
            "Anti-unification asks what two trees have in common. Where they agree on a symbol and arity, that symbol survives and the children are compared. Where they disagree, the whole differing subtrees collapse to a variable. If the same disagreement appears twice, both copies must use the same variable, otherwise the result would be more general than necessary.",
        invariants: [
            "Every node of the generalization tree is either a shared symbol or a variable.",
            "Each variable stands for one canonical pair of subtrees, and that pair always maps to that variable.",
            "Instantiating the variables recovers both input terms.",
        ],
        correctness:
            "The construction generalizes both inputs: matching symbols are replaced by themselves with generalized children, and differing subtrees are replaced by variables that can be instantiated to either side. It is least general because any common generalization must identify every position where the inputs differ with a variable, and positions with identical pairs of subtrees can share a variable without losing generality; the memo assigns exactly that. An induction on the recursion shows every common generalization is an instance of the result.",
        complexityRationale:
            "The recursion visits a pair of nodes at most once for each matching path, and the memo table stores one entry per distinct disagreeing subtree pair. The generalization tree has at most as many nodes as the smaller input, and the work stack is linear, giving the stated bounds for the small trees displayed.",
        uses: [
            "Program synthesis and patch generalization",
            "Test-case generation from similar inputs",
            "Learning from structured examples in inductive logic programming",
            "Refactoring repeated code patterns into a common template",
        ],
        references: [
            "G. D. Plotkin, A note on inductive generalization, Machine Intelligence 5 (1970)",
            "J. C. Reynolds, Transformational systems and the algebraic structure of atomic formulas, Machine Intelligence 5 (1970)",
            "F. Baader and T. Nipkow, Term Rewriting and All That, Cambridge University Press (1998)",
        ],
        workedExample:
            "Generalizing f(g(a), h(b), g(a)) with f(g(c), h(b), g(c)) keeps f, g, and h. The pair (a, c) appears twice and becomes one variable ?v0, while (b, b) stays b. The result is f(g(?v0), h(b), g(?v0)).",
    },
};

export default module;
