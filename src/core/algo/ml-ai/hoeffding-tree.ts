/**
 * hoeffding-tree.ts - Hoeffding Tree (Very Fast Decision Tree)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Hoeffding tree learns a decision tree from a stream without storing the
 * stream. Each example slides down the current split tests to a leaf, and the
 * leaf accumulates class counts per attribute value. The Hoeffding bound says
 * how much an estimate of information gain can deviate from its true value
 * after n examples, so a leaf splits only when the best candidate beats the
 * runner-up by more than that bound. This makes a single pass over the data
 * almost as good as a batch tree, with high probability.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * depth * v) for n examples over v attribute values
 *   Space: O(nodes * v * c) for the class counts of c classes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each tree node is a circle; leaves show their example count.
 *   - Edges are labeled with the test taken (equals or not equals the value).
 *   - The leaf touched by the current example is highlighted.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface TreeNode {
    id: number;
    depth: number;
    counts: number[][];
    total: number;
    splitValue: number | null;
    children: [number, number] | null;
    parent: number | null;
}

/** Shannon entropy in bits of a class-count vector. */
function entropy(counts: number[]): number {
    const total = counts.reduce((sum, count) => sum + count, 0);
    if (total <= 0) {
        return 0;
    }
    let h = 0;
    for (const count of counts) {
        if (count > 0) {
            const p = count / total;
            h -= p * Math.log2(p);
        }
    }
    return h;
}

/** Total count of each class across all attribute values of a node. */
function classTotals(node: TreeNode, classes: number): number[] {
    const totals = new Array<number>(classes).fill(0);
    for (const row of node.counts) {
        for (let c = 0; c < classes; c += 1) {
            totals[c] = (totals[c] ?? 0) + (row[c] ?? 0);
        }
    }
    return totals;
}

/** Information gain of the one-vs-rest split on attribute value v. */
function gain(node: TreeNode, valueIndex: number, classes: number): number {
    const totals = classTotals(node, classes);
    const parentH = entropy(totals);
    const eq = node.counts[valueIndex] ?? new Array<number>(classes).fill(0);
    const rest = totals.map((count, c) => count - (eq[c] ?? 0));
    const n = node.total;
    if (n <= 0) {
        return 0;
    }
    const eqTotal = eq.reduce((sum, count) => sum + count, 0);
    const restTotal = rest.reduce((sum, count) => sum + count, 0);
    return parentH - (eqTotal / n) * entropy(eq) - (restTotal / n) * entropy(rest);
}

/** Assign x positions by leaf slot and y positions by depth. */
function layoutTree(nodes: TreeNode[]): Map<number, { x: number; y: number }> {
    const positions = new Map<number, { x: number; y: number }>();
    let slot = 0;
    const visit = (id: number): number => {
        const node = nodes[id];
        if (!node) {
            return 0;
        }
        let x: number;
        if (node.children) {
            const left = visit(node.children[0]);
            const right = visit(node.children[1]);
            x = (left + right) / 2;
        } else {
            x = 120 + slot * 150;
            slot += 1;
        }
        positions.set(id, { x, y: 60 + node.depth * 110 });
        return x;
    };
    visit(0);
    return positions;
}

/** Build node and edge entities for the current tree. */
function makeTree(
    nodes: TreeNode[],
    activeId: number,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const positions = layoutTree(nodes);
    const entities: VisualEntity[] = nodes.map((node) => {
        const position = positions.get(node.id) ?? { x: 0, y: 0 };
        let state: EntityState = "unvisited";
        if (node.id === activeId) {
            state = "highlight";
        } else if (node.children) {
            state = "visited";
        }
        return {
            id: `node-${node.id}`,
            type: "node" as const,
            label: node.splitValue === null ? `n=${node.total}` : `x=${node.splitValue}`,
            value: node.counts.map((row) => [...row]),
            state,
            x: position.x,
            y: position.y,
            width: 0,
            height: 0,
            metadata: { depth: node.depth, split: node.splitValue ?? -1, total: node.total },
        };
    });
    const edges: VisualEdge[] = [];
    for (const node of nodes) {
        if (!node.children) {
            continue;
        }
        edges.push({
            id: `edge-${node.id}-${node.children[0]}`,
            sourceId: `node-${node.id}`,
            targetId: `node-${node.children[0]}`,
            label: `=${node.splitValue}`,
            state: "visited",
            directed: true,
        });
        edges.push({
            id: `edge-${node.id}-${node.children[1]}`,
            sourceId: `node-${node.id}`,
            targetId: `node-${node.children[1]}`,
            label: `!=${node.splitValue}`,
            state: "visited",
            directed: true,
        });
    }
    return { entities, edges };
}

/** Learn a Hoeffding tree from a stream, emitting one frame per stage. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            examples?: Array<[number, number]>;
            delta?: number;
            gracePeriod?: number;
        } | null) ?? {};
    const examples: Array<[number, number]> = task.examples ?? [
        [0, 0],
        [1, 1],
        [2, 1],
        [0, 0],
        [1, 1],
        [2, 1],
        [0, 0],
        [1, 1],
        [2, 1],
        [0, 0],
        [1, 0],
        [2, 1],
        [0, 0],
        [1, 1],
        [2, 0],
        [0, 0],
        [1, 1],
        [2, 1],
    ];
    const delta =
        typeof task.delta === "number" && task.delta > 0 && task.delta < 1 ? task.delta : 0.1;
    const gracePeriod =
        typeof task.gracePeriod === "number" ? Math.max(1, Math.floor(task.gracePeriod)) : 5;

    const values = [...new Set(examples.map(([x]) => x))].sort((a, b) => a - b);
    const labels = [...new Set(examples.map(([, y]) => y))].sort((a, b) => a - b);
    const valueIndex = new Map(values.map((value, index) => [value, index]));
    const classIndex = new Map(labels.map((label, index) => [label, index]));
    const classes = Math.max(1, labels.length);
    const valuesCount = Math.max(1, values.length);

    const emptyCounts = (): number[][] =>
        Array.from({ length: valuesCount }, () => new Array<number>(classes).fill(0));

    const nodes: TreeNode[] = [
        {
            id: 0,
            depth: 0,
            counts: emptyCounts(),
            total: 0,
            splitValue: null,
            children: null,
            parent: null,
        },
    ];

    const route = (x: number): number => {
        let id = 0;
        let guard = 0;
        while (guard < nodes.length) {
            const node = nodes[id];
            if (!node || node.splitValue === null || !node.children) {
                return id;
            }
            id = x === node.splitValue ? node.children[0] : node.children[1];
            guard += 1;
        }
        return id;
    };

    let step = 0;
    let splits = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        activeId: number,
        extra: Record<string, MetaValue>,
    ): VisualFrame => {
        const tree = makeTree(nodes, activeId);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: tree.entities,
            edges: tree.edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                splits,
                leaves: nodes.filter((node) => node.children === null).length,
                activeLeaf: activeId,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Start with a single root leaf over ${values.length} attribute value(s) and ${classes} class(es).`,
        0,
        0,
        { delta, gracePeriod },
    );

    for (let i = 0; i < examples.length; i += 1) {
        const example = examples[i] ?? [0, 0];
        const x = example[0];
        const y = example[1];
        const v = valueIndex.get(x) ?? 0;
        const c = classIndex.get(y) ?? 0;
        const leafId = route(x);
        const leaf = nodes[leafId];

        yield emit(`Example ${i + 1}: begin processing (x = ${x}, class = ${y}).`, 1, leafId, {
            example: i + 1,
            x,
            label: y,
        });

        yield emit(`Routed the example down the split tests to leaf ${leafId}.`, 1, leafId, {
            example: i + 1,
            x,
            label: y,
            leafId,
        });

        if (leaf) {
            leaf.counts[v] = leaf.counts[v] ?? new Array<number>(classes).fill(0);
            const row = leaf.counts[v] ?? [];
            row[c] = (row[c] ?? 0) + 1;
            leaf.counts[v] = row;
            leaf.total += 1;
        }

        yield emit(`Updated leaf ${leafId} to ${leaf?.total ?? 0} examples.`, 2, leafId, {
            example: i + 1,
            x,
            label: y,
            leafTotal: leaf?.total ?? 0,
        });

        yield emit(
            `Recomputed the information gain of every candidate one-vs-rest split at leaf ${leafId}.`,
            2,
            leafId,
            { example: i + 1, leafTotal: leaf?.total ?? 0 },
        );

        let bestGain = 0;
        let secondGain = 0;
        let bestValue = 0;
        if (leaf) {
            for (let vi = 0; vi < valuesCount; vi += 1) {
                const g = gain(leaf, vi, classes);
                if (g > bestGain) {
                    secondGain = bestGain;
                    bestGain = g;
                    bestValue = vi;
                } else if (g > secondGain) {
                    secondGain = g;
                }
            }
        }

        yield emit(
            `Best gain ${bestGain.toFixed(4)} on value ${values[bestValue] ?? 0}; second best ${secondGain.toFixed(4)}.`,
            3,
            leafId,
            { example: i + 1, bestGain, secondGain, bestValue: values[bestValue] ?? 0 },
        );

        const n = leaf?.total ?? 0;
        const range = Math.log2(Math.max(2, classes));
        const epsilon = n > 0 ? Math.sqrt((range * range * Math.log(1 / delta)) / (2 * n)) : 1;

        yield emit(
            `Hoeffding bound after ${n} examples: epsilon = ${epsilon.toFixed(4)}.`,
            3,
            leafId,
            { example: i + 1, epsilon, leafTotal: n },
        );

        const shouldSplit =
            leaf !== null &&
            leaf.splitValue === null &&
            n >= gracePeriod &&
            bestGain - secondGain > epsilon;

        yield emit(
            shouldSplit
                ? `Gain difference ${(bestGain - secondGain).toFixed(4)} exceeds epsilon ${epsilon.toFixed(4)}: split.`
                : `Gain difference ${(bestGain - secondGain).toFixed(4)} does not exceed epsilon ${epsilon.toFixed(4)}: keep the leaf.`,
            4,
            leafId,
            { example: i + 1, epsilon, bestGain, secondGain, decision: shouldSplit },
        );

        if (shouldSplit && leaf) {
            const vBest = bestValue;
            const eqCounts = emptyCounts();
            eqCounts[vBest] = [...(leaf.counts[vBest] ?? new Array<number>(classes).fill(0))];
            const restCounts = emptyCounts();
            for (let vi = 0; vi < valuesCount; vi += 1) {
                if (vi !== vBest) {
                    restCounts[vi] = [...(leaf.counts[vi] ?? new Array<number>(classes).fill(0))];
                }
            }
            const eqId = nodes.length;
            const restId = eqId + 1;
            const eqTotal = eqCounts.reduce((sum, row) => sum + row.reduce((a, b) => a + b, 0), 0);
            const restTotal = restCounts.reduce(
                (sum, row) => sum + row.reduce((a, b) => a + b, 0),
                0,
            );
            leaf.splitValue = values[vBest] ?? 0;
            leaf.children = [eqId, restId];
            nodes.push({
                id: eqId,
                depth: leaf.depth + 1,
                counts: eqCounts,
                total: eqTotal,
                splitValue: null,
                children: null,
                parent: leaf.id,
            });
            nodes.push({
                id: restId,
                depth: leaf.depth + 1,
                counts: restCounts,
                total: restTotal,
                splitValue: null,
                children: null,
                parent: leaf.id,
            });
            splits += 1;
            yield emit(
                `Replaced leaf ${leafId} with a test on x = ${leaf.splitValue}; two new leaves hold ${eqTotal} and ${restTotal} examples.`,
                4,
                leaf.id,
                { example: i + 1, splitValue: leaf.splitValue },
            );
        } else {
            yield emit(`Leaf ${leafId} stays a leaf and keeps accumulating examples.`, 4, leafId, {
                example: i + 1,
            });
        }
    }

    const root = nodes[0];
    const rootCounts = root ? classTotals(root, classes) : new Array<number>(classes).fill(0);
    const leaves = nodes.filter((node) => node.children === null);
    const leafTotals = leaves.map((node) => node.total);
    const leafClassCounts = new Array<number>(classes).fill(0);
    for (const leaf of leaves) {
        const totals = classTotals(leaf, classes);
        for (let c = 0; c < classes; c += 1) {
            leafClassCounts[c] = (leafClassCounts[c] ?? 0) + (totals[c] ?? 0);
        }
    }
    const covered = leafTotals.reduce((sum, value) => sum + value, 0);

    yield emit(
        `Done: ${nodes.length} nodes, ${splits} split(s), ${leafTotals.length} leaves covering ${covered} examples.`,
        5,
        0,
        {
            rootCounts: [...rootCounts],
            leafClassCounts,
            leafTotals,
            totalExamples: covered,
        },
    );
}

/** The Hoeffding tree module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A batch decision tree needs all the data before it can decide where to split. A Hoeffding tree instead watches a stream and asks: is the best split clearly better than the runner-up? The Hoeffding bound turns the observed counts into a confidence interval on the true gain difference, so once the gap is wider than the interval the choice is safe with high probability, and the leaf can split without ever revisiting old examples.",
        invariants: [
            "Each example is counted in exactly one leaf before any split.",
            "A node's counts equal the sum of its children's counts right after a split.",
            "A leaf splits only when its example count reaches the grace period and the best gain exceeds the second best by more than epsilon.",
        ],
        correctness:
            "For a bounded random variable in [0, R], Hoeffding's inequality states that after n independent observations the sample mean differs from its expectation by more than epsilon with probability at most exp(-2 n epsilon^2 / R^2). Information gain is bounded by log2(c) for c classes, so choosing epsilon = sqrt(log2(c)^2 ln(1/delta) / (2n)) makes the probability of a wrong split at most delta. Applying the union bound over the nodes of the tree keeps the whole tree correct with probability at least 1 - delta.",
        complexityRationale:
            "Routing one example costs one comparison per level, and updating a leaf costs O(v * c) for v values and c classes. The tree stores counts only, never examples, so memory grows with the number of nodes rather than the stream length.",
        uses: [
            "Mining high-volume streams such as network logs or sensor feeds",
            "Incremental learning where old data cannot be stored or revisited",
            "A lightweight model for edge devices with limited memory",
        ],
        references: [
            "Domingos, Hulten, Mining High-Speed Data Streams, KDD 2000",
            "Hulten, Spencer, Domingos, Mining Time-Changing Data Streams, KDD 2001",
            "Hoeffding, Probability Inequalities for Sums of Bounded Random Variables, 1963",
        ],
        workedExample:
            "Suppose a leaf has seen ten examples with value 0 in six of them: four of class 0 and two of class 1, while value 1 holds three class 1 and one class 0. The one-vs-rest gain for value 0 is about 0.09 and for value 1 about 0.05. With delta = 0.1 the bound at n = 10 is about 0.34, far wider than the 0.04 gap, so the leaf keeps accumulating rather than splitting on noise.",
    },
    id: "hoeffding-tree",
    name: "Hoeffding Tree",
    category: "ml-ai",
    complexity: { time: "O(n * depth * v)", space: "O(nodes * v * c)" },
    defaultInput: {
        examples: [
            [0, 0],
            [1, 1],
            [2, 1],
            [0, 0],
            [1, 1],
            [2, 1],
            [0, 0],
            [1, 1],
            [2, 1],
            [0, 0],
            [1, 0],
            [2, 1],
            [0, 0],
            [1, 1],
            [2, 0],
            [0, 0],
            [1, 1],
            [2, 1],
        ],
        delta: 0.1,
        gracePeriod: 5,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize the tree with a single root leaf",
        "for each streaming example, route it down the split tests to a leaf",
        "update the leaf's class counts and compute the information gain of every candidate split",
        "take the best and second best gains and compute epsilon = sqrt(log2(c)^2 ln(1/delta) / (2n))",
        "if best - second > epsilon replace the leaf with a test on the best value, else keep it",
        "done: return the learned tree",
    ],
};

export default module;
