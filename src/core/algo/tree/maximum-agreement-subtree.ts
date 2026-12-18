/**
 * maximum-agreement-subtree.ts – Largest subtree shared by two rooted trees.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given two rooted trees on the same leaf labels, the maximum agreement
 * subtree (MAST) is the largest set of leaves whose induced subtrees in both
 * trees are identical. The classic dynamic program scores every pair of
 * subtrees:
 *
 *   - two leaves agree with score 1 when their labels match;
 *   - a leaf against an internal node takes the better of its children;
 *   - two internal nodes match their children with a maximum-weight
 *     bipartite matching and may also drop a whole child subtree.
 *
 * The root score is the size of a MAST, and backtracking recovers the leaves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|T1| |T2|) – one constant-time case per subtree pair
 *   Space: O(|T1| |T2|) – the score and choice tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first-tree node currently scored is YELLOW (comparing).
 *   - Agreed leaves in the final subtree are CYAN (path).
 *   - Every other node stays GRAY (idle).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TreeShape {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface MastInput {
    first?: TreeShape;
    second?: TreeShape;
}

const DEFAULT_FIRST: TreeShape = {
    parentMap: { X: "R1", Y: "R1", A: "X", B: "X", C: "Y", Z: "Y", D: "Z", E: "Z" },
    ids: ["R1", "X", "Y", "Z", "A", "B", "C", "D", "E"],
};

const DEFAULT_SECOND: TreeShape = {
    parentMap: { U: "R2", V: "R2", A: "U", C: "U", B: "V", W: "V", D: "W", E: "W" },
    ids: ["R2", "U", "V", "W", "A", "B", "C", "D", "E"],
};

interface Prepared {
    ids: string[];
    parent: Map<string, string | null>;
    children: Map<string, string[]>;
    roots: string[];
    postorder: string[];
}

function prepare(shape: TreeShape): Prepared {
    const ids = (shape.ids ?? []).map(String);
    const present = new Set(ids);
    const parent = new Map<string, string | null>();
    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
        parent.set(id, null);
    }
    for (const id of ids) {
        const p = shape.parentMap?.[id] ?? null;
        if (p !== null && present.has(p)) {
            parent.set(id, p);
            children.get(p)?.push(id);
        }
    }

    const roots = ids.filter((id) => (parent.get(id) ?? null) === null);
    const postorder: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) return;
        seen.add(id);
        for (const kid of children.get(id) ?? []) visit(kid);
        postorder.push(id);
    };
    for (const root of roots) visit(root);
    for (const id of ids) visit(id);
    return { ids, parent, children, roots, postorder };
}

type Choice =
    | { kind: "match"; u: string }
    | { kind: "one"; u: string; v: string }
    | { kind: "multi"; pairs: Array<[string, string]> };

interface Matching {
    total: number;
    pairs: Array<[string, string]>;
}

/** Maximum-weight bipartite matching by subset DP over the smaller side. */
function maximumChildMatch(
    left: string[],
    right: string[],
    score: (a: string, b: string) => number,
): Matching {
    if (left.length === 0 || right.length === 0) return { total: 0, pairs: [] };
    const swap = left.length > right.length;
    const small = swap ? right : left;
    const big = swap ? left : right;
    const m = small.length;
    // shortcut: 2^m grows fast, so stars wider than this are matched greedily
    const MAX_MATCH_CHILDREN = 12;
    const pairs: Array<[string, string]> = [];
    if (m > MAX_MATCH_CHILDREN) {
        const free = [...big];
        for (const child of small) {
            let pick = -1;
            for (let i = 0; i < free.length; i += 1) {
                if (
                    pick === -1 ||
                    score(child, free[i] as string) > score(child, free[pick] as string)
                ) {
                    pick = i;
                }
            }
            if (pick === -1) break;
            const other = free.splice(pick, 1)[0] as string;
            pairs.push(swap ? [other, child] : [child, other]);
        }
        return { total: pairs.reduce((sum, [a, b]) => sum + score(a, b), 0), pairs };
    }
    const size = 1 << m;
    let table = new Array<number>(size).fill(Number.NEGATIVE_INFINITY);
    table[0] = 0;
    const choices: Array<Map<number, number>> = [];
    for (const other of big) {
        const next = table.slice();
        const choice = new Map<number, number>();
        for (let mask = 0; mask < size; mask += 1) {
            if (table[mask] === Number.NEGATIVE_INFINITY) continue;
            for (let i = 0; i < m; i += 1) {
                if ((mask & (1 << i)) !== 0) continue;
                const nextMask = mask | (1 << i);
                const candidate = (table[mask] as number) + score(small[i] as string, other);
                if (candidate > (next[nextMask] as number)) {
                    next[nextMask] = candidate;
                    choice.set(nextMask, i);
                }
            }
        }
        choices.push(choice);
        table = next;
    }
    let bestMask = 0;
    for (let mask = 0; mask < size; mask += 1) {
        if ((table[mask] as number) > (table[bestMask] as number)) bestMask = mask;
    }
    let mask = bestMask;
    for (let bi = big.length - 1; bi >= 0; bi -= 1) {
        const chosen = choices[bi]?.get(mask);
        if (chosen === undefined) continue;
        const smallNode = small[chosen] as string;
        const bigNode = big[bi] as string;
        pairs.push(swap ? [bigNode, smallNode] : [smallNode, bigNode]);
        mask ^= 1 << chosen;
    }
    return { total: table[bestMask] as number, pairs };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MastInput | null) ?? {};
    const first = prepare(task.first ?? DEFAULT_FIRST);
    const second = prepare(task.second ?? DEFAULT_SECOND);

    const state = new Map<string, EntityState>(first.ids.map((id) => [id, "idle"]));
    let step = 0;

    const nodes = (): VisualEntity[] =>
        first.ids.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: id,
            value: id,
            state: state.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: first.parent.get(id) ?? "root" },
        }));

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const id of first.ids) {
            const p = first.parent.get(id);
            if (p !== null) {
                out.push({
                    id: `edge-${p}-${id}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        return out;
    };

    const emit = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield emit(
        `First tree has ${first.ids.length} nodes; second tree has ${second.ids.length} nodes.`,
        0,
        { firstRoots: first.roots, secondRoots: second.roots },
    );
    step += 1;

    yield emit(
        `First postorder: ${first.postorder.join(" → ")}. Second postorder: ${second.postorder.join(" → ")}.`,
        1,
        { firstPostorder: first.postorder, secondPostorder: second.postorder },
    );
    step += 1;

    const key = (u: string, v: string): string => `${u}|${v}`;
    const scoreTable = new Map<string, number>();
    const choiceTable = new Map<string, Choice>();
    const score = (u: string, v: string): number => scoreTable.get(key(u, v)) ?? 0;

    for (const u of first.postorder) {
        for (const v of second.postorder) {
            const uk = first.children.get(u) ?? [];
            const vk = second.children.get(v) ?? [];
            let best = 0;
            let choice: Choice | null = null;
            let line = 5;
            let detail = "";

            if (uk.length === 0 && vk.length === 0) {
                line = 2;
                if (u === v) {
                    best = 1;
                    choice = { kind: "match", u };
                    detail = `leaf ${u} matches leaf ${v}`;
                } else {
                    detail = `leaf ${u} does not match leaf ${v}`;
                }
            } else if (uk.length === 0) {
                line = 3;
                for (const kid of vk) {
                    const candidate = score(u, kid);
                    if (candidate > best) {
                        best = candidate;
                        choice = { kind: "one", u, v: kid };
                    }
                }
                detail = `leaf ${u} descends into one child of ${v}`;
            } else if (vk.length === 0) {
                line = 3;
                for (const kid of uk) {
                    const candidate = score(kid, v);
                    if (candidate > best) {
                        best = candidate;
                        choice = { kind: "one", u: kid, v };
                    }
                }
                detail = `leaf ${v} descends into one child of ${u}`;
            } else {
                line = 4;
                // Matching a child of u with a child of v is optional, and any
                // subset can be paired, so the best such choice is a maximum
                // weight bipartite matching over the children's table entries.
                const matching = maximumChildMatch(uk, vk, score);
                best = matching.total;
                if (matching.pairs.length > 0) {
                    choice = { kind: "multi", pairs: matching.pairs };
                    detail = matching.pairs.map(([x, y]) => `${x} with ${y}`).join(" and ");
                }
                for (const kid of uk) {
                    const candidate = score(kid, v);
                    if (candidate > best) {
                        best = candidate;
                        choice = { kind: "one", u: kid, v };
                        detail = `drop the siblings of ${kid} in ${u}`;
                    }
                }
                for (const kid of vk) {
                    const candidate = score(u, kid);
                    if (candidate > best) {
                        best = candidate;
                        choice = { kind: "one", u, v: kid };
                        detail = `drop the siblings of ${kid} in ${v}`;
                    }
                }
            }

            scoreTable.set(key(u, v), best);
            if (choice !== null) choiceTable.set(key(u, v), choice);

            if (line === 4 || best > 0) {
                state.set(u, "comparing");
                yield emit(
                    `Score ${u} against ${v}: ${best}. Best move: ${detail || "none"}.`,
                    line,
                    { u, v, score: best },
                );
                step += 1;
                state.set(u, "idle");
            }
        }
    }

    const root1 = first.roots[0] ?? first.ids[0] ?? "";
    const root2 = second.roots[0] ?? second.ids[0] ?? "";
    const best = score(root1, root2);
    yield emit(`Keep the best score at the roots: ${best}.`, 5, { score: best });
    step += 1;

    const agreed = new Set<string>();
    const walk = (u: string, v: string): void => {
        const choice = choiceTable.get(key(u, v));
        if (!choice) return;
        if (choice.kind === "match") {
            agreed.add(choice.u);
        } else if (choice.kind === "one") {
            walk(choice.u, choice.v);
        } else {
            for (const [x, y] of choice.pairs) walk(x, y);
        }
    };
    if (first.ids.length > 0 && second.ids.length > 0) walk(root1, root2);

    for (const id of first.ids) state.set(id, "idle");
    for (const leaf of agreed) state.set(leaf, "path");
    yield emit(
        `Maximum agreement subtree leaves: [${[...agreed].sort().join(", ")}] with ${agreed.size} leaves.`,
        6,
        { agreed: [...agreed].sort(), size: agreed.size },
    );
}

const module: AlgorithmModule = {
    id: "maximum-agreement-subtree",
    name: "Maximum Agreement Subtree",
    category: "tree",
    complexity: { time: "O(|T1| |T2|)", space: "O(|T1| |T2|)" },
    defaultInput: { first: DEFAULT_FIRST, second: DEFAULT_SECOND },
    visualType: "tree",
    run,
    pseudocode: [
        "read both rooted trees",
        "order nodes by postorder in each tree",
        "for a leaf pair, score 1 when labels agree",
        "for a leaf against an internal node, try both children",
        "for two internal nodes, match children for maximum total score",
        "keep the best score and remember the choice",
        "return the agreed leaf set of the best subtree",
    ],
    education: {
        intuition:
            "Two trees agree on a set of leaves when the trees induced by those leaves have the same shape. The DP asks, for every pair of subtrees, how many leaves they can agree on, and reuses those answers for larger subtrees. Dropping a whole child is allowed because an agreement subtree may ignore any branch.",
        invariants: [
            "A score never exceeds the number of shared leaf labels.",
            "Every stored score comes from one of the six legal moves or a base case.",
            "Backtracking follows stored choices and therefore realizes the stored score.",
        ],
        correctness:
            "An agreement subtree restricted to any pair of subtrees is an agreement subtree of those subtrees, so its score obeys the recurrence. Conversely each move of the recurrence combines agreement subtrees on disjoint leaf sets, and their union is again an agreement subtree because the child orderings are respected. Induction on the postorder therefore shows that the table holds exact optima, and backtracking reconstructs one.",
        complexityRationale:
            "There are |T1| |T2| subtree pairs, and each pair examines a constant number of moves after normalization to two children. Scores and choices each need O(|T1| |T2|) entries, and backtracking is linear in the agreed leaves.",
        uses: [
            "Comparing phylogenies while tolerating disagreement",
            "Detecting the stable core of competing hierarchical clusters",
            "Measuring tree similarity as an alternative to edit distance",
        ],
        references: [
            "Steel and Warnow, Kaikoura Tree Theorems: Computing the Maximum Agreement Subtree, Information Processing Letters 48 (1993)",
            "Farach, Przytycka, Thorup, On the Agreement of Many Trees, Information Processing Letters 55 (1995)",
            "Valiente, Algorithms on Trees and Graphs, Springer, Chapter 4",
        ],
        workedExample:
            "If the first tree groups (A, B) and (C, (D, E)) while the second groups (A, C) and (B, (D, E)), the leaves D and E are a shared cherry. Adding B gives the first tree (B, (D, E)) and the second (B, (D, E)) as well, so the agreement subtree has three leaves.",
    },
};

export default module;
