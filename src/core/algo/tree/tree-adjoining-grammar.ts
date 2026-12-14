/**
 * tree-adjoining-grammar.ts - Adjoin an auxiliary tree into an initial tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tree adjoining grammar derives trees by adjoining auxiliary trees into
 * initial trees. An auxiliary tree has a distinguished foot node that carries
 * the same label as its root. Adjoining at a target node replaces that node by
 * the auxiliary tree and reattaches the target's former subtree below the foot.
 * This module performs one adjoining step and reports the derived tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m), n = initial tree nodes, m = auxiliary tree nodes
 *   Space: O(n + m) for the trees and their snapshots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The target node is YELLOW (comparing).
 *   - Auxiliary nodes are BLUE (active) while they are inserted.
 *   - The foot node is PURPLE (pivot) when the subtree is reattached.
 *   - The final derived tree is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The auxiliary root and foot carry the same label as the target.
 *   - Exactly one foot node is allowed per auxiliary tree.
 *   - The detached subtree keeps its internal order below the foot.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeNodeSpec {
    id: string;
    label: string;
    foot?: boolean;
    children?: TreeNodeSpec[];
}

interface TagInput {
    initial?: TreeNodeSpec;
    auxiliary?: TreeNodeSpec;
    targetId?: string;
}

const DEFAULT_INITIAL: TreeNodeSpec = {
    id: "S",
    label: "S",
    children: [
        {
            id: "NP-1",
            label: "NP",
            children: [
                { id: "Det", label: "Det" },
                { id: "N-1", label: "N" },
            ],
        },
        {
            id: "VP-1",
            label: "VP",
            children: [
                { id: "V-1", label: "V" },
                { id: "NP-2", label: "NP" },
            ],
        },
    ],
};

const DEFAULT_AUXILIARY: TreeNodeSpec = {
    id: "A-VP",
    label: "VP",
    children: [
        { id: "A-V", label: "V" },
        { id: "A-Adv", label: "Adv" },
        { id: "A-Foot", label: "VP", foot: true },
    ],
};

function cloneTree(node: TreeNodeSpec): TreeNodeSpec {
    return { ...node, children: (node.children ?? []).map(cloneTree) };
}

function findNode(node: TreeNodeSpec, id: string): TreeNodeSpec | null {
    if (node.id === id) {
        return node;
    }
    for (const child of node.children ?? []) {
        const found = findNode(child, id);
        if (found !== null) {
            return found;
        }
    }
    return null;
}

function findFirstByLabel(node: TreeNodeSpec, label: string): TreeNodeSpec | null {
    if (node.label === label) {
        return node;
    }
    for (const child of node.children ?? []) {
        const found = findFirstByLabel(child, label);
        if (found !== null) {
            return found;
        }
    }
    return null;
}

function replaceNode(node: TreeNodeSpec, targetId: string, replacement: TreeNodeSpec): TreeNodeSpec {
    if (node.id === targetId) {
        return replacement;
    }
    return {
        ...node,
        children: (node.children ?? []).map((child) => replaceNode(child, targetId, replacement)),
    };
}

function setChildren(node: TreeNodeSpec, targetId: string, children: TreeNodeSpec[]): TreeNodeSpec {
    if (node.id === targetId) {
        return { ...node, children };
    }
    return {
        ...node,
        children: (node.children ?? []).map((child) => setChildren(child, targetId, children)),
    };
}

function countNodes(node: TreeNodeSpec): number {
    return 1 + (node.children ?? []).reduce((sum, child) => sum + countNodes(child), 0);
}

function yieldLabels(node: TreeNodeSpec): string[] {
    if ((node.children ?? []).length === 0) {
        return [node.label];
    }
    return (node.children ?? []).flatMap(yieldLabels);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TagInput | null) ?? {};
    const initial = task.initial ?? DEFAULT_INITIAL;
    const auxiliary = cloneTree(task.auxiliary ?? DEFAULT_AUXILIARY);

    const findFoot = (node: TreeNodeSpec): TreeNodeSpec | null => {
        if (node.foot === true) {
            return node;
        }
        for (const child of node.children ?? []) {
            const found = findFoot(child);
            if (found !== null) {
                return found;
            }
        }
        return null;
    };
    const foot = findFoot(auxiliary);

    const stateOf = new Map<string, EntityState>();
    let step = 0;

    const emit = (
        tree: TreeNodeSpec,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const parentMap = new Map<string, string | null>();
        const ids: string[] = [];
        const collect = (node: TreeNodeSpec, parent: string | null): void => {
            parentMap.set(node.id, parent);
            ids.push(node.id);
            if (!stateOf.has(node.id)) {
                stateOf.set(node.id, "unvisited");
            }
            for (const child of node.children ?? []) {
                collect(child, node.id);
            }
        };
        collect(tree, null);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeTreeNodes(parentMap, ids).map((entity) => ({
                ...entity,
                state: stateOf.get(entity.label) ?? "unvisited",
            })),
            edges: makeTreeEdges(parentMap, ids),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit(initial, "Read the initial tree and the auxiliary tree.", 0, {
        initialNodes: countNodes(initial),
        auxiliaryNodes: countNodes(auxiliary),
    });

    const target =
        task.targetId !== undefined
            ? findNode(initial, task.targetId)
            : findFirstByLabel(initial, auxiliary.label);

    if (target === null || foot === null || foot.label !== auxiliary.label || target.label !== auxiliary.label) {
        yield emit(initial, "No target node matches the auxiliary root and foot label, so nothing is adjoined.", 1, {
            adjoined: false,
        });
        return;
    }

    stateOf.set(target.id, "comparing");
    yield emit(initial, `Target ${target.id} has label ${target.label}, matching the auxiliary root.`, 1, {
        target: target.id,
        label: target.label,
    });

    const detached = (target.children ?? []).map(cloneTree);
    yield emit(initial, `Detach the subtree under ${target.id}: ${countNodes(target) - 1} descendant node(s).`, 2, {
        target: target.id,
        detached: detached.length,
    });

    const inserted = replaceNode(initial, target.id, cloneTree(auxiliary));
    for (const node of flattenIds(auxiliary)) {
        stateOf.set(node, "active");
    }
    yield emit(inserted, `Put auxiliary ${auxiliary.id} in place of ${target.id}.`, 3, {
        target: target.id,
        inserted: auxiliary.id,
    });

    stateOf.set(foot.id, "pivot");
    yield emit(inserted, `Walk to foot node ${foot.id}, the reattachment point.`, 4, {
        foot: foot.id,
    });

    const derived = setChildren(inserted, foot.id, detached);
    stateOf.set(foot.id, "sorted");
    for (const id of flattenIds(derived)) {
        if (stateOf.get(id) !== "sorted") {
            stateOf.set(id, "sorted");
        }
    }
    const finalYield = yieldLabels(derived);
    yield emit(derived, `Attach the detached subtree below ${foot.id}; the derived yield is ${finalYield.join(" ")}.`, 5, {
        foot: foot.id,
        attached: detached.length,
        yield: finalYield,
    });
    yield emit(derived, "Return the derived tree.", 6, {
        derivedNodes: countNodes(derived),
        yield: finalYield,
    });
}

function flattenIds(node: TreeNodeSpec): string[] {
    return [node.id, ...(node.children ?? []).flatMap(flattenIds)];
}

const module: AlgorithmModule = {
    id: "tree-adjoining-grammar",
    name: "Tree Adjoining Grammar (Adjoining)",
    category: "tree",
    complexity: { time: "O(n + m)", space: "O(n + m)" },
    defaultInput: {
        initial: DEFAULT_INITIAL,
        auxiliary: DEFAULT_AUXILIARY,
        targetId: "VP-1",
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the initial tree and the auxiliary tree",
        "find the target node whose label matches the auxiliary root",
        "detach the subtree rooted at the target",
        "put the auxiliary root in the target's place",
        "walk to the foot node of the auxiliary",
        "attach the detached subtree below the foot",
        "return the derived tree",
    ],
    education: {
        intuition:
            "Tree adjoining grammar extends context-free grammar with a new operation, adjoining. An auxiliary tree has a foot node with the same label as its root, so it can be spliced into any matching node while the original subtree survives below the foot. This lets a derivation wrap new structure around an existing phrase instead of only replacing it.",
        invariants: [
            "The auxiliary root and its foot node share one label.",
            "The target's former subtree reappears exactly once, below the foot.",
            "All other nodes keep their relative order.",
        ],
        correctness:
            "Adjoining is defined by three rewrites: remove the target node, install the auxiliary tree at its position, and move the target's children under the foot. Because the auxiliary root and foot have the target's label, the derived tree is still a valid tree over the grammar's nonterminals. Applying the rewrites in that order preserves every node exactly once, so the derived yield equals the auxiliary yield with the foot replaced by the target's subtree yield.",
        complexityRationale:
            "Locating the target, cloning the auxiliary tree, and reattaching the subtree each visit every node a constant number of times, so the work is linear in the combined size of the two trees. The frames store a snapshot per stage, which is a constant number of snapshots of linear size.",
        uses: [
            "Modeling natural-language syntax with wrapping constructions",
            "Formal language theory beyond context-free grammars",
            "Teaching derivation trees in computational linguistics",
        ],
        references: [
            "Joshi and Schabes, Tree-Adjoining Grammars, in Handbook of Formal Languages, Springer, 1997",
            "Joshi, Levy, and Takahashi, Tree Adjunct Grammars, Journal of Computer and System Sciences, 1975",
        ],
        workedExample:
            "Adjoining the auxiliary VP(V, Adv, VP-foot) at the VP of S(NP, VP(V, NP)) replaces that VP with VP(V, Adv, VP-foot). The original VP(V, NP) moves below the foot, giving a root VP whose children are V, Adv, and VP(V, NP).",
    },
};

export default module;
