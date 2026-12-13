/**
 * virtual-dom-diff.ts - Keyed reconciliation of two element trees.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A UI framework keeps an old tree of elements and receives a new one. It must
 * find the cheapest set of changes that turns the old tree into the new one.
 * The classic heuristic compares a pair of nodes: if their tags differ the
 * whole subtree is replaced; otherwise the text is updated and the children are
 * matched by key. Matched keys recurse, new keys are inserted, and missing keys
 * are removed. This is the core of virtual DOM reconciliation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - every node of the new tree is visited once
 *   Space: O(n) for the key maps and the frame snapshots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being compared is YELLOW (comparing).
 *   - Updated or inserted nodes are CYAN (active).
 *   - Replaced nodes are MAGENTA (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Matching children by key keeps identity stable across reordering.
 *   - A tag change replaces the subtree instead of diffing inside it.
 *   - Every patch is reported exactly once.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface VNodeSpec {
    id?: string;
    tag?: string;
    key?: string;
    text?: string;
    children?: string[];
}

interface DomTree {
    root?: string;
    nodes?: VNodeSpec[];
}

interface Task {
    old?: DomTree;
    new?: DomTree;
}

interface VNode {
    id: string;
    tag: string;
    key: string;
    text: string;
    children: string[];
}

interface Tree {
    root: string;
    nodes: VNode[];
    byId: Map<string, VNode>;
}

const DEFAULT_OLD: DomTree = {
    root: "o1",
    nodes: [
        { id: "o1", tag: "div", key: "root", children: ["o2", "o3", "o4", "o5"] },
        { id: "o2", tag: "span", key: "a", text: "hello" },
        { id: "o3", tag: "p", key: "b", text: "old" },
        { id: "o4", tag: "i", key: "d", text: "icon" },
        { id: "o5", tag: "h2", key: "e", text: "title" },
    ],
};

const DEFAULT_NEW: DomTree = {
    root: "n1",
    nodes: [
        { id: "n1", tag: "div", key: "root", children: ["n2", "n3", "n4", "n5"] },
        { id: "n2", tag: "span", key: "a", text: "hello" },
        { id: "n3", tag: "p", key: "b", text: "new" },
        { id: "n4", tag: "em", key: "f", text: "added" },
        { id: "n5", tag: "h3", key: "e", text: "title" },
    ],
};

function cleanTree(raw: unknown): Tree | null {
    if (typeof raw !== "object" || raw === null) {
        return null;
    }
    const spec = raw as DomTree;
    if (typeof spec.root !== "string" || !Array.isArray(spec.nodes)) {
        return null;
    }
    const nodes: VNode[] = [];
    const byId = new Map<string, VNode>();
    for (const item of spec.nodes) {
        if (typeof item !== "object" || item === null || typeof item.id !== "string" || item.id.length === 0) {
            return null;
        }
        if (byId.has(item.id)) {
            return null;
        }
        const node: VNode = {
            id: item.id,
            tag: typeof item.tag === "string" && item.tag.length > 0 ? item.tag : "div",
            key: typeof item.key === "string" && item.key.length > 0 ? item.key : item.id,
            text: typeof item.text === "string" ? item.text : "",
            children: Array.isArray(item.children)
                ? item.children.filter((child): child is string => typeof child === "string")
                : [],
        };
        nodes.push(node);
        byId.set(node.id, node);
    }
    if (nodes.length === 0 || nodes.length > 24 || !byId.has(spec.root)) {
        return null;
    }
    for (const node of nodes) {
        for (const child of node.children) {
            if (!byId.has(child)) {
                return null;
            }
        }
    }
    const parentCount = new Map<string, number>(nodes.map((node) => [node.id, 0]));
    for (const node of nodes) {
        for (const child of node.children) {
            parentCount.set(child, (parentCount.get(child) ?? 0) + 1);
        }
    }
    if ((parentCount.get(spec.root) ?? 0) !== 0) {
        return null;
    }
    for (const node of nodes) {
        if (node.id !== spec.root && (parentCount.get(node.id) ?? 0) !== 1) {
            return null;
        }
    }
    const reachable = new Set<string>();
    const stack = [spec.root];
    while (stack.length > 0) {
        const id = stack.pop();
        if (id === undefined || reachable.has(id)) {
            continue;
        }
        reachable.add(id);
        stack.push(...(byId.get(id)?.children ?? []));
    }
    if (reachable.size !== nodes.length) {
        return null;
    }
    return { root: spec.root, nodes, byId };
}

interface Patch {
    kind: "replace" | "update" | "insert" | "remove";
    path: string;
    detail: string;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const oldTree = cleanTree(task.old) ?? (cleanTree(DEFAULT_OLD) as Tree);
    const newTree = cleanTree(task.new) ?? (cleanTree(DEFAULT_NEW) as Tree);

    const newIds = newTree.nodes.map((node) => node.id);
    const newParentMap = new Map<string, string | null>(newIds.map((id) => [id, null]));
    for (const node of newTree.nodes) {
        for (const child of node.children) {
            newParentMap.set(child, node.id);
        }
    }

    const stateOf = new Map<string, EntityState>(newIds.map((id) => [id, "idle"]));
    const patches: Patch[] = [];
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(newParentMap, newIds).map((node) => {
            const spec = newTree.byId.get(node.label);
            return {
                ...node,
                label: `${node.label}:${spec?.tag ?? "?"}`,
                state: stateOf.get(node.label) ?? "idle",
                metadata: { ...node.metadata, tag: spec?.tag ?? "", key: spec?.key ?? "" },
            };
        }),
        edges: makeTreeEdges(newParentMap, newIds).map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "tree",
        meta,
    });

    yield snapshot("Read the old and new element trees and prepare to reconcile them.", 0, {
        oldNodes: oldTree.nodes.length,
        newNodes: newTree.nodes.length,
    });
    step += 1;

    function* diff(oldId: string, newId: string, path: string): Generator<VisualFrame, void, unknown> {
        const oldNode = oldTree.byId.get(oldId);
        const newNode = newTree.byId.get(newId);
        if (!oldNode || !newNode) {
            return;
        }
        stateOf.set(newId, "comparing");
        yield snapshot(
            `Compare ${path}: <${oldNode.tag}> with <${newNode.tag}>.`,
            1,
            { path, oldTag: oldNode.tag, newTag: newNode.tag },
        );
        step += 1;

        if (oldNode.tag !== newNode.tag) {
            patches.push({ kind: "replace", path, detail: `${oldNode.tag} -> ${newNode.tag}` });
            stateOf.set(newId, "swapped");
            yield snapshot(
                `Replace ${path}: the tag changed from ${oldNode.tag} to ${newNode.tag}, so the subtree is swapped.`,
                2,
                { path },
            );
            step += 1;
            return;
        }

        if (oldNode.text !== newNode.text) {
            patches.push({ kind: "update", path, detail: `"${oldNode.text}" -> "${newNode.text}"` });
            stateOf.set(newId, "highlight");
            yield snapshot(
                `Update ${path}: text changed from "${oldNode.text}" to "${newNode.text}".`,
                3,
                { path },
            );
            step += 1;
        }

        const oldKids = oldNode.children
            .map((id) => oldTree.byId.get(id))
            .filter((kid): kid is VNode => Boolean(kid));
        const newKids = newNode.children
            .map((id) => newTree.byId.get(id))
            .filter((kid): kid is VNode => Boolean(kid));
        const oldByKey = new Map(oldKids.map((kid) => [kid.key, kid]));
        const newKeys = new Set(newKids.map((kid) => kid.key));

        for (const kid of newKids) {
            const match = oldByKey.get(kid.key);
            if (match) {
                stateOf.set(kid.id, "active");
                yield snapshot(
                    `Key "${kid.key}" matches at ${path}; recurse into the pair.`,
                    4,
                    { path, key: kid.key },
                );
                step += 1;
                yield* diff(match.id, kid.id, `${path}/${kid.key}`);
            } else {
                patches.push({ kind: "insert", path: `${path}/${kid.key}`, detail: kid.tag });
                stateOf.set(kid.id, "active");
                yield snapshot(
                    `Insert the new key "${kid.key}" (${kid.tag}) at ${path}.`,
                    5,
                    { path, key: kid.key },
                );
                step += 1;
            }
        }

        for (const kid of oldKids) {
            if (!newKeys.has(kid.key)) {
                patches.push({ kind: "remove", path: `${path}/${kid.key}`, detail: kid.tag });
                yield snapshot(
                    `Remove the old key "${kid.key}" (${kid.tag}) at ${path}.`,
                    6,
                    { path, key: kid.key },
                );
                step += 1;
            }
        }

        stateOf.set(newId, "sorted");
    }

    yield* diff(oldTree.root, newTree.root, "root");

    for (const id of newIds) {
        stateOf.set(id, "sorted");
    }
    const count = (kind: Patch["kind"]): number => patches.filter((patch) => patch.kind === kind).length;
    yield snapshot(
        `Reconciliation finished with ${patches.length} patch${patches.length === 1 ? "" : "es"}: ${patches
            .map((patch) => `${patch.kind} ${patch.path}`)
            .join(", ")}.`,
        7,
        {
            patches: patches.map((patch) => `${patch.kind} ${patch.path}`),
            replaced: count("replace"),
            updated: count("update"),
            inserted: count("insert"),
            removed: count("remove"),
            total: patches.length,
        },
    );
}

const module: AlgorithmModule = {
    id: "virtual-dom-diff",
    name: "Virtual DOM Diff",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { old: DEFAULT_OLD, new: DEFAULT_NEW },
    visualType: "tree",
    run,
    pseudocode: [
        "read the old and new element trees",
        "compare the tags of each paired node",
        "replace the subtree when the tags differ",
        "update text when the tags match but content differs",
        "match children by key and recurse into each pair",
        "insert a new child whose key is unmatched",
        "remove an old child whose key disappeared",
        "return the collected patches",
    ],
    education: {
        intuition:
            "Instead of rebuilding the page, a framework keeps a lightweight tree of what the page should look like and compares it with the previous version. Matching children by key preserves identity when items move; a changed tag forces a clean replacement of that subtree.",
        invariants: [
            "Only nodes with equal tags are diffed further.",
            "A child pair is recursed into only when their keys match.",
            "Each old child key is either matched, inserted over, or removed exactly once.",
        ],
        correctness:
            "The recursive procedure transforms the old tree into the new one: equal-tag pairs keep their identity and are patched in place, while unequal tags are replaced wholesale, which is always correct though not always minimal. For children, every new key is either matched to the unique old child with the same key and patched recursively, or inserted, and every old key absent from the new list is removed. Applying the collected patches therefore yields exactly the new tree, and keyed matching keeps unrelated subtrees from being needlessly rebuilt.",
        complexityRationale:
            "The diff visits each node of the new tree once, and the key maps are built in linear time per child list, so the total is O(n) for n nodes. The maps, the state table, and the stored frames use O(n) space. This is a heuristic, not a minimum edit script; computing the true tree edit distance is more expensive.",
        uses: [
            "Virtual DOM reconciliation in UI frameworks",
            "Incremental updates of document and scene graphs",
            "Computing patches for tree-shaped configuration files",
        ],
        references: [
            "Zhang and Shasha, Simple Fast Algorithms for the Editing Distance Between Trees and Related Problems, SIAM Journal on Computing 18(6), 1989",
            "React documentation, Reconciliation (heuristics for diffing element trees)",
        ],
        workedExample:
            "Old root div has children span a, p b, i d, and h2 e. New root div has children span a, p b with new text, em f, and h3 e. Key a matches and is unchanged, key b matches but its text changed so it is updated, key e matches but its tag changed so it is replaced, key d disappears so it is removed, and key f is inserted. Four patches result.",
    },
};

export default module;
