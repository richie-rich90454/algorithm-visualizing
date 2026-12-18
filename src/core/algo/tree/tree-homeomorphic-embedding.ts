/**
 * tree-homeomorphic-embedding.ts – Homeomorphic Tree Embedding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Decides whether a pattern tree P embeds in a target tree T with their roots
 * aligned. An embedding maps every node of P injectively to a node of T with
 * the same label, preserves the ancestor relation in both directions, and
 * sends different children of a pattern node into different branches of the
 * target. Equivalently, edges of P may map to paths of T, but mapped subtrees
 * may not overlap.
 *
 * The algorithm is a dynamic program over pairs of subtrees. For a pattern
 * node p and target node t with equal labels, each child of p gets the set of
 * descendants of t that can host it. A small backtracking search then tries to
 * pick pairwise incomparable hosts, one per child. The result is memoized, so
 * every pair is solved once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|P| · |T| · matching backtracking); polynomial in practice
 *   Space: O(|P| · |T|) for the memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pattern node being solved is YELLOW (comparing).
 *   - Same-label target nodes are PURPLE (highlight).
 *   - Target nodes that can host it are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Embedding is reflexive: a tree embeds in itself.
 *   - Embedding is transitive.
 *   - It underlies termination checks in term rewriting (Higman's lemma).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

type Parents = Record<string, string | null>;

interface TreeSpec {
    ids: string[];
    parentMap: Parents;
    labels: Record<string, string>;
}

const DEFAULT_PATTERN: TreeSpec = {
    ids: ["p0", "p1", "p2", "p3"],
    parentMap: { p0: null, p1: "p0", p2: "p1", p3: "p0" },
    labels: { p0: "f", p1: "g", p2: "a", p3: "h" },
};

const DEFAULT_TARGET: TreeSpec = {
    ids: ["t0", "t1", "t2", "t3", "t4", "t5", "t6"],
    parentMap: { t0: null, t1: "t0", t2: "t1", t3: "t2", t4: "t0", t5: "t4", t6: "t0" },
    labels: { t0: "f", t1: "g", t2: "a", t3: "b", t4: "h", t5: "c", t6: "d" },
};

function postOrder(ids: string[], children: Map<string, string[]>, roots: string[]): string[] {
    const order: string[] = [];
    const stack: Array<{ id: string; phase: number }> = roots
        .map((id) => ({ id, phase: 0 }))
        .reverse();
    while (stack.length > 0) {
        const top = stack[stack.length - 1] as { id: string; phase: number };
        const kids = children.get(top.id) ?? [];
        if (top.phase < kids.length) {
            const kid = kids[top.phase] as string;
            top.phase += 1;
            stack.push({ id: kid, phase: 0 });
        } else {
            stack.pop();
            order.push(top.id);
        }
    }
    return order;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pattern?: TreeSpec; target?: TreeSpec } | null) ?? {};
    const sanitize = (spec: TreeSpec): TreeSpec => {
        const parents = new Map<string, string | null>(
            spec.ids.map((id) => [id, spec.parentMap[id] ?? null]),
        );
        breakParentCycles(parents);
        return { ...spec, parentMap: Object.fromEntries(parents) };
    };
    const pattern = sanitize(task.pattern ?? DEFAULT_PATTERN);
    const target = sanitize(task.target ?? DEFAULT_TARGET);

    const build = (spec: TreeSpec): { children: Map<string, string[]>; roots: string[] } => {
        const children = new Map<string, string[]>(spec.ids.map((id) => [id, []]));
        const roots: string[] = [];
        for (const id of spec.ids) {
            const parent = spec.parentMap[id] ?? null;
            if (parent !== null && children.has(parent)) children.get(parent)?.push(id);
            else roots.push(id);
        }
        return { children, roots };
    };
    const patternInfo = build(pattern);
    const targetInfo = build(target);

    const patternOrder = postOrder(pattern.ids, patternInfo.children, patternInfo.roots);
    const targetOrder = postOrder(target.ids, targetInfo.children, targetInfo.roots);

    const descendants = new Map<string, string[]>();
    const collect = (node: string): string[] => {
        if (descendants.has(node)) return descendants.get(node) as string[];
        const result: string[] = [];
        for (const kid of targetInfo.children.get(node) ?? []) {
            result.push(kid, ...collect(kid));
        }
        descendants.set(node, result);
        return result;
    };
    for (const node of target.ids) collect(node);

    const isAncestor = (ancestor: string, node: string): boolean => {
        let cursor: string | null = target.parentMap[node] ?? null;
        while (cursor) {
            if (cursor === ancestor) return true;
            cursor = target.parentMap[cursor] ?? null;
        }
        return false;
    };

    const embeds = new Map<string, boolean>();
    const key = (p: string, t: string): string => `${p}|${t}`;

    // Visual entities for both trees.
    const prefixOf = (side: string, id: string): string => `${side}:${id}`;
    const buildVisual = (spec: TreeSpec, side: string) => {
        const prefixed = new Map<string, string | null>();
        for (const id of spec.ids) {
            const parent = spec.parentMap[id] ?? null;
            prefixed.set(prefixOf(side, id), parent === null ? null : prefixOf(side, parent));
        }
        const prefixedIds = spec.ids.map((id) => prefixOf(side, id));
        return {
            nodes: makeTreeNodes(prefixed, prefixedIds).map((node, index) => ({
                ...node,
                label: spec.labels[spec.ids[index] as string] ?? "?",
            })),
            edges: makeTreeEdges(prefixed, prefixedIds),
        };
    };
    const visualPattern = buildVisual(pattern, "P");
    const visualTarget = buildVisual(target, "T");
    const allNodes = [...visualPattern.nodes, ...visualTarget.nodes];
    const allEdges = [...visualPattern.edges, ...visualTarget.edges];

    let step = 0;
    const snap = (
        description: string,
        line: number,
        marks: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: allNodes.map((node) => ({ ...node, state: marks.get(node.id) ?? "unvisited" })),
        edges: allEdges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield snap("Compute post-orders of the pattern and the target.", 0, new Map(), {
        pattern: pattern.ids.length,
        target: target.ids.length,
    });

    if (pattern.ids.length === 0) {
        yield snap("Empty pattern embeds in every target.", 5, new Map(), { embeds: true });
        return;
    }

    for (const p of patternOrder) {
        const patternMarks = new Map<string, EntityState>([[`node-P:${p}`, "comparing"]]);
        yield snap(`Solve pattern node ${p} (${pattern.labels[p] ?? "?"}).`, 1, patternMarks, {
            pattern: p,
        });

        const sameLabel = target.ids.filter(
            (t) => (target.labels[t] ?? "?") === (pattern.labels[p] ?? "?"),
        );
        const labelMarks = new Map(patternMarks);
        for (const t of sameLabel) labelMarks.set(`node-T:${t}`, "highlight");
        yield snap(
            sameLabel.length > 0
                ? `Target nodes with the same label: [${sameLabel.join(", ")}].`
                : "No target node has the same label.",
            2,
            labelMarks,
            { sameLabel: sameLabel.length },
        );

        const pChildren = patternInfo.children.get(p) ?? [];
        for (const t of sameLabel) {
            let host = true;
            if (pChildren.length > 0) {
                const candidates = new Map<string, string[]>();
                for (const child of pChildren) {
                    candidates.set(
                        child,
                        descendants.get(t)?.filter((x) => embeds.get(key(child, x)) === true) ?? [],
                    );
                }
                const ordered = [...pChildren].sort((a, b) => {
                    const diff =
                        (candidates.get(a)?.length ?? 0) - (candidates.get(b)?.length ?? 0);
                    return diff !== 0 ? diff : a.localeCompare(b);
                });
                const used: string[] = [];
                const assign = (index: number): boolean => {
                    if (index === ordered.length) return true;
                    const child = ordered[index] as string;
                    for (const x of candidates.get(child) ?? []) {
                        if (used.some((u) => u === x || isAncestor(u, x) || isAncestor(x, u)))
                            continue;
                        used.push(x);
                        if (assign(index + 1)) return true;
                        used.pop();
                    }
                    return false;
                };
                host = assign(0);
            }
            embeds.set(key(p, t), host);
            const matchMarks = new Map(patternMarks);
            matchMarks.set(`node-T:${t}`, host ? "sorted" : "error");
            const counts = pChildren
                .map(
                    (child) =>
                        `${child}:${
                            (descendants.get(t) ?? []).filter(
                                (x) => embeds.get(key(child, x)) === true,
                            ).length
                        }`,
                )
                .join(", ");
            yield snap(
                host
                    ? `Target ${t} can host ${p}; child candidate counts ${counts}.`
                    : `Target ${t} cannot host ${p}; child candidate counts ${counts}.`,
                3,
                matchMarks,
                { pair: `${p}|${t}`, host },
            );
        }

        const hosts = target.ids.filter((t) => embeds.get(key(p, t)) === true);
        const hostMarks = new Map(patternMarks);
        for (const t of hosts) hostMarks.set(`node-T:${t}`, "sorted");
        yield snap(`Hosts for ${p}: [${hosts.join(", ")}].`, 4, hostMarks, {
            pattern: p,
            hosts: hosts.length,
        });
    }

    const patternRoot = patternInfo.roots[0] as string;
    const targetRoot = targetInfo.roots[0] as string;
    const result =
        patternRoot !== undefined && targetRoot !== undefined
            ? embeds.get(key(patternRoot, targetRoot)) === true
            : false;
    const finalMarks = new Map<string, EntityState>(
        [...pattern.ids.map((id) => `node-P:${id}`), ...target.ids.map((id) => `node-T:${id}`)].map(
            (id) => [id, result ? "path" : "unvisited"],
        ),
    );
    yield snap(
        result
            ? "Done – the pattern embeds in the target."
            : "Done – the pattern does not embed in the target.",
        5,
        finalMarks,
        { embeds: result },
    );
}

const module: AlgorithmModule = {
    id: "tree-homeomorphic-embedding",
    name: "Homeomorphic Tree Embedding",
    category: "tree",
    complexity: { time: "O(|P| · |T| · matching)", space: "O(|P| · |T|)" },
    defaultInput: { pattern: DEFAULT_PATTERN, target: DEFAULT_TARGET },
    visualType: "tree",
    run,
    pseudocode: [
        "compute post-orders of the pattern and the target",
        "take the next pattern node in post-order",
        "consider every target node with the same label",
        "match the pattern's children to distinct incomparable descendants",
        "record every target node that can host the pattern subtree",
        "done: the pattern embeds if its root can host it",
    ],
    education: {
        intuition:
            "A homeomorphic embedding asks whether a pattern can be found inside a target after contracting or stretching edges. Pattern nodes must land on target nodes with the same label, ancestors must stay ancestors, and two siblings cannot both be squeezed into the same branch. Solving small pattern subtrees first turns the question into a matching of child subtrees inside each candidate host.",
        invariants: [
            "A pair (p, t) is marked true only when their labels match and every child of p has a host below t.",
            "Hosts assigned to different children of p are pairwise incomparable.",
            "Post-order guarantees every child pair needed by (p, t) is already decided.",
        ],
        correctness:
            "If the procedure marks (p, t) true, the child assignments give an injective label-preserving map of p's subtree into t's subtree that keeps siblings in different branches, so it is a valid embedding. Conversely, any embedding of p into t restricts to embeddings of each child into pairwise incomparable descendants of t, which the backtracking search will find because it tries all assignments. Induction on the post-order therefore makes every memo entry exact, and the root entry answers the whole question.",
        complexityRationale:
            "There are |P| · |T| subtree pairs. For each pair the children are matched against descendant sets, and the backtracking is bounded by the number of ways to choose incomparable hosts; the memo table stores one bit per pair. For the small trees drawn here this is fast, and on bounded-degree trees the matching stays polynomial.",
        uses: [
            "Termination checks in term-rewriting and supercompilation",
            "Pattern matching in functional languages and proof assistants",
            "Detecting XML or JSON schema containment",
            "Teaching Higman's lemma and well-quasi-orders",
        ],
        references: [
            "G. Higman, Ordering by divisibility in abstract algebras, Proc. London Math. Soc. 2 (1952)",
            "J. B. Kruskal, Well-quasi-ordering, the tree theorem, and Vazsonyi's conjecture, Transactions of the AMS 95 (1960)",
            "F. Baader and T. Nipkow, Term Rewriting and All That, Cambridge University Press (1998)",
        ],
        workedExample:
            "Pattern f(g(a), h) embeds in target f(g(a(b)), h(c), d): the root f maps to the root, g maps to g, a maps to a, h maps to h, and the two pattern children land in different target branches. If the target had only one branch for both children, the embedding would fail.",
    },
};

export default module;
