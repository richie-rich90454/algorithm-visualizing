/**
 * diffracting-tree.ts – Diffracting Tree (Counting Network)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A diffracting tree is a full binary tree of balancers. Each balancer sends
 * arriving tokens alternately to its two children, so after t arrivals its
 * outputs differ by at most one. By induction the leaves of the whole tree
 * receive counts that differ by at most one – the step property – which makes
 * the tree a simple concurrent counting network.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   One token: O(log w) balancer visits
 *   All tokens: O(t · log w)
 *   Space:      O(w)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Internal nodes are balancers, labeled with their current toggle.
 *   - Leaves are outputs, labeled with their token count.
 *   - The path of the current token is BLUE (active); the leaf it hits is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Leaf counts after t tokens are each floor(t/w) or ceil(t/w).
 *   - No token is lost: the leaf counts always sum to the number of tokens.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface TreeTask {
    width?: number;
    tokens?: number;
}

function clampWidth(input: number | undefined): number {
    const value = Math.floor(input ?? 4);
    if (value <= 2) {
        return 2;
    }
    if (value <= 4) {
        return 4;
    }
    return 8;
}

function clampTokens(input: number | undefined): number {
    return Math.max(1, Math.min(16, Math.floor(input ?? 7)));
}

function treeEntities(
    width: number,
    toggles: number[],
    counts: number[],
    path: Set<number>,
    hot: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const total = 2 * width - 1;
    for (let node = 0; node < total; node += 1) {
        const depth = Math.floor(Math.log2(node + 1));
        const parent = node === 0 ? -1 : Math.floor((node - 1) / 2);
        const isLeaf = node >= width - 1;
        const onPath = path.has(node);
        entities.push({
            id: isLeaf ? `leaf-${node - (width - 1)}` : `bal-${node}`,
            type: "node" as const,
            label: isLeaf ? String(counts[node - (width - 1)] ?? 0) : String(toggles[node] ?? 0),
            value: isLeaf ? (counts[node - (width - 1)] ?? 0) : (toggles[node] ?? 0),
            state: (node === hot
                ? "comparing"
                : isLeaf
                  ? "sorted"
                  : onPath
                    ? "active"
                    : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: parent < 0 ? "root" : isLeaf ? `bal-${parent}` : `bal-${parent}`,
                depth,
                kind: isLeaf ? "leaf" : "balancer",
                toggle: isLeaf ? 0 : (toggles[node] ?? 0),
                count: isLeaf ? (counts[node - (width - 1)] ?? 0) : 0,
            },
        });
    }
    return entities;
}

function treeEdges(width: number, path: Set<number>): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let node = 0; node < width - 1; node += 1) {
        for (const child of [2 * node + 1, 2 * node + 2]) {
            const source = `bal-${node}`;
            const target = child >= width - 1 ? `leaf-${child - (width - 1)}` : `bal-${child}`;
            edges.push({
                id: `e-${source}-${target}`,
                sourceId: source,
                targetId: target,
                label: "",
                state: path.has(node) && path.has(child) ? "active" : "idle",
                directed: true,
            });
        }
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeTask | null) ?? {};
    const width = clampWidth(task.width);
    const tokens = clampTokens(task.tokens);
    const toggles = new Array<number>(width - 1).fill(0);
    const counts = new Array<number>(width).fill(0);
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        path: Set<number> = new Set(),
        hot = -1,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const min = Math.min(...counts);
        const max = Math.max(...counts);
        return {
            stepNumber: step,
            entities: treeEntities(width, toggles, counts, path, hot),
            edges: treeEdges(width, path),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                width,
                tokensDone: counts.reduce((sum, value) => sum + value, 0),
                leafCounts: [...counts],
                min,
                max,
                smooth: max - min <= 1,
                ...extra,
            },
        };
    };

    yield frame(`A full binary tree with ${width} leaves and ${width - 1} balancers.`, 0);
    step += 1;
    yield frame("Every balancer starts with toggle 0, so the first token goes left.", 1, new Set([0]), 0);
    step += 1;

    for (let token = 0; token < tokens; token += 1) {
        if (token === 0) {
            yield frame(`Token 0 enters the root balancer.`, 2, new Set([0]), 0);
            step += 1;
        }
        let node = 0;
        const path = new Set<number>([0]);
        while (node < width - 1) {
            const direction = toggles[node] ?? 0;
            toggles[node] = direction === 0 ? 1 : 0;
            const next = 2 * node + 1 + direction;
            path.add(next);
            yield frame(
                `Balancer b${node} sends token ${token} ${direction === 0 ? "left" : "right"} and flips to ${toggles[node]}.`,
                3,
                new Set(path),
                next,
                { from: node, to: next, direction },
            );
            step += 1;
            node = next;
        }
        const leaf = node - (width - 1);
        yield frame(`Token ${token} reaches leaf ${leaf}.`, 4, new Set(path), node, { leaf });
        step += 1;
        counts[leaf] = (counts[leaf] ?? 0) + 1;
        yield frame(
            `Leaf ${leaf} now holds ${counts[leaf]} token${counts[leaf] === 1 ? "" : "s"}.`,
            5,
            new Set(path),
            node,
            { leaf },
        );
        step += 1;
    }

    const min = Math.min(...counts);
    const max = Math.max(...counts);
    yield frame(
        `Step property check: counts [${counts.join(", ")}] span ${min} to ${max}, a difference of ${max - min}.`,
        6,
        new Set(),
        -1,
        { smooth: max - min <= 1 },
    );
    step += 1;

    yield frame(
        `Done: ${tokens} token${tokens === 1 ? "" : "s"} spread over ${width} leaves as evenly as possible.`,
        7,
        new Set(),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Put a balancer at every internal node of a binary tree. A balancer alternates its arrivals between two outputs, so it splits any stream as evenly as possible. The tree repeats that split at every level, which spreads the tokens evenly across the leaves.",
        invariants: [
            "At every balancer, the two output counts differ by at most one.",
            "Every leaf count is floor(t/w) or ceil(t/w) after t tokens.",
            "The leaf counts always sum to the number of tokens routed.",
        ],
        correctness:
            "Induct on the height of a subtree. A balancer that has seen t tokens has sent ceil(t/2) to one child and floor(t/2) to the other, differing by at most one. If each child subtree distributes its input smoothly, its leaves are floor or ceil of that input. Since the two inputs differ by at most one and the leaf counts of a subtree differ by at most one, all leaves in the whole subtree differ by at most one. The root case gives the step property, and token counts are conserved because every token reaches exactly one leaf.",
        complexityRationale:
            "A token visits one balancer per level, so a token costs O(log w) and t tokens cost O(t log w). The tree has 2w-1 nodes and one toggle per balancer, O(w) space.",
        uses: [
            "Concurrent counters and shared tickets",
            "Load balancing across worker queues",
            "Parallel counting primitives in lock-free algorithms",
        ],
        references: [
            "Aspnes, Herlihy, Shavit, \"Counting Networks\", Journal of the ACM, 1994",
            "Shavit and Zemach, \"Diffracting Trees\", ACM Transactions on Computer Systems, 1996",
        ],
        workedExample:
            "With width 4 and 5 tokens the leaves end at [2, 1, 1, 1]: every count is 1 or 2, the difference is one, and the total is five. A sixth token raises the lowest leaf, giving [2, 2, 1, 1], still smooth.",
    },
    id: "diffracting-tree",
    name: "Diffracting Tree",
    category: "data-structures",
    complexity: { time: "O(t log w)", space: "O(w)" },
    defaultInput: { width: 4, tokens: 7 },
    visualType: "tree",
    run,
    pseudocode: [
        "build a full binary tree of balancers over w leaves",
        "give every balancer a toggle bit initialized to 0",
        "to route a token, start at the root balancer",
        "send the token to the toggle-selected child, then flip the toggle",
        "keep descending until a leaf is reached",
        "increment the leaf count and repeat for every token",
        "step property: leaf counts differ by at most one",
        "done: n tokens are spread as evenly as possible across w leaves",
    ],
};

export default module;
