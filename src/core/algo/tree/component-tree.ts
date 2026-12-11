/**
 * component-tree.ts - Component Tree (Max-Tree)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A component tree summarizes the nested connected components of the upper
 * level sets {x : f(x) >= t} of a signal. Sweeping the threshold from high to
 * low, components are born at local maxima, merge at saddles, and finally join
 * into one component at the minimum value. The max-tree stores that hierarchy:
 * a node for every component that is a maximum or a merge, labeled by the
 * threshold at which it appears.
 *
 * The construction activates positions in decreasing value order. A union-find
 * structure tracks the active component of every position, and the node that
 * represents it. Activating a position with no active neighbor opens a leaf,
 * activating one next to k >= 2 components opens a merge node above them, and
 * activating a position on a slope opens a unary node that is later suppressed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - sorting dominates; unions are near constant
 *   Space: O(n) for the union-find arrays and the tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The component being created or extended is YELLOW (comparing).
 *   - Finished components are GREEN (sorted).
 *   - Edges follow the parent-child containment of components.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The root is the single component at the minimum value.
 *   - Every child has a strictly larger level than its parent.
 *   - Unary chains are suppressed, so every internal node has two or more
 *     children and every leaf is a local maximum.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = { values?: number[] };

const DEFAULT_VALUES = [3, 1, 4, 1, 5, 9, 2, 6];

interface TreeNode {
    id: string;
    level: number;
    parent: string | null;
    children: string[];
    pixels: Set<number>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const values = task.values ?? DEFAULT_VALUES;
    const n = values.length;

    const nodes: TreeNode[] = [];
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        hot: string | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const ids = nodes.map((node) => node.id);
        const parentMap = new Map<string, string | null>();
        for (const node of nodes) {
            parentMap.set(node.id, node.parent);
        }
        const entities = makeTreeNodes(parentMap, ids).map((entity) => {
            const id = entity.id.replace("node-", "");
            const node = nodes.find((candidate) => candidate.id === id);
            const state: EntityState =
                hot === id ? "comparing" : node ? "sorted" : "unvisited";
            return {
                ...entity,
                label: `${id}:${node?.level ?? 0}`,
                state,
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: makeTreeEdges(parentMap, ids),
            description,
            codeLineNumber,
            layout: "tree",
            meta: { nodeCount: nodes.length, positionCount: n, ...extra },
        };
    };

    yield snapshot(
        `Read the signal [${values.join(", ")}] and sort positions by decreasing value.`,
        0,
        null,
        { values: values.slice() },
    );
    step += 1;

    if (n === 0) {
        yield snapshot("The empty signal has no components.", 7, null, { levels: [] });
        return;
    }

    const order = Array.from({ length: n }, (_, index) => index).sort(
        (a, b) => values[b] - values[a] || a - b,
    );

    const ufParent = new Array<number>(n).fill(-1);
    const nodeOfRep = new Array<string | null>(n).fill(null);
    let counter = 0;

    const find = (start: number): number => {
        let root = start;
        while (ufParent[root] !== root) {
            root = ufParent[root] as number;
        }
        let cursor = start;
        while (ufParent[cursor] !== cursor) {
            const next = ufParent[cursor] as number;
            ufParent[cursor] = root;
            cursor = next;
        }
        return root;
    };

    const createNode = (level: number, children: string[]): TreeNode => {
        const node: TreeNode = {
            id: `c${counter}`,
            level,
            parent: null,
            children,
            pixels: new Set<number>(),
        };
        counter += 1;
        for (const child of children) {
            const childNode = nodes.find((candidate) => candidate.id === child);
            if (childNode) {
                childNode.parent = node.id;
                for (const pixel of childNode.pixels) {
                    node.pixels.add(pixel);
                }
            }
        }
        nodes.push(node);
        return node;
    };

    for (const position of order) {
        ufParent[position] = position;
        const roots = new Set<number>();
        for (const neighbor of [position - 1, position + 1]) {
            if (neighbor >= 0 && neighbor < n && ufParent[neighbor] !== -1) {
                roots.add(find(neighbor));
            }
        }
        yield snapshot(
            `Activate position ${position} (value ${values[position]}) and inspect ${roots.size} active neighbor component(s).`,
            1,
            null,
            { position, level: values[position], neighbors: roots.size },
        );
        step += 1;

        let active: string;
        if (roots.size === 0) {
            const leaf = createNode(values[position], []);
            leaf.pixels.add(position);
            active = leaf.id;
            yield snapshot(
                `Position ${position} (value ${values[position]}) is a local maximum, so open leaf ${leaf.id}.`,
                3,
                leaf.id,
                { position, level: values[position] },
            );
            step += 1;
        } else if (roots.size === 1) {
            const only = [...roots][0] as number;
            const child = nodeOfRep[only] as string;
            const unary = createNode(values[position], [child]);
            unary.pixels.add(position);
            active = unary.id;
            yield snapshot(
                `Position ${position} (value ${values[position]}) opens unary component ${unary.id} above ${child}.`,
                2,
                unary.id,
                { position, level: values[position] },
            );
            step += 1;
        } else {
            const childIds = [...roots].map((root) => nodeOfRep[root] as string);
            const merge = createNode(values[position], childIds);
            merge.pixels.add(position);
            active = merge.id;
            yield snapshot(
                `Position ${position} (value ${values[position]}) joins ${childIds.length} components into ${merge.id}.`,
                4,
                merge.id,
                { position, level: values[position], merged: childIds.length },
            );
            step += 1;
        }

        for (const root of roots) {
            ufParent[root] = position;
        }
        nodeOfRep[position] = active;
        yield snapshot(
            `Union ${roots.size} component(s) under representative ${position} (node ${active}).`,
            5,
            active,
            { position, merged: roots.size },
        );
        step += 1;
    }

    const rootRep = find(0);
    let rootNode = nodes.find((candidate) => candidate.id === nodeOfRep[rootRep]) as TreeNode;

    const nodeById = (id: string): TreeNode | undefined =>
        nodes.find((candidate) => candidate.id === id);

    // Equal-value neighbors form one component, so collapse same-level edges.
    let changed = true;
    while (changed) {
        changed = false;
        for (const node of [...nodes]) {
            const same = node.children.find((id) => nodeById(id)?.level === node.level);
            if (same === undefined) {
                continue;
            }
            const child = nodeById(same) as TreeNode;
            node.children = node.children.filter((id) => id !== same).concat(child.children);
            for (const grandchild of child.children) {
                const target = nodeById(grandchild);
                if (target) {
                    target.parent = node.id;
                }
            }
            for (const pixel of child.pixels) {
                node.pixels.add(pixel);
            }
            nodes.splice(nodes.indexOf(child), 1);
            changed = true;
            break;
        }
    }

    // Suppress unary nodes except the root, keeping the deepest representative.
    changed = true;
    while (changed) {
        changed = false;
        for (const node of [...nodes]) {
            if (node === rootNode || node.children.length !== 1) {
                continue;
            }
            const childId = node.children[0] as string;
            const child = nodeById(childId);
            if (!child) {
                continue;
            }
            const parent = node.parent ? nodeById(node.parent) : null;
            child.parent = node.parent;
            if (parent) {
                parent.children = parent.children.map((id) =>
                    id === node.id ? child.id : id,
                );
            } else {
                rootNode = child;
            }
            nodes.splice(nodes.indexOf(node), 1);
            changed = true;
            break;
        }
    }

    const ordered = [...nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const indexOf = new Map(ordered.map((node, index) => [node.id, index]));
    const levels = ordered.map((node) => node.level);
    const sizes = ordered.map((node) => node.pixels.size);
    const parentIndices = ordered.map((node) =>
        node.parent === null ? -1 : (indexOf.get(node.parent) ?? -1),
    );
    const componentSets = ordered.map((node) => [...node.pixels].sort((a, b) => a - b));

    yield snapshot(
        `Suppress unary chains: ${ordered.length} critical node(s) remain, each a maximum, a saddle, or the root.`,
        6,
        rootNode.id,
        { nodeCount: ordered.length },
    );
    step += 1;

    yield snapshot(
        `Done: the max-tree has ${ordered.length} node(s); root ${rootNode.id} sits at level ${rootNode.level}.`,
        7,
        null,
        { levels, sizes, parent: parentIndices, components: componentSets },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Flood the signal from its highest values downward. Each isolated peak starts a component, and when two flooded regions meet at a saddle they merge into one. Recording every birth and merge as a node gives a tree that captures which features contain which others.",
        invariants: [
            "Every active position belongs to exactly one union-find component.",
            "A node's level is at most the level of each of its children.",
            "The pixels of a node form a connected set in the upper level set at its level.",
            "After suppression every internal node has at least two children.",
        ],
        correctness:
            "When a position is activated, all active neighbors belong to components of the set {f >= f(position)}. Merging exactly those components and placing the new node above them reproduces the connected component that is born at that threshold, and the union-find keeps one representative per component. By induction every component that ever appears is represented once, and parent links follow set inclusion. Suppressing unary nodes removes only components that are not branching, leaving the compact hierarchy unchanged.",
        complexityRationale:
            "Sorting the n positions costs O(n log n). Each position performs at most two finds, and union by pointing roots at the current position with path compression keeps the total near linear. Every node stores its children once, so the tree uses O(n) space.",
        uses: [
            "Connected filters and attribute filtering in mathematical morphology",
            "Detecting nested bright or dark regions in images and elevation data",
            "Peak and saddle analysis of one-dimensional signals",
        ],
        references: [
            "Salembier, Oliveras, and Garrido, Antiextensive connected operators for image and sequence processing, IEEE Transactions on Image Processing, 1998",
            "Najman and Couprie, Building the component tree in quasi-linear time, IEEE Transactions on Image Processing, 2006",
            "Berger et al., A generic topological framework for morphological operators, 2007",
        ],
        workedExample:
            "For [3, 1, 4, 1, 5, 9, 2, 6] the peak 9 and the peak 6 merge at level 2, the peak 4 and the peak 3 join at level 1, and everything finally joins at the minimum level 1, giving a root with three children.",
    },
    id: "component-tree",
    name: "Component Tree (Max-Tree)",
    category: "tree",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { values: DEFAULT_VALUES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the signal and sort positions by decreasing value",
        "activate a position and find its active neighbor components",
        "on a slope, open a unary node above the one component",
        "at a local maximum, open a new leaf component",
        "at a saddle, open a merge node above the components it joins",
        "union the joined components under the new representative",
        "suppress unary chains to keep only maxima, saddles, and the root",
        "done: the component at the minimum value is the root",
    ],
};

export default module;
