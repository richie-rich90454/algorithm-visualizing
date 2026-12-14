/**
 * tree-maximum-matching.ts - Maximum matching on a tree by dynamic programming.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A matching is a set of edges that share no endpoint. On a tree the largest
 * matching is found bottom-up. Every node keeps two scores: the best matching
 * in its subtree when the node is left free for its parent, and the best when
 * the node may use one edge to a child. A child that is matched up loses its
 * own chance to match downward, which is exactly the trade-off the two scores
 * capture. Stored choices recover the edges of an optimal matching.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - every node and edge is examined once
 *   Space: O(n) - scores, choices, and the frame snapshots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being scored is YELLOW (comparing).
 *   - Children that already have scores are GREEN (sorted).
 *   - Edges of the final matching are CYAN (path).
 *   - Unmatched vertices stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The two scores satisfy free(v) <= open(v) at every node.
 *   - A leaf scores zero in both states.
 *   - The root's larger score is the size of a maximum matching.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeInput {
    root?: string;
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F", "G"];
const DEFAULT_PARENT: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
};
const DEFAULT_ROOT = "A";

interface Prepared {
    ids: string[];
    parent: Map<string, string | null>;
    children: Map<string, string[]>;
    roots: string[];
    postorder: string[];
}

function prepare(rawIds: unknown, rawParent: unknown, rawRoot: unknown): Prepared {
    const cleaned = Array.isArray(rawIds)
        ? rawIds.filter((item): item is string => typeof item === "string" && item.length > 0)
        : [];
    const ids = [...new Set(cleaned)];
    const parent = new Map<string, string | null>(ids.map((id) => [id, null]));

    if (rawParent !== null && typeof rawParent === "object") {
        const table = rawParent as Record<string, unknown>;
        for (const id of ids) {
            const value = table[id];
            if (typeof value === "string" && value !== id && ids.includes(value)) {
                parent.set(id, value);
            }
        }
    }

    // Break any parent cycle by detaching the node where the walk repeats.
    for (const id of ids) {
        const seen = new Set<string>([id]);
        let cursor = parent.get(id) ?? null;
        while (cursor !== null) {
            if (seen.has(cursor)) {
                parent.set(id, null);
                break;
            }
            seen.add(cursor);
            cursor = parent.get(cursor) ?? null;
        }
    }

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const p = parent.get(id);
        if (p) {
            children.get(p)?.push(id);
        }
    }

    const naturalRoots = ids.filter((id) => (parent.get(id) ?? null) === null);
    const requested = typeof rawRoot === "string" && ids.includes(rawRoot) ? rawRoot : null;
    const chosenRoot = requested ?? naturalRoots[0] ?? ids[0] ?? "";
    const roots = ids.length === 0
        ? []
        : [chosenRoot, ...naturalRoots.filter((id) => id !== chosenRoot)];

    const postorder: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) {
            return;
        }
        seen.add(id);
        for (const child of children.get(id) ?? []) {
            visit(child);
        }
        postorder.push(id);
    };
    for (const root of roots) {
        visit(root);
    }
    for (const id of ids) {
        visit(id);
    }

    return { ids, parent, children, roots, postorder };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeInput | null) ?? {};
    const rawParent = task.parentMap ?? DEFAULT_PARENT;
    const rawIds = Array.isArray(task.ids) && task.ids.length > 0 ? task.ids : DEFAULT_IDS;
    const tree = prepare(rawIds, rawParent, task.root);

    const stateOf = new Map<string, EntityState>(tree.ids.map((id) => [id, "unvisited"]));
    const matched = new Set<string>();
    let step = 0;

    const snapshot = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(tree.parent, tree.ids).map((node) => {
            const id = String(node.value);
            return { ...node, state: stateOf.get(id) ?? "unvisited" };
        }),
        edges: makeTreeEdges(tree.parent, tree.ids).map((edge) => ({
            ...edge,
            state: matched.has(`${edge.sourceId.replace("node-", "")}-${edge.targetId.replace("node-", "")}`)
                ? ("path" as EntityState)
                : ("idle" as EntityState),
        })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield snapshot(
        `Read the rooted tree with ${tree.ids.length} node(s).`,
        0,
        { nodes: tree.ids.length },
    );
    step += 1;

    yield snapshot(
        `Process nodes in postorder: ${tree.postorder.join(", ")}.`,
        1,
        { postorder: tree.postorder },
    );
    step += 1;

    const freeScore = new Map<string, number>();
    const openScore = new Map<string, number>();
    const chosenChild = new Map<string, string | null>();

    for (const id of tree.postorder) {
        const kids = tree.children.get(id) ?? [];
        stateOf.set(id, "comparing");

        if (kids.length === 0) {
            freeScore.set(id, 0);
            openScore.set(id, 0);
            chosenChild.set(id, null);
            yield snapshot(`${id} is a leaf, so both scores are 0.`, 2, {
                node: id,
                free: 0,
                open: 0,
            });
            step += 1;
            stateOf.set(id, "sorted");
            continue;
        }

        let base = 0;
        for (const child of kids) {
            base += Math.max(freeScore.get(child) ?? 0, openScore.get(child) ?? 0);
        }
        freeScore.set(id, base);
        yield snapshot(
            `${id} left free: add the better score of each child, total ${base}.`,
            3,
            { node: id, free: base },
        );
        step += 1;

        let best = base;
        let chosen: string | null = null;
        for (const child of kids) {
            const childFree = freeScore.get(child) ?? 0;
            const childOpen = openScore.get(child) ?? 0;
            const gain = 1 + childFree - Math.max(childFree, childOpen);
            if (gain > best - base) {
                best = base + gain;
                chosen = child;
            }
        }
        if (chosen !== null) {
            yield snapshot(
                `Matching ${id} with ${chosen} costs that child its open score but adds the edge.`,
                4,
                { node: id, child: chosen, candidate: best },
            );
        } else {
            yield snapshot(
                `No child of ${id} improves the score by matching upward.`,
                4,
                { node: id, child: "", candidate: base },
            );
        }
        step += 1;

        openScore.set(id, best);
        chosenChild.set(id, chosen);
        yield snapshot(
            `${id} may match one child: open score ${best}, free score ${base}.`,
            5,
            { node: id, free: base, open: best },
        );
        step += 1;
        stateOf.set(id, "sorted");
    }

    interface Pending {
        id: string;
        forcedFree: boolean;
    }
    const stack: Pending[] = tree.roots.map((id) => ({ id, forcedFree: false }));
    const handled = new Set<string>();
    while (stack.length > 0) {
        const entry = stack.pop();
        if (!entry || handled.has(entry.id)) {
            continue;
        }
        handled.add(entry.id);
        const kids = tree.children.get(entry.id) ?? [];
        const chosen = chosenChild.get(entry.id) ?? null;
        const use = !entry.forcedFree
            && chosen !== null
            && (openScore.get(entry.id) ?? 0) > (freeScore.get(entry.id) ?? 0);

        for (const child of kids) {
            if (use && child === chosen) {
                matched.add(`${entry.id}-${child}`);
                stack.push({ id: child, forcedFree: true });
            } else {
                stack.push({ id: child, forcedFree: false });
            }
        }

        for (const id of tree.ids) {
            stateOf.set(id, matched.has(`${tree.parent.get(id) ?? "root"}-${id}`) ? "path" : "idle");
        }
        yield snapshot(
            use
                ? `Keep edge ${entry.id}-${chosen}: ${entry.id} uses its open score.`
                : `${entry.id} stays unmatched, so its children are free to match downward.`,
            6,
            { node: entry.id, matchedEdge: use ? `${entry.id}-${chosen}` : "" },
        );
        step += 1;
    }

    const size = tree.roots.reduce((sum, root) => sum + Math.max(freeScore.get(root) ?? 0, openScore.get(root) ?? 0), 0);
    for (const id of tree.ids) {
        stateOf.set(id, matched.has(`${tree.parent.get(id) ?? "root"}-${id}`) ? "path" : "unvisited");
    }
    yield snapshot(
        `Maximum matching has ${size} edge(s): ${[...matched].sort().join(", ") || "none"}.`,
        7,
        { matchingSize: size, matchingEdges: [...matched].sort() },
    );
}

const module: AlgorithmModule = {
    id: "tree-maximum-matching",
    name: "Maximum Matching on a Tree",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, ids: DEFAULT_IDS, parentMap: DEFAULT_PARENT },
    visualType: "tree",
    run,
    pseudocode: [
        "read the rooted tree and list the children of every node",
        "process the nodes in postorder",
        "a leaf scores zero whether it is free or open",
        "if the node stays free, add the better score of each child",
        "if the node matches a child, add one for the edge and that child's free score",
        "keep the better of the free and open scores",
        "walk the stored choices from each root to select matched edges",
        "report the matching size and its edges",
    ],
    education: {
        intuition:
            "A matching decides, edge by edge, which vertices pair up. On a tree the decision at a node only interacts with its parent and its children, so each subtree can summarize itself with two numbers: the best matching when the node is unavailable to its parent, and the best when it is available.",
        invariants: [
            "For every finished node, free is at most open.",
            "Every child score used to build a parent score is already final because nodes are processed in postorder.",
            "An edge is selected only when the parent uses its open score and the child is then forced free.",
        ],
        correctness:
            "Consider the subtree at v. If v is not matched to a child, each child subtree contributes its independently best score, which is the larger of free and open. If v is matched to exactly one child c, the edge adds one, c must be free, and every other child again contributes its best score. These two cases exhaust the possibilities, so the recurrence is exact. Induction over the postorder proves the stored scores are optimal, and the reconstruction follows the same case split, so the selected edges form a valid maximum matching.",
        complexityRationale:
            "Each node is visited once in the postorder and each of its children is examined a constant number of times for the two scores, giving O(n) work. The score maps, choice map, and reconstructed edge set each hold at most n entries, and every frame copies O(n) entities, so space is O(n) beyond the frames.",
        uses: [
            "Pairing tasks or resources on hierarchical structures",
            "Domino and tiling puzzles on trees",
            "A warm-up for the general graph matching algorithms",
        ],
        references: [
            "CLRS, Introduction to Algorithms, the tree dynamic programming chapter",
            "Korte and Vygen, Combinatorial Optimization, matching chapter",
        ],
        workedExample:
            "On the path A-B-C-D, D scores zero, C gets an open score of 1 by matching D, B inherits 1 from C without matching, and A reaches 2 by matching B. Reconstruction then selects A-B and C-D.",
    },
};

export default module;
