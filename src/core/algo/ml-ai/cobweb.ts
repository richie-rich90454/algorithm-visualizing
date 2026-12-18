/**
 * cobweb.ts - COBWEB Conceptual Clustering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * COBWEB builds a hierarchy of probabilistic concepts incrementally. Each
 * incoming instance is routed through the tree, and at every node one of four
 * operators is chosen by category utility: place the instance in an existing
 * child, create a new child, merge two children, or split a child. Category
 * utility rewards partitions whose children predict the attribute values much
 * better than the parent does, so the tree trades off within-cluster
 * homogeneity against the number of clusters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(instances * depth * children^2 * values)
 *   Space: O(nodes) for the concept tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One tree node per concept; the label shows its instance count.
 *   - Edges connect a parent concept to every child concept.
 *   - The current path is highlighted and metadata carries the chosen operator.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Counts = Map<string, number>;

interface CobwebNode {
    id: number;
    counts: Counts;
    total: number;
    children: CobwebNode[];
    depth: number;
}

interface Operator {
    score: number;
    children: CobwebNode[];
    host: CobwebNode;
    kind: string;
    line: number;
}

interface CobwebInput {
    instances: string[];
    depthLimit: number;
}

function addOne(counts: Counts, value: string): Counts {
    const copy = new Map(counts);
    copy.set(value, (copy.get(value) ?? 0) + 1);
    return copy;
}

function totalOf(counts: Counts): number {
    let total = 0;
    for (const value of counts.values()) {
        total += value;
    }
    return total;
}

function squaredProbabilities(counts: Counts): number {
    const total = totalOf(counts);
    if (total === 0) {
        return 0;
    }
    let sum = 0;
    for (const value of counts.values()) {
        sum += (value / total) * (value / total);
    }
    return sum;
}

/** Category utility of a child partition relative to a parent distribution. */
export function categoryUtility(children: Counts[], parent: Counts): number {
    const total = totalOf(parent);
    if (total === 0 || children.length === 0) {
        return 0;
    }
    const parentScore = squaredProbabilities(parent);
    let score = 0;
    for (const child of children) {
        const childTotal = totalOf(child);
        score += (childTotal / total) * (squaredProbabilities(child) - parentScore);
    }
    return score;
}

/** All nonempty proper subsets of an alphabet, as membership masks. */
function subsets(values: string[]): string[][][] {
    const result: string[][][] = [];
    const size = values.length;
    // shortcut: 2^size enumeration, capped at 16 values per node; raise only if real data needs wider alphabets.
    if (size > 16) {
        return result;
    }
    for (let mask = 1; mask < (1 << size) - 1; mask += 1) {
        const left: string[] = [];
        const right: string[] = [];
        values.forEach((value, index) => {
            if ((mask & (1 << index)) !== 0) {
                left.push(value);
            } else {
                right.push(value);
            }
        });
        if (left.length > 0 && right.length > 0) {
            result.push([left, right]);
        }
    }
    return result;
}

function splitCounts(counts: Counts, values: string[]): Counts {
    const result: Counts = new Map();
    for (const value of values) {
        const count = counts.get(value) ?? 0;
        if (count > 0) {
            result.set(value, count);
        }
    }
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<CobwebInput> | null) ?? {};
    const instances =
        Array.isArray(task.instances) && task.instances.length > 0
            ? task.instances
            : ["a", "b", "a", "a", "b", "c", "a", "c", "b", "a"];
    const depthLimit =
        typeof task.depthLimit === "number"
            ? Math.max(1, Math.min(8, Math.floor(task.depthLimit)))
            : 2;

    let nextId = 1;
    const root: CobwebNode = { id: 0, counts: new Map(), total: 0, children: [], depth: 0 };
    let step = 0;
    let activePath = new Set<number>();

    const makeNode = (counts: Counts, depth: number, children: CobwebNode[] = []): CobwebNode => ({
        id: nextId++,
        counts,
        total: totalOf(counts),
        children,
        depth,
    });

    const chooseOperator = (node: CobwebNode, value: string): Operator => {
        const parent = node.counts;
        let best: Operator = {
            score: -Infinity,
            children: node.children.slice(),
            host: node,
            kind: "none",
            line: 6,
        };

        node.children.forEach((child) => {
            const host = makeNode(addOne(child.counts, value), node.depth + 1, child.children);
            const children = node.children.map((candidate) =>
                candidate === child ? host : candidate,
            );
            const score = categoryUtility(
                children.map((candidate) => candidate.counts),
                parent,
            );
            if (score > best.score) {
                best = { score, children, host, kind: "insert", line: 2 };
            }
        });

        const created = makeNode(new Map([[value, 1]]), node.depth + 1);
        const createdChildren = [...node.children, created];
        const createdScore = categoryUtility(
            createdChildren.map((candidate) => candidate.counts),
            parent,
        );
        if (createdScore > best.score) {
            best = {
                score: createdScore,
                children: createdChildren,
                host: created,
                kind: "create",
                line: 3,
            };
        }

        for (let i = 0; i < node.children.length; i += 1) {
            for (let j = i + 1; j < node.children.length; j += 1) {
                const left = node.children[i];
                const right = node.children[j];
                if (!left || !right) {
                    continue;
                }
                const mergedCounts = new Map(left.counts);
                for (const [key, count] of right.counts) {
                    mergedCounts.set(key, (mergedCounts.get(key) ?? 0) + count);
                }
                const host = makeNode(addOne(mergedCounts, value), node.depth + 1);
                const children = node.children.filter((_, index) => index !== i && index !== j);
                children.push(host);
                const score = categoryUtility(
                    children.map((candidate) => candidate.counts),
                    parent,
                );
                if (score > best.score) {
                    best = { score, children, host, kind: "merge", line: 4 };
                }
            }
        }

        node.children.forEach((child) => {
            const values = [...child.counts.keys()];
            for (const [leftValues, rightValues] of subsets(values)) {
                const halves = [
                    splitCounts(child.counts, leftValues),
                    splitCounts(child.counts, rightValues),
                ];
                for (let pick = 0; pick < halves.length; pick += 1) {
                    const hosts = halves.map((counts, index) =>
                        makeNode(index === pick ? addOne(counts, value) : counts, node.depth + 1),
                    );
                    const children = node.children.filter((candidate) => candidate !== child);
                    children.push(...hosts);
                    const score = categoryUtility(
                        children.map((candidate) => candidate.counts),
                        parent,
                    );
                    if (score > best.score) {
                        best = {
                            score,
                            children,
                            host: hosts[pick] as CobwebNode,
                            kind: "split",
                            line: 5,
                        };
                    }
                }
            }
        });

        return best;
    };

    const flatten = (): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        let order = 0;
        const visit = (node: CobwebNode, parent: number): void => {
            const label =
                node.total === 0
                    ? "empty"
                    : [...node.counts.entries()].map(([key, count]) => `${key}:${count}`).join(" ");
            const state: EntityState = activePath.has(node.id)
                ? "comparing"
                : node.children.length === 0
                  ? "visited"
                  : "idle";
            entities.push({
                id: `node-${node.id}`,
                type: "node",
                label,
                value: node.total,
                state,
                x: node.depth,
                y: order,
                width: 0,
                height: 0,
                metadata: { depth: node.depth, parent, total: node.total },
            });
            order += 1;
            if (parent >= 0) {
                edges.push({
                    id: `edge-${parent}-${node.id}`,
                    sourceId: `node-${parent}`,
                    targetId: `node-${node.id}`,
                    label: "",
                    state: "idle",
                    directed: true,
                });
            }
            node.children.forEach((child) => visit(child, node.id));
        };
        visit(root, -1);
        return { entities, edges };
    };

    const countConcepts = (node: CobwebNode): number =>
        1 + node.children.reduce((sum, child) => sum + countConcepts(child), 0);

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const { entities, edges } = flatten();
        const rootScore = categoryUtility(
            root.children.map((child) => child.counts),
            root.counts,
        );
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                instances: instances.length,
                depthLimit,
                nodes: entities.length,
                rootCategoryUtility: rootScore,
                ...extra,
            },
        };
    };

    yield emit("Given a stream of instances and a depth limit.", 0);
    step += 1;

    for (let index = 0; index < instances.length; index += 1) {
        const value = instances[index] ?? "";
        root.counts = addOne(root.counts, value);
        root.total += 1;
        activePath = new Set([root.id]);
        yield emit(`Instance ${index} (${value}) starts at the root.`, 1, {
            instance: index,
            value,
        });
        step += 1;

        let node = root;
        while (node.depth < depthLimit) {
            const chosen = chooseOperator(node, value);
            if (chosen.kind === "none") {
                break;
            }
            if (index === 0) {
                yield emit(
                    `Existing-child placement scores ${chosen.kind === "insert" ? chosen.score.toFixed(4) : "are dominated"}.`,
                    2,
                    { operator: "insert" },
                );
                step += 1;
                yield emit(
                    `Creating a new child scores ${chosen.kind === "create" ? chosen.score.toFixed(4) : "are dominated"}.`,
                    2,
                    { operator: "create" },
                );
                step += 1;
                yield emit(
                    `Merging two children scores ${chosen.kind === "merge" ? chosen.score.toFixed(4) : "are dominated"}.`,
                    2,
                    { operator: "merge" },
                );
                step += 1;
                yield emit(
                    `Splitting a child scores ${chosen.kind === "split" ? chosen.score.toFixed(4) : "are dominated"}.`,
                    2,
                    { operator: "split" },
                );
                step += 1;
            }
            node.children = chosen.children;
            activePath.add(chosen.host.id);
            yield emit(
                `Applied ${chosen.kind} with category utility ${chosen.score.toFixed(4)}.`,
                3,
                { operator: chosen.kind, categoryUtility: chosen.score },
            );
            step += 1;
            node = chosen.host;
            yield emit(`Descended to depth ${node.depth}.`, 3, { depth: node.depth });
            step += 1;
        }
    }

    yield emit(
        `Done: ${countConcepts(root)} concepts with root category utility ${categoryUtility(
            root.children.map((child) => child.counts),
            root.counts,
        ).toFixed(4)}.`,
        4,
    );
}

const module: AlgorithmModule = {
    id: "cobweb",
    name: "COBWEB Conceptual Clustering",
    category: "ml-ai",
    complexity: { time: "O(instances * depth * children^2 * values)", space: "O(nodes)" },
    defaultInput: { instances: ["a", "b", "a", "a", "b", "c", "a", "c", "b", "a"], depthLimit: 2 },
    visualType: "tree",
    run,
    pseudocode: [
        "given a stream of instances and a depth limit",
        "for each instance, start at the root",
        "evaluate category utility of placing, creating, merging, or splitting",
        "apply the operator with the highest utility and descend, repeating to the depth limit",
        "report the tree and its root category utility",
    ],
    education: {
        intuition:
            "A good concept tree groups instances so that knowing the group tells you a lot about the attribute values, without making a new group for every instance. Category utility measures exactly that trade-off: the expected gain in predictability from the parent to the children.",
        invariants: [
            "Every node's total equals the sum of its attribute counts.",
            "The root total equals the number of instances processed so far.",
            "Children counts always sum to the parent total because the instance is placed exactly once per level.",
        ],
        correctness:
            "Each operator produces a valid partition of the node's instances, and category utility is evaluated on that partition, so the chosen operator is the greedy maximizer at that node. Because the instance is routed along exactly one path and the depth limit bounds recursion, the procedure terminates. The resulting tree is a hierarchical mixture model whose nodes store empirical attribute distributions.",
        complexityRationale:
            "At a node with c children and an alphabet of size v, insertion tries c alternatives, merging tries c^2 pairs, and splitting enumerates subsets of each child's values. Each score costs O(v), and the work repeats along the depth-limited path. The tree stores one node per concept.",
        uses: [
            "Incremental clustering of categorical data streams",
            "Concept formation and knowledge discovery",
            "Teaching unsupervised learning without a preset cluster count",
        ],
        references: [
            "Fisher, Knowledge Acquisition via Incremental Conceptual Clustering, Machine Learning 1987",
            "Gennari, Langley, and Fisher, Models of Incremental Concept Formation, Artificial Intelligence 1989",
        ],
        workedExample:
            "Feeding a, b, a, a, b keeps one child for a and one for b, because splitting them raises the squared within-cluster probabilities. When c first appears, creating a third child beats merging it into an existing one, and the root category utility records the gain.",
    },
};

export default module;
