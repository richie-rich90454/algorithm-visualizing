/**
 * tree-inclusion.ts – Can an ordered pattern tree be embedded in a text tree?
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The pattern P is included in the text T when P can be obtained from T by
 * deleting nodes and contracting the resulting edges, keeping the left-to-right
 * order of the remaining nodes. Two tables drive the decision:
 *
 *   - rooted(p, t): P's node p maps exactly onto T's node t.
 *   - include(p, t): p maps somewhere in t's subtree, possibly below t.
 *
 * rooted(p, t) needs equal labels and an in-order match of p's children to a
 * subsequence of t's children, each pattern child only required to be
 * included in the text child it is matched with. include(p, t) is rooted(p, t)
 * or include(p, d) for some child d of t.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|P| |T| (deg P + deg T)) – matching children per node pair
 *   Space: O(|P| |T|)                  – the two boolean tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The text node currently under test is YELLOW (comparing).
 *   - A successful rooted match is ORANGE (active).
 *   - Nodes used by the final embedding are CYAN (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { breakParentCycles } from "./tree-util";

interface TreeShape {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface InclusionInput {
    text?: TreeShape;
    pattern?: TreeShape;
}

const DEFAULT_TEXT: TreeShape = {
    parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C" },
    ids: ["A", "B", "C", "D", "E", "F"],
};

const DEFAULT_PATTERN: TreeShape = {
    parentMap: { D: "B", E: "B" },
    ids: ["B", "D", "E"],
};

interface OrderedTree {
    ids: string[];
    parent: Map<string, string | null>;
    children: Map<string, string[]>;
    roots: string[];
}

function ordered(shape: TreeShape): OrderedTree {
    const ids = (shape.ids ?? []).map(String);
    const present = new Set(ids);
    const parent = new Map<string, string | null>();
    for (const id of ids) {
        const raw = shape.parentMap?.[id] ?? null;
        parent.set(id, raw !== null && present.has(raw) ? raw : null);
    }
    breakParentCycles(parent);
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const p = parent.get(id) ?? null;
        if (p !== null) children.get(p)?.push(id);
    }
    return { ids, parent, children, roots: ids.filter((id) => (parent.get(id) ?? null) === null) };
}

/** Postorder of the forest, children kept in their declared left-to-right order. */
function postorder(tree: OrderedTree): string[] {
    const out: string[] = [];
    const visit = (id: string): void => {
        for (const kid of tree.children.get(id) ?? []) visit(kid);
        out.push(id);
    };
    for (const root of tree.roots) visit(root);
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as InclusionInput | null) ?? {};
    const text = ordered(task.text ?? DEFAULT_TEXT);
    const pattern = ordered(task.pattern ?? DEFAULT_PATTERN);

    const state = new Map<string, EntityState>(text.ids.map((id) => [id, "idle"]));
    const parent = new Map<string, string | null>(
        text.ids.map((id) => [id, text.parent.get(id) ?? null]),
    );
    let step = 0;

    const nodes = (): VisualEntity[] =>
        text.ids.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: id,
            value: id,
            state: state.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parent.get(id) ?? "root" },
        }));

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const id of text.ids) {
            const p = parent.get(id);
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

    yield emit(`Pattern has ${pattern.ids.length} nodes; text has ${text.ids.length} nodes.`, 0, {
        pattern: pattern.ids,
        text: text.ids,
    });
    step += 1;

    yield emit(
        `Children in order – text: ${text.ids.map((id) => `${id}:(${(text.children.get(id) ?? []).join(",")})`).join(" ")}.`,
        1,
        { textRoots: text.roots, patternRoots: pattern.roots },
    );
    step += 1;

    const key = (p: string, t: string): string => `${p}|${t}`;
    const rootedTable = new Map<string, boolean>();
    const includeTable = new Map<string, boolean>();
    const rooted = (p: string, t: string): boolean => rootedTable.get(key(p, t)) ?? false;
    const included = (p: string, t: string): boolean => includeTable.get(key(p, t)) ?? false;

    const postT = postorder(text);
    const postP = postorder(pattern);
    const pairLog: string[] = [];

    for (const p of postP) {
        for (const t of postT) {
            state.set(t, "comparing");
            const labelOk = p === t;
            const pk = pattern.children.get(p) ?? [];
            const tk = text.children.get(t) ?? [];

            if (!labelOk) {
                rootedTable.set(key(p, t), false);
                yield emit(`Label mismatch: pattern ${p} cannot map onto text ${t}.`, 3, {
                    patternNode: p,
                    textNode: t,
                    labelMatch: false,
                });
                step += 1;
            } else {
                // dp[i][j]: match pattern children i.. into text children j..
                const dp: boolean[][] = Array.from({ length: pk.length + 1 }, () =>
                    new Array<boolean>(tk.length + 1).fill(false),
                );
                for (let j = 0; j <= tk.length; j += 1) {
                    const last = dp[pk.length];
                    if (last) last[j] = true;
                }
                for (let i = pk.length - 1; i >= 0; i -= 1) {
                    for (let j = tk.length - 1; j >= 0; j -= 1) {
                        const row = dp[i];
                        const nextRow = dp[i + 1];
                        if (!row || !nextRow) continue;
                        row[j] =
                            row[j + 1] === true ||
                            (included(pk[i] ?? "", tk[j] ?? "") && nextRow[j + 1] === true);
                    }
                }
                const matched = dp[0]?.[0] === true;
                rootedTable.set(key(p, t), matched);
                yield emit(
                    `Same label ${p} = ${t}; match ${pk.length} pattern child(ren) into ${tk.length} text child(ren): ${matched ? "yes" : "no"}.`,
                    4,
                    { patternNode: p, textNode: t, childrenMatched: matched },
                );
                step += 1;
                if (matched && pk.length > 0) {
                    let j = 0;
                    const matchedPairs: string[] = [];
                    for (const child of pk) {
                        while (j < tk.length && !included(child, tk[j] ?? "")) j += 1;
                        if (j < tk.length) {
                            matchedPairs.push(`${child}->${tk[j]}`);
                            j += 1;
                        }
                    }
                    yield emit(`Child inclusions used: ${matchedPairs.join(", ")}.`, 5, {
                        pairs: matchedPairs,
                    });
                    step += 1;
                }
            }

            const deeper = tk.find((kid) => included(p, kid)) ?? null;
            const canInclude = rooted(p, t) || deeper !== null;
            includeTable.set(key(p, t), canInclude);
            pairLog.push(`${p}@${t}=${canInclude ? "yes" : "no"}`);
            yield emit(
                `include(${p}, ${t}) = ${canInclude ? "true" : "false"}${deeper !== null ? ` (via child ${deeper})` : ""}.`,
                2,
                { patternNode: p, textNode: t, include: canInclude, rooted: rooted(p, t) },
            );
            step += 1;
            state.set(t, canInclude ? "visited" : "idle");
        }
    }

    const patternRoot = pattern.roots[0] ?? pattern.ids[0] ?? "";
    const textRoot = text.roots[0] ?? text.ids[0] ?? "";
    const accepted =
        pattern.ids.length === 0 || (text.ids.length > 0 && included(patternRoot, textRoot));
    yield emit(
        accepted
            ? `The pattern root ${patternRoot} is included in the text, starting at ${textRoot}.`
            : `The pattern root ${patternRoot} cannot be included in the text.`,
        6,
        { accepted, pairChecks: pairLog.length },
    );
    step += 1;

    // Reconstruct one embedding, preferring a rooted match at the highest node.
    const mapping = new Map<string, string>();
    const reconstruct = (p: string, t: string): void => {
        if (rooted(p, t)) {
            mapping.set(p, t);
            const pk = pattern.children.get(p) ?? [];
            const tk = text.children.get(t) ?? [];
            let j = 0;
            for (const child of pk) {
                while (j < tk.length && !included(child, tk[j] ?? "")) j += 1;
                if (j < tk.length) {
                    reconstruct(child, tk[j] ?? "");
                    j += 1;
                }
            }
            return;
        }
        for (const kid of text.children.get(t) ?? []) {
            if (included(p, kid)) {
                reconstruct(p, kid);
                return;
            }
        }
    };
    if (pattern.ids.length > 0 && text.ids.length > 0 && included(patternRoot, textRoot)) {
        reconstruct(patternRoot, textRoot);
    }

    for (const id of text.ids) state.set(id, "idle");
    for (const target of mapping.values()) state.set(target, "path");
    yield emit(
        mapping.size === 0
            ? "No embedding exists, so the pattern is not included."
            : `Embedding: ${[...mapping.entries()].map(([p, t]) => `${p}->${t}`).join(", ")}.`,
        7,
        { accepted, mapping: [...mapping.entries()].map(([p, t]) => `${p}->${t}`) },
    );
}

const module: AlgorithmModule = {
    id: "tree-inclusion",
    name: "Tree Inclusion",
    category: "tree",
    complexity: { time: "O(|P| |T| (deg P + deg T))", space: "O(|P| |T|)" },
    defaultInput: { text: DEFAULT_TEXT, pattern: DEFAULT_PATTERN },
    visualType: "tree",
    run,
    pseudocode: [
        "read the pattern tree P and the text tree T",
        "order the children of every node from left to right",
        "compute include(p, t) for every pattern and text node",
        "include(p, t) needs p and t to carry the same label",
        "match children of p in order to a subsequence of children of t",
        "each pattern child must be included in the text child it matches",
        "accept when the pattern root is included in some text node",
        "return the embedding map or report no match",
    ],
    education: {
        intuition:
            "Tree inclusion asks whether the pattern survives after deleting nodes from the text. Deleting a node promotes its children, so a pattern node may land deeper than the text node that was originally its counterpart. The DP separates the question 'does p map exactly here' from 'does p map anywhere below here', which is what makes the deeper placements possible.",
        invariants: [
            "rooted(p, t) is true only when p and t have the same label.",
            "include(p, t) is true whenever rooted(p, t) is true.",
            "Matched pattern children keep their left-to-right order.",
        ],
        correctness:
            "Any embedding whose pattern root maps to t either maps it exactly to t, handled by rooted, or to a proper descendant, handled by the recursive include clause. For a rooted match, the children of p map into distinct, ordered children of t, and each maps somewhere inside its matched child, which is exactly the subsequence match computed by the DP. Conversely every DP success constructs such an embedding, so accepting exactly when include(rootP, rootT) holds is correct.",
        complexityRationale:
            "There are |P| |T| node pairs. For each pair the child-matching DP costs O(deg(p) * deg(t)), and across all pairs this is bounded by O(|P| |T| (deg P + deg T)). Both boolean tables use |P| |T| bits, and reconstructing one embedding is linear in the matched nodes.",
        uses: [
            "Querying structured documents such as XML or JSON",
            "Matching code or expression patterns modulo intermediate nodes",
            "Checking whether one tree is a topological minor of another",
        ],
        references: [
            "Kilpeläinen and Mannila, Ordered and Unordered Tree Inclusion, SIAM Journal on Computing 24 (1995)",
            "Chen, A Simple Linear-Time Algorithm for Tree Inclusion, Algorithmica 20 (1998)",
            "Valiente, Algorithms on Trees and Graphs, Springer, Chapter 4",
        ],
        workedExample:
            "Text A has children B and C, B has children D and E. Pattern B has children D and E. B maps to B, D to D, and E to E. If D were moved under a new node X below B, the pattern D could still map to D because include(D, X) is true once D is found in X's subtree.",
    },
};

export default module;
