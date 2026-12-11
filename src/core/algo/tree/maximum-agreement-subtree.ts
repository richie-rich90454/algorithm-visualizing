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
 *   - a leaf against an internal node takes the better of its two children;
 *   - two internal nodes try matching their children in both possible orders
 *     and also allow dropping one whole child subtree.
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

/** Binarize any node with more than two children by a right comb. */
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

    for (const id of [...ids]) {
        const list = children.get(id) ?? [];
        if (list.length <= 2) continue;
        let right = list[list.length - 1] ?? "";
        for (let k = list.length - 2; k >= 1; k -= 1) {
            const synthetic = `${id}~${k}`;
            ids.push(synthetic);
            children.set(synthetic, [list[k] ?? "", right]);
            parent.set(list[k] ?? "", synthetic);
            parent.set(right, synthetic);
            parent.set(synthetic, id);
            right = synthetic;
        }
        children.set(id, [list[0] ?? "", right]);
        parent.set(list[0] ?? "", id);
        parent.set(right, id);
    }

    const roots = ids.filter((id) => (parent.get(id) ?? null) === null);
    const postorder: string[] = [];
    const visit = (id: string): void => {
        for (const kid of children.get(id) ?? []) visit(kid);
        postorder.push(id);
    };
    for (const root of roots) visit(root);
    return { ids, parent, children, roots, postorder };
}

type Choice =
    | { kind: "match"; u: string }
    | { kind: "one"; u: string; v: string }
    | { kind: "pair"; u1: string; v1: string; u2: string; v2: string };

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
                const uL = uk[0] ?? "";
                const uR = uk[1] ?? "";
                const vL = vk[0] ?? "";
                const vR = vk[1] ?? "";
                const options: Array<{ value: number; choice: Choice; text: string }> = [
                    { value: score(uL, v), choice: { kind: "one", u: uL, v }, text: `drop right child of ${u}` },
                    { value: score(uR, v), choice: { kind: "one", u: uR, v }, text: `drop left child of ${u}` },
                    { value: score(u, vL), choice: { kind: "one", u, v: vL }, text: `drop right child of ${v}` },
                    { value: score(u, vR), choice: { kind: "one", u, v: vR }, text: `drop left child of ${v}` },
                    {
                        value: score(uL, vL) + score(uR, vR),
                        choice: { kind: "pair", u1: uL, v1: vL, u2: uR, v2: vR },
                        text: `${uL} with ${vL} and ${uR} with ${vR}`,
                    },
                    {
                        value: score(uL, vR) + score(uR, vL),
                        choice: { kind: "pair", u1: uL, v1: vR, u2: uR, v2: vL },
                        text: `${uL} with ${vR} and ${uR} with ${vL}`,
                    },
                ];
                for (const option of options) {
                    if (option.value > best) {
                        best = option.value;
                        choice = option.choice;
                        detail = option.text;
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
            walk(choice.u1, choice.v1);
            walk(choice.u2, choice.v2);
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
        "read both rooted binary trees",
        "order nodes by postorder in each tree",
        "for a leaf pair, score 1 when labels agree",
        "for a leaf against an internal node, try both children",
        "for two internal nodes, try every pairing of children",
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
