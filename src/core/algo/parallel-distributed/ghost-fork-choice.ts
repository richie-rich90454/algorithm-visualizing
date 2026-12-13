/**
 * ghost-fork-choice.ts - GHOST Heaviest-Subtree Fork Choice
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A block tree can fork, and a node must decide which branch is canonical.
 * Longest-chain rules count only depth, so an attacker can win with many cheap
 * blocks on a light branch. GHOST instead counts the weight of an entire
 * subtree: every block in a subtree, including blocks not on the chosen path,
 * contributes its attestations. Starting at the root, the rule repeatedly
 * descends into the child with the heaviest subtree until it reaches a leaf,
 * and the path it walked is the canonical chain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V) to compute subtree weights and O(V) to walk the tree
 *   Space: O(V) for the children map and the subtree table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes show their id and, once computed, their subtree weight.
 *   - Computed nodes are blue; the current node is yellow.
 *   - The chosen child is purple and the final chain is green.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Block {
    id: string;
    parent: string | null;
    weight: number;
}

interface GhostInput {
    blocks?: unknown;
}

/** Read the block list, tolerating missing or malformed fields. */
function normalizeBlocks(raw: unknown): Block[] {
    if (!Array.isArray(raw) || raw.length === 0) {
        return [
            { id: "root", parent: null, weight: 0 },
            { id: "A", parent: "root", weight: 1 },
            { id: "A1", parent: "A", weight: 2 },
            { id: "A1a", parent: "A1", weight: 3 },
            { id: "A1b", parent: "A1", weight: 1 },
            { id: "A2", parent: "A", weight: 4 },
            { id: "B", parent: "root", weight: 2 },
            { id: "B1", parent: "B", weight: 1 },
            { id: "B2", parent: "B", weight: 5 },
            { id: "B2a", parent: "B2", weight: 2 },
        ];
    }
    const blocks: Block[] = [];
    const seen = new Set<string>();
    for (const entry of raw) {
        const record = (entry ?? {}) as { id?: unknown; parent?: unknown; weight?: unknown };
        const id = String(record.id ?? `block-${blocks.length}`);
        if (seen.has(id)) continue;
        seen.add(id);
        blocks.push({
            id,
            parent: record.parent === null || record.parent === undefined ? null : String(record.parent),
            weight: typeof record.weight === "number" && Number.isFinite(record.weight) ? record.weight : 0,
        });
    }
    return blocks;
}

interface TreeShape {
    children: Map<string, string[]>;
    byId: Map<string, Block>;
    root: string;
    depth: Map<string, number>;
}

/** Build the children map, root, and depths without following cycles. */
function buildTree(blocks: Block[]): TreeShape {
    const byId = new Map(blocks.map((block) => [block.id, block]));
    const rootBlock = blocks.find((block) => block.parent === null || !byId.has(block.parent)) ?? blocks[0];
    const root = rootBlock?.id ?? "root";
    const children = new Map<string, string[]>();
    for (const block of blocks) {
        if (block.parent === null || !byId.has(block.parent) || block.parent === block.id) continue;
        const list = children.get(block.parent) ?? [];
        list.push(block.id);
        children.set(block.parent, list);
    }
    const depth = new Map<string, number>();
    const queue: Array<{ id: string; depth: number }> = [{ id: root, depth: 0 }];
    while (queue.length > 0) {
        const current = queue.shift() as { id: string; depth: number };
        if (depth.has(current.id)) continue;
        depth.set(current.id, current.depth);
        for (const child of children.get(current.id) ?? []) {
            queue.push({ id: child, depth: current.depth + 1 });
        }
    }
    return { children, byId, root, depth };
}

/** Post-order subtree weights using only the children map. */
function subtreeWeights(tree: TreeShape): { weights: Map<string, number>; order: string[] } {
    const weights = new Map<string, number>();
    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): number => {
        if (seen.has(id)) return 0;
        seen.add(id);
        let total = tree.byId.get(id)?.weight ?? 0;
        for (const child of tree.children.get(id) ?? []) total += visit(child);
        weights.set(id, total);
        order.push(id);
        return total;
    };
    if (tree.byId.size > 0) visit(tree.root);
    return { weights, order };
}

interface NodeOptions {
    activeId?: string;
    chosenId?: string;
    path?: Set<string>;
    computed?: Set<string>;
    headId?: string;
}

function makeNodes(
    blocks: Block[],
    shape: TreeShape,
    weights: Map<string, number>,
    options: NodeOptions,
): VisualEntity[] {
    return blocks.map((block) => {
        const subtree = weights.get(block.id);
        let state: EntityState = "unvisited";
        if (options.path?.has(block.id)) {
            state = "sorted";
        } else if (block.id === options.headId) {
            state = "sorted";
        } else if (block.id === options.chosenId) {
            state = "highlight";
        } else if (block.id === options.activeId) {
            state = "active";
        } else if (options.computed?.has(block.id)) {
            state = "visited";
        }
        return {
            id: block.id,
            type: "node" as const,
            label: subtree === undefined ? block.id : `${block.id}:${subtree}`,
            value: subtree ?? block.weight,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: block.parent ?? "",
                depth: shape.depth.get(block.id) ?? 0,
                weight: block.weight,
                subtree: subtree ?? -1,
            },
        };
    });
}

function makeEdges(blocks: Block[], hot: Set<string>): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (const block of blocks) {
        if (block.parent === null) continue;
        const id = `edge-${block.parent}-${block.id}`;
        edges.push({
            id,
            sourceId: block.parent,
            targetId: block.id,
            label: "",
            state: hot.has(id) ? "active" : "idle",
            directed: true,
        });
    }
    return edges;
}

/** The GHOST fork choice generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GhostInput | null) ?? {};
    const blocks = normalizeBlocks(task.blocks);
    const shape = buildTree(blocks);
    const { weights, order } = subtreeWeights(shape);
    const computed = new Set<string>();
    const path = new Set<string>();

    let step = 0;
    const baseMeta = () => ({
        nodes: blocks.length,
        root: shape.root,
        current: "",
        chosen: "",
        head: "",
        chain: [] as string[],
        weights: Object.fromEntries([...weights.entries()]),
    });

    yield {
        stepNumber: step++,
        entities: makeNodes(blocks, shape, weights, { computed }),
        edges: makeEdges(blocks, new Set()),
        description: `Block tree with ${blocks.length} blocks rooted at ${shape.root}; subtree weights are not known yet.`,
        codeLineNumber: 0,
        layout: "tree",
        meta: baseMeta(),
    };

    for (const id of order) {
        computed.add(id);
        yield {
            stepNumber: step++,
            entities: makeNodes(blocks, shape, weights, { computed, activeId: id }),
            edges: makeEdges(blocks, new Set()),
            description: `Subtree at ${id} sums to ${weights.get(id)}: its own weight ${shape.byId.get(id)?.weight ?? 0} plus every descendant.`,
            codeLineNumber: 1,
            layout: "tree",
            meta: { ...baseMeta(), current: id, subtree: weights.get(id) ?? 0 },
        };
    }

    let current = shape.root;
    path.add(current);
    while ((shape.children.get(current) ?? []).length > 0) {
        const kids = shape.children.get(current) as string[];
        yield {
            stepNumber: step++,
            entities: makeNodes(blocks, shape, weights, { computed, activeId: current, path }),
            edges: makeEdges(blocks, new Set()),
            description: `At ${current} there are ${kids.length} child branches with subtree weights ${kids.map((kid) => `${kid}=${weights.get(kid)}`).join(", ")}.`,
            codeLineNumber: 2,
            layout: "tree",
            meta: { ...baseMeta(), current, children: kids },
        };
        let chosen = kids[0] as string;
        for (const kid of kids) {
            const best = weights.get(chosen) ?? 0;
            const value = weights.get(kid) ?? 0;
            if (value > best || (value === best && kid < chosen)) chosen = kid;
        }
        yield {
            stepNumber: step++,
            entities: makeNodes(blocks, shape, weights, { computed, activeId: current, chosenId: chosen, path }),
            edges: makeEdges(blocks, new Set([`edge-${current}-${chosen}`])),
            description: `The heaviest child of ${current} is ${chosen} with subtree weight ${weights.get(chosen)}.`,
            codeLineNumber: 3,
            layout: "tree",
            meta: { ...baseMeta(), current, chosen, chosenWeight: weights.get(chosen) ?? 0 },
        };
        current = chosen;
        path.add(current);
        yield {
            stepNumber: step++,
            entities: makeNodes(blocks, shape, weights, { computed, activeId: current, path }),
            edges: makeEdges(blocks, new Set([`edge-${shape.byId.get(current)?.parent ?? ""}-${current}`])),
            description: `Move to ${current}; the path so far is ${[...path].join(" -> ")}.`,
            codeLineNumber: 4,
            layout: "tree",
            meta: { ...baseMeta(), current, chain: [...path] },
        };
    }

    yield {
        stepNumber: step++,
        entities: makeNodes(blocks, shape, weights, { computed, path, headId: current }),
        edges: makeEdges(blocks, new Set()),
        description: `${current} has no children, so it is the canonical head.`,
        codeLineNumber: 5,
        layout: "tree",
        meta: { ...baseMeta(), head: current, chain: [...path] },
    };

    const chain = [...path];
    const hot = new Set<string>();
    for (let i = 1; i < chain.length; i += 1) hot.add(`edge-${chain[i - 1]}-${chain[i]}`);
    yield {
        stepNumber: step++,
        entities: makeNodes(blocks, shape, weights, { computed, path, headId: current }),
        edges: makeEdges(blocks, hot),
        description: `The canonical chain is ${chain.join(" -> ")}; it is the heaviest path chosen greedily from the root.`,
        codeLineNumber: 6,
        layout: "tree",
        meta: { ...baseMeta(), head: current, chain },
    };

    yield {
        stepNumber: step,
        entities: makeNodes(blocks, shape, weights, { computed, path, headId: current }),
        edges: makeEdges(blocks, hot),
        description: `Done: GHOST selects ${current} after walking ${chain.length} blocks.`,
        codeLineNumber: 7,
        layout: "tree",
        meta: { ...baseMeta(), head: current, chain, done: true },
    };
}

/** The GHOST fork choice module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Count the votes not just on a block but on everything built on top of it. A branch that many attestations point into stays heavy even if some of those votes sit on side blocks. Walk from the root into the heaviest subtree, level by level, and the leaf you reach is the head that the network should follow.",
        invariants: [
            "A subtree weight is the node weight plus the weights of all its descendants.",
            "The walk always moves to a child with maximum subtree weight.",
            "Every block in the chosen subtree contributes, whether or not it is on the chosen path.",
            "The canonical chain is exactly the path visited by the walk.",
        ],
        correctness:
            "The post-order computation gives each node the exact sum of its subtree by induction on depth, since children are finished before their parent. At each step the walk enters the child whose subtree holds at least as much weight as any sibling's, so no other branch can have more support below it. When the walk stops the node has no children and is therefore a leaf of the heaviest nested subtrees, which is the definition of the GHOST head.",
        complexityRationale:
            "Each block is visited once while summing and once at most while walking, so both phases are linear in the number of blocks. The children map, depth table, and subtree table each hold O(V) entries.",
        uses: [
            "Fork choice in Ethereum's LMD-GHOST consensus",
            "Heaviest-subtree selection in block-DAG protocols",
            "Comparing longest-chain rules with vote-weighted rules in distributed ledgers",
        ],
        references: [
            "Sompolinsky and Zohar, Secure High-Rate Transaction Processing in Bitcoin, 2015",
            "Buterin, A Next-Generation Smart Contract and Decentralized Application Platform, 2013",
            "Ethereum consensus specifications, fork-choice (LMD-GHOST) documentation",
        ],
        workedExample:
            "In the default tree the root has two children: A with subtree weight 11 and B with 10, so A wins. Under A the children weigh 6 and 4, so A1 wins, and under A1 the children weigh 3 and 1, so A1a wins. The canonical chain is root -> A -> A1 -> A1a even though B2 alone carries more weight than A1.",
    },
    id: "ghost-fork-choice",
    name: "GHOST Fork Choice",
    category: "parallel-distributed",
    complexity: { time: "O(V)", space: "O(V)" },
    defaultInput: {
        blocks: [
            { id: "root", parent: null, weight: 0 },
            { id: "A", parent: "root", weight: 1 },
            { id: "A1", parent: "A", weight: 2 },
            { id: "A1a", parent: "A1", weight: 3 },
            { id: "A1b", parent: "A1", weight: 1 },
            { id: "A2", parent: "A", weight: 4 },
            { id: "B", parent: "root", weight: 2 },
            { id: "B1", parent: "B", weight: 1 },
            { id: "B2", parent: "B", weight: 5 },
            { id: "B2a", parent: "B2", weight: 2 },
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start at the genesis root of the block tree",
        "compute every subtree weight bottom-up as the node weight plus its descendants",
        "at the current block consider each child",
        "choose the child with the largest subtree weight",
        "move to that child and repeat",
        "stop when the current block has no children",
        "the canonical chain is the path from the root to that head",
        "done: report the canonical head and chain",
    ],
};

export default module;
