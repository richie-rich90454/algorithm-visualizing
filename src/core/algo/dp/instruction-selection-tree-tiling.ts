/**
 * instruction-selection-tree-tiling.ts - Instruction selection by tree tiling.
 *
 * A compiler can cover an expression tree with machine instructions, where
 * each instruction is a tree pattern with a cost. The cheapest cover is a
 * classic dynamic program:
 *
 *   cost(v) = min over rules R matching at v of
 *             R.cost + sum of cost(child) for children R leaves uncovered
 *
 * A wildcard in a rule matches any subtree but does not cover it, so that
 * subtree is tiled separately. Concrete pattern children are covered by the
 * rule at no extra cost. Processing nodes bottom-up makes every child cost
 * final before its parent uses it.
 *
 * Time O(nodes * rules * pattern size), space O(nodes) for costs and choices.
 */
import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "../tree/tree-util";

interface TreeSpec {
    kind: string;
    children?: TreeSpec[];
}

interface TreeNode {
    id: string;
    kind: string;
    children: TreeNode[];
}

interface Pattern {
    kind: string;
    children?: Pattern[];
}

interface Rule {
    name: string;
    cost: number;
    pattern: Pattern;
}

type Input = { tree?: TreeSpec; rules?: Rule[] };

const defaultTree: TreeSpec = {
    kind: "mul",
    children: [
        { kind: "add", children: [{ kind: "leaf" }, { kind: "leaf" }] },
        { kind: "add", children: [{ kind: "leaf" }, { kind: "leaf" }] },
    ],
};

const defaultRules: Rule[] = [
    { name: "LOAD", cost: 1, pattern: { kind: "leaf" } },
    {
        name: "ADD2",
        cost: 1,
        pattern: { kind: "add", children: [{ kind: "leaf" }, { kind: "leaf" }] },
    },
    {
        name: "ADD",
        cost: 2,
        pattern: { kind: "add", children: [{ kind: "any" }, { kind: "any" }] },
    },
    {
        name: "MUL",
        cost: 2,
        pattern: { kind: "mul", children: [{ kind: "any" }, { kind: "any" }] },
    },
    {
        name: "MUL_ADD",
        cost: 3,
        pattern: {
            kind: "mul",
            children: [
                { kind: "add", children: [{ kind: "leaf" }, { kind: "leaf" }] },
                { kind: "add", children: [{ kind: "leaf" }, { kind: "leaf" }] },
            ],
        },
    },
];

function matches(pattern: Pattern, node: TreeNode): boolean {
    if (pattern.kind === "any") return true;
    if (pattern.kind !== node.kind) return false;
    const pc = pattern.children ?? [];
    if (pc.length !== node.children.length) return false;
    return pc.every((p, i) => {
        const child = node.children[i];
        return child ? matches(p, child) : false;
    });
}

function markCovered(pattern: Pattern, node: TreeNode, covered: Set<string>): void {
    if (pattern.kind === "any") return;
    covered.add(node.id);
    const pc = pattern.children ?? [];
    node.children.forEach((child, i) => {
        const p = pc[i];
        if (p) markCovered(p, child, covered);
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const treeSpec = task.tree ?? defaultTree;
    const rules = (task.rules ?? defaultRules).slice(0, 200);

    const flat: TreeNode[] = [];
    const ids: string[] = [];
    const parentMap: Record<string, string | null> = {};
    const build = (spec: TreeSpec, parentId: string | null): TreeNode => {
        const id = `n${flat.length}`;
        const node: TreeNode = { id, kind: spec.kind, children: [] };
        flat.push(node);
        ids.push(id);
        parentMap[id] = parentId;
        node.children =
            flat.length >= 400 ? [] : (spec.children ?? []).map((child) => build(child, id));
        return node;
    };
    const root = build(treeSpec, null);

    const parentTree = new Map<string, string | null>(Object.entries(parentMap));
    const treeNodes = makeTreeNodes(parentTree, ids);
    const treeEdges = makeTreeEdges(parentTree, ids);
    for (const entity of treeNodes) {
        const source = flat.find((n) => `node-${n.id}` === entity.id);
        if (source) entity.label = `${source.id}:${source.kind}`;
    }

    const postorder: TreeNode[] = [];
    const visit = (node: TreeNode): void => {
        for (const child of node.children) visit(child);
        postorder.push(node);
    };
    visit(root);

    const cost = new Map<string, number>();
    const choice = new Map<string, Rule>();
    let step = 0;
    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: treeNodes.map((e): VisualEntity => ({ ...e, metadata: { ...e.metadata } })),
        edges: treeEdges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: { ...meta },
    });

    yield snapshot(0, `Tiling an expression tree with ${rules.length} instruction rules.`, {
        rules: rules.length,
    });
    yield snapshot(1, "Bottom-up order: every subtree is tiled before its parent.", {
        nodes: postorder.length,
    });

    for (const node of postorder) {
        const entity = treeNodes.find((e) => e.id === `node-${node.id}`);
        if (entity) entity.state = "comparing";
        yield snapshot(2, `${node.id} (${node.kind}): try each rule whose root matches.`, {
            node: node.id,
        });

        let best = Number.POSITIVE_INFINITY;
        let bestRule: Rule | undefined;
        for (const rule of rules) {
            if (!matches(rule.pattern, node)) continue;
            const pc = rule.pattern.children ?? [];
            let candidate = rule.cost;
            const openChildren: string[] = [];
            node.children.forEach((child, i) => {
                if (pc[i]?.kind === "any") {
                    candidate += cost.get(child.id) ?? Number.POSITIVE_INFINITY;
                    openChildren.push(child.id);
                }
            });
            if (openChildren.length === 0) {
                yield snapshot(
                    3,
                    `${rule.name} covers ${node.id} and its pattern children for ${candidate}.`,
                    {
                        node: node.id,
                        rule: rule.name,
                        cost: candidate,
                    },
                );
            } else {
                yield snapshot(
                    4,
                    `${rule.name} leaves ${openChildren.join(", ")} open: ${rule.cost} + subtree costs = ${candidate}.`,
                    { node: node.id, rule: rule.name, cost: candidate },
                );
            }
            if (candidate < best) {
                best = candidate;
                bestRule = rule;
            }
        }

        cost.set(node.id, best);
        if (bestRule) choice.set(node.id, bestRule);
        if (entity) {
            entity.state = "visited";
            entity.label = `${node.id}:${Number.isFinite(best) ? best : "inf"}`;
        }
        yield snapshot(
            5,
            `${node.id}: keep the cheapest covering rule ${bestRule?.name ?? "none"} at cost ${best}.`,
            {
                node: node.id,
                best: Number.isFinite(best) ? best : -1,
            },
        );
    }

    const covered = new Set<string>();
    const walk = (node: TreeNode): void => {
        const rule = choice.get(node.id);
        if (!rule) return;
        markCovered(rule.pattern, node, covered);
        const pc = rule.pattern.children ?? [];
        node.children.forEach((child, i) => {
            if (!pc[i] || pc[i]?.kind === "any") walk(child);
        });
    };
    walk(root);
    for (const entity of treeNodes) entity.state = "sorted";

    const total = cost.get(root.id) ?? Number.POSITIVE_INFINITY;
    yield snapshot(
        6,
        `Minimum tiling cost is ${total}; the chosen rules cover ${covered.size} of ${flat.length} nodes.`,
        {
            cost: Number.isFinite(total) ? total : -1,
            covered: covered.size,
        },
    );
}

const module: AlgorithmModule = {
    id: "instruction-selection-tree-tiling",
    name: "Instruction Selection (Tree Tiling DP)",
    category: "dynamic-programming",
    complexity: { time: "O(nodes · rules)", space: "O(nodes)" },
    defaultInput: { tree: defaultTree, rules: defaultRules },
    visualType: "tree",
    run,
    pseudocode: [
        "set up the expression tree and the tiling rules with their instruction costs",
        "process nodes bottom-up so every subtree cost is known",
        "for the current node, try each rule whose root pattern matches",
        "a matched rule covers the node and the children its pattern names",
        "add the rule cost to the best tiling of every uncovered child",
        "keep the cheapest candidate and remember its rule",
        "report the minimum-cost tiling of the root",
    ],
    education: {
        intuition:
            "Instruction selection asks how to cover an expression tree with machine instructions, each a small tree pattern with a cost. At any node, a rule can cover the node plus some of its children; children matched by a wildcard are left for their own tiling. Because a subtree's cheapest tiling never depends on what happens above it, costs can be computed bottom-up and reused. This is the classic Aho-Johnson-Ullman tree tiling dynamic program.",
        invariants: [
            "cost[v] is the minimum cost to tile the subtree rooted at v.",
            "A rule only applies when its root pattern matches v.",
            "Concrete pattern children are covered by the rule; wildcard children are tiled separately.",
            "Post-order guarantees every child cost is final before v is processed.",
        ],
        correctness:
            "Every valid tiling of the subtree at v uses exactly one rule at v, followed by independent tilings of the children that rule leaves uncovered. The DP tries all such rules and adds the optimal child costs, so it considers every tiling and takes the minimum. Induction over the post-order proves cost[v] is optimal, and the stored choices reconstruct a tiling of that cost.",
        complexityRationale:
            "Each node tries every rule once. Matching a rule of pattern size p costs O(p), and the uncovered-child sum is O(children). With n nodes, r rules, and pattern size bounded by p, time is O(n * r * p) and space is O(n) for costs and chosen rules.",
        uses: [
            "Instruction selection in optimizing compilers",
            "Code generation for expression trees on register machines",
            "Cost-based covering problems on trees",
        ],
        references: [
            "Aho, Johnson, and Ullman, Code generation for expressions with common subexpressions, Journal of the ACM, 1977",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, Chapter 8",
        ],
        workedExample:
            "For (a + b) * (c + d) with LOAD cost 1, ADD2 (two leaves) cost 1, ADD cost 2, MUL cost 2, and MUL_ADD (both sums of leaves) cost 3: each add costs 1 via ADD2, so MUL would cost 2 + 1 + 1 = 4, while MUL_ADD covers the whole tree for 3. The DP reports 3.",
    },
};

export default module;
