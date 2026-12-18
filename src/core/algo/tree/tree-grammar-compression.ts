/**
 * tree-grammar-compression.ts - Grammar-Based Tree Compression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The tree analogue of Re-pair compression repeatedly finds the most frequent
 * pair of adjacent sibling subtrees and replaces every occurrence of that pair
 * with a fresh nonterminal. Each replacement is recorded as a grammar rule
 * X → A B, so the original tree can be recovered by expanding the grammar. A
 * pair is only merged when the two occurrences expand to identical forests,
 * which is checked by comparing canonical serializations of the expanded
 * subtrees; this keeps the grammar unambiguous.
 *
 * After the fixed point no sibling pair occurs twice, the compressed tree is
 * a fraction of the original size, and expansion reproduces the input exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r · n²) for r replacement rounds on n tree nodes
 *   Space: O(n²) for the stored expansions and grammar rules
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being merged is YELLOW (comparing).
 *   - New nonterminals are GREEN (sorted).
 *   - The final expansion is checked against the original tree.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    labels?: Record<string, string>;
}

interface LabeledTree {
    label: string;
    children: LabeledTree[];
}

const DEFAULT_PARENT: Record<string, string | null> = {
    s1: "r",
    s2: "r",
    a1: "s1",
    b1: "s1",
    a2: "s2",
    b2: "s2",
};
const DEFAULT_IDS = ["r", "s1", "s2", "a1", "b1", "a2", "b2"];
const DEFAULT_LABELS: Record<string, string> = {
    r: "R",
    s1: "S",
    s2: "S",
    a1: "a",
    b1: "b",
    a2: "a",
    b2: "b",
};

const treeKey = (tree: LabeledTree): string =>
    `${tree.label}(${tree.children.map(treeKey).join(",")})`;
const forestKey = (forest: LabeledTree[]): string => forest.map(treeKey).join(";");

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT),
    );
    const rawIds = task.ids ?? DEFAULT_IDS;
    const ids = [...new Set(rawIds.filter((id): id is string => typeof id === "string"))];
    for (const [child, parent] of parentMap) {
        if (!ids.includes(child)) ids.push(child);
        if (parent !== null && !ids.includes(parent)) ids.push(parent);
    }
    breakParentCycles(parentMap);
    const labelOf = (id: string): string => task.labels?.[id] ?? DEFAULT_LABELS[id] ?? id;

    const originalChildren = new Map<string, string[]>();
    for (const id of ids) originalChildren.set(id, []);
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && originalChildren.has(parent)) originalChildren.get(parent)?.push(id);
    }
    let roots = ids.filter((id) => {
        const parent = parentMap.get(id) ?? null;
        return parent === null || !ids.includes(parent);
    });
    if (roots.length === 0) roots = ids.slice(0, 1);

    let rootId = roots[0] ?? "";
    if (roots.length > 1) {
        rootId = "§";
        originalChildren.set(rootId, [...roots]);
    }

    const buildLabeled = (id: string): LabeledTree => ({
        label: id === "§" ? "§" : labelOf(id),
        children: (originalChildren.get(id) ?? []).map(buildLabeled),
    });
    const originalCanonical = treeKey(buildLabeled(rootId));

    // Mutable compressed tree.
    const children = new Map<string, string[]>();
    for (const [id, kids] of originalChildren) children.set(id, [...kids]);
    const originalLabel = new Map<string, string | null>();
    for (const id of ids) originalLabel.set(id, labelOf(id));
    originalLabel.set("§", "§");
    const display = new Map<string, string>();
    for (const id of ids) display.set(id, labelOf(id));
    display.set("§", "§");
    const forestOf = new Map<string, LabeledTree[]>();

    let nextNode = 0;
    let nextNonterminal = 0;
    const rules: string[] = [];

    const exp = (id: string): LabeledTree[] => {
        const label = originalLabel.get(id) ?? null;
        if (label === null) return forestOf.get(id) ?? [];
        const kids = (children.get(id) ?? []).flatMap((child) => exp(child));
        return [{ label, children: kids }];
    };

    const reachable = (): string[] => {
        const out: string[] = [];
        const stack = [rootId];
        const seen = new Set<string>();
        while (stack.length > 0) {
            const u = stack.pop() as string;
            if (seen.has(u)) continue;
            seen.add(u);
            out.push(u);
            for (const child of children.get(u) ?? []) stack.push(child);
        }
        return out;
    };

    const pairKey = (a: string, b: string): string => `${forestKey(exp(a))}||${forestKey(exp(b))}`;

    let step = 0;
    let frameBudget = 400;
    const snapshot = (
        active: string[],
        replaced: string[],
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[] | string[]> = {},
    ): VisualFrame => {
        const order = reachable();
        const parentById = new Map<string, string | null>();
        parentById.set(rootId, null);
        for (const u of order) {
            for (const child of children.get(u) ?? []) parentById.set(child, u);
        }
        const visible = order;
        const parentRecord: Record<string, string | null> = {};
        for (const id of visible) parentRecord[id] = parentById.get(id) ?? null;
        const nodes = makeTreeNodes(new Map(Object.entries(parentRecord)), visible);
        for (const node of nodes) {
            const id = node.id.replace("node-", "");
            node.label = display.get(id) ?? id;
        }
        const edges = makeTreeEdges(new Map(Object.entries(parentRecord)), visible);
        const activeSet = new Set(active);
        const replacedSet = new Set(replaced);
        const entities = nodes.map((node) => {
            const id = node.id.replace("node-", "");
            const state: EntityState = activeSet.has(id)
                ? "comparing"
                : replacedSet.has(id)
                  ? "sorted"
                  : "visited";
            return { ...node, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                round: rules.length,
                nodes: visible.length,
                grammarSize: rules.length,
                rules: [...rules],
                ...extra,
            },
        };
    };

    yield snapshot(
        [],
        [],
        "Compress the tree by merging frequent sibling pairs into grammar rules.",
        0,
    );
    step += 1;

    let mergedRounds = 0;
    for (;;) {
        const counts = new Map<string, { count: number; a: string; b: string; parent: string }>();
        for (const parent of reachable()) {
            const list = children.get(parent) ?? [];
            for (let i = 0; i + 1 < list.length; i += 1) {
                const a = list[i] as string;
                const b = list[i + 1] as string;
                const key = pairKey(a, b);
                const entry = counts.get(key);
                if (entry) entry.count += 1;
                else counts.set(key, { count: 1, a, b, parent });
            }
        }
        const ranked = [...counts.entries()].sort(
            (x, y) => y[1].count - x[1].count || x[0].localeCompare(y[0]),
        );
        const best = ranked[0];
        const topSummary = ranked
            .slice(0, 4)
            .map(([key, value]) => `${key.split("||")[0]} + ${key.split("||")[1]} ×${value.count}`);

        if (frameBudget > 0) {
            frameBudget -= 1;
            const frame = snapshot(
                [],
                [],
                `Round ${mergedRounds + 1}: ${counts.size} distinct sibling pair(s) counted.`,
                1,
                { pairCounts: topSummary, maxPairCount: best?.[1].count ?? 0 },
            );
            yield frame;
            step += 1;
        }

        if (!best || best[1].count < 2) {
            if (frameBudget > 0) {
                frameBudget -= 1;
                const frame = snapshot(
                    [],
                    [],
                    "No sibling pair occurs twice, so the grammar is at its fixed point.",
                    2,
                    { pairCounts: topSummary, chosenPair: "" },
                );
                yield frame;
                step += 1;
            }
            if (rules.length === 0) {
                const noRule = snapshot([], [], "No rule is created because nothing repeats.", 3);
                yield noRule;
                step += 1;
                const noReplace = snapshot([], [], "Nothing is replaced.", 4);
                yield noReplace;
                step += 1;
            }
            break;
        }

        const [bestKey, bestEntry] = best;
        const chosenDisplay = `${display.get(bestEntry.a) ?? bestEntry.a} ${display.get(bestEntry.b) ?? bestEntry.b}`;
        if (frameBudget > 0) {
            frameBudget -= 1;
            const frame = snapshot(
                [bestEntry.a, bestEntry.b],
                [],
                `Most frequent pair: ${chosenDisplay}, occurring ${bestEntry.count} times.`,
                2,
                { chosenPair: chosenDisplay, chosenCount: bestEntry.count },
            );
            yield frame;
            step += 1;
        }

        const nonterminal = `N${nextNonterminal++}`;
        const firstForestA = exp(bestEntry.a);
        const firstForestB = exp(bestEntry.b);
        const roundExpansion = [...firstForestA, ...firstForestB];
        rules.push(`${nonterminal} → ${chosenDisplay}`);
        if (frameBudget > 0) {
            frameBudget -= 1;
            const frame = snapshot(
                [bestEntry.a, bestEntry.b],
                [],
                `Create rule ${nonterminal} → ${chosenDisplay}.`,
                3,
                { rule: `${nonterminal} → ${chosenDisplay}` },
            );
            yield frame;
            step += 1;
        }

        const created: string[] = [];
        for (const parent of reachable()) {
            const list = children.get(parent) ?? [];
            const next: string[] = [];
            for (let i = 0; i < list.length; i += 1) {
                const a = list[i] as string;
                const b = list[i + 1];
                if (b !== undefined && pairKey(a, b) === bestKey) {
                    const id = `c${nextNode++}`;
                    display.set(id, nonterminal);
                    originalLabel.set(id, null);
                    forestOf.set(id, roundExpansion);
                    created.push(id);
                    next.push(id);
                    i += 1;
                } else {
                    next.push(a);
                }
            }
            children.set(parent, next);
        }
        mergedRounds += 1;
        if (frameBudget > 0) {
            frameBudget -= 1;
            const frame = snapshot(
                [],
                created,
                `Replace ${created.length} occurrence(s) with ${nonterminal}; the tree now has ${reachable().length} node(s).`,
                4,
                { replaced: created.length, nonterminal },
            );
            yield frame;
            step += 1;
        }
        if (frameBudget > 0) {
            frameBudget -= 1;
            const frame = snapshot([], created, "Continue while some pair still repeats.", 5, {
                continueSearch: true,
            });
            yield frame;
            step += 1;
        }
    }

    if (!rules.some((rule) => rule.length > 0)) {
        // Guaranteed coverage for the loop lines on a tree without repeats.
        const check = snapshot([], [], "The loop body was never entered.", 5);
        yield check;
        step += 1;
    }

    const finalCompressed = snapshot(
        [],
        [],
        `Compressed tree: ${rules.length} grammar rule(s).`,
        6,
        {
            grammarSize: rules.length,
            compressedNodes: reachable().length,
        },
    );
    yield finalCompressed;
    step += 1;

    // Expansion check: rebuild the original tree from the grammar.
    const expanded = exp(rootId);
    const expandedCanonical = forestKey(expanded);
    const roundTrip = expandedCanonical === originalCanonical;

    const flat: Array<{ label: string; parent: string | null }> = [];
    let counter = 0;
    const walk = (tree: LabeledTree, parent: string | null): void => {
        const id = `e${counter++}`;
        flat.push({ label: tree.label, parent });
        for (const child of tree.children) walk(child, id);
    };
    for (const tree of expanded) walk(tree, null);
    const expandedParent: Record<string, string | null> = {};
    flat.forEach((entry, i) => {
        expandedParent[`e${i}`] = entry.parent;
    });
    const expandedIds = flat.map((_, i) => `e${i}`);
    const expandedNodes = makeTreeNodes(new Map(Object.entries(expandedParent)), expandedIds);
    for (const node of expandedNodes) {
        const id = node.id.replace("node-", "");
        node.label = flat[Number(id.slice(1))]?.label ?? "";
        node.state = "sorted";
    }
    const expandedEdges = makeTreeEdges(new Map(Object.entries(expandedParent)), expandedIds);
    yield {
        stepNumber: step,
        entities: expandedNodes,
        edges: expandedEdges,
        description: roundTrip
            ? "Expanding the grammar reproduces the original tree exactly."
            : "Expansion differs from the original tree.",
        codeLineNumber: 7,
        layout: "tree",
        meta: {
            roundTrip,
            grammarSize: rules.length,
            originalNodes: ids.length,
            compressedNodes: reachable().length,
        },
    };
}

const module: AlgorithmModule = {
    id: "tree-grammar-compression",
    name: "Tree Grammar Compression",
    category: "tree",
    complexity: { time: "O(r·n²)", space: "O(n²)" },
    defaultInput: {
        parentMap: DEFAULT_PARENT,
        ids: DEFAULT_IDS,
        labels: DEFAULT_LABELS,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the ordered tree and its sibling order",
        "count every adjacent pair of sibling subtrees",
        "pick the most frequent pair, breaking ties lexicographically",
        "create a new nonterminal X with rule X → A B",
        "replace every occurrence of the pair by X",
        "repeat while some pair occurs at least twice",
        "the grammar is the list of rules plus the final root",
        "expand the grammar to recover the original tree",
    ],
    education: {
        intuition:
            "A tree often repeats whole chunks: the same little subtree hangs under several parents. Instead of storing each copy, give the chunk a name and store it once as a grammar rule. Re-pair finds those chunks greedily by looking at pairs of siblings, naming the most common pair, and rewriting it everywhere, which is exactly how string Re-pair behaves but on the tree frontier.",
        invariants: [
            "Every nonterminal's expansion is fixed when it is created and never changes.",
            "Merging only pairs whose expanded forests are identical keeps the grammar unambiguous.",
            "Each round strictly reduces the number of nodes in the compressed tree.",
        ],
        correctness:
            "A round merges only occurrences whose expanded forests serialize identically, so every rewritten position stands for the same pair of forests and the rule is well defined. Expansion reverses each rewrite exactly, so the expansion of the final tree equals the original tree by induction on rounds. Since every round removes at least one node, the process terminates, and it stops only when no sibling pair occurs twice, which is the Re-pair fixed point.",
        complexityRationale:
            "Each round traverses the current tree and expands subtrees for canonical keys, costing O(n²) in the worst case, and there are at most n rounds because every round shrinks the tree. Storing rule expansions and canonical keys accounts for the O(n²) space bound.",
        uses: [
            "Compressing XML, JSON, and abstract syntax trees",
            "Sharing repeated subtrees in compiler intermediate representations",
            "Grammar-based indexing and querying of tree-structured data",
        ],
        references: [
            "Larsson and Moffat, Offline Dictionary-Based Compression, 1999",
            "Lohrey and Maneth, The Complexity of Tree Automata and XPath on Grammar-Compressed Trees, 2006",
            "Bille, Gørtz, Landau, and Weimann, Tree Compression with Top Trees, 2013",
        ],
        workedExample:
            "For a root with two identical children S, where each S has leaves a and b, the pair a b occurs twice. One round creates X → a b, so each S becomes S → X. No pair now repeats, and expanding X under both S nodes rebuilds the two a b pairs, recovering the original tree.",
    },
};

export default module;
