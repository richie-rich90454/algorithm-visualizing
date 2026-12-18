/**
 * tree-l21-labeling.ts - L(2,1)-Labeling of a Tree
 *
 * An L(2,1)-labeling gives nonnegative integer labels so that adjacent nodes
 * differ by at least two and nodes at distance two get different labels. The
 * span is the largest label. A bottom-up DP with state (label of a node,
 * label of its parent) finds the minimum span and reconstructs one labeling.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface L21Input {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as L21Input | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? { B: "A", C: "A", D: "A", E: "B" }),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    for (const [child, parent] of parentMap) {
        if (parent && children.has(parent)) {
            children.get(parent)?.push(child);
        }
    }
    const root = ids.find((id) => !parentMap.get(id)) ?? ids[0] ?? "";

    const order: string[] = [];
    const visited = new Set<string>();
    const visit = (id: string): void => {
        if (visited.has(id)) return;
        visited.add(id);
        order.push(id);
        for (const child of children.get(id) ?? []) {
            visit(child);
        }
    };
    if (root !== "") {
        visit(root);
    }
    for (const id of ids) {
        if (!order.includes(id)) {
            visit(id);
        }
    }
    const postorder = [...order].reverse();
    const degree = new Map<string, number>();
    for (const id of ids) {
        degree.set(id, children.get(id)?.length ?? 0);
    }
    for (const [child, parent] of parentMap) {
        if (parent && degree.has(parent)) {
            degree.set(child, (degree.get(child) ?? 0) + (parent ? 1 : 0));
        }
    }
    const delta = Math.max(0, ...ids.map((id) => degree.get(id) ?? 0));
    const bound = delta + 3;

    const dp = new Map<string, Map<string, number>>();
    const choice = new Map<string, Map<string, string[]>>();
    const key = (label: number, parentLabel: number): string => `${label}|${parentLabel}`;

    let step = 0;
    const emit = (
        states: Record<string, EntityState>,
        description: string,
        codeLineNumber: number,
        labels?: Map<string, string>,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => {
                const id = node.id.replace("node-", "");
                return {
                    ...node,
                    label: labels?.get(id) ?? id,
                    state: states[id] ?? "idle",
                };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    if (ids.length === 0) {
        yield emit({}, "Empty tree - span 0 with no labels.", 0, undefined, { span: 0 });
        return;
    }

    yield emit(
        {},
        `Root at ${root}; maximum degree ${delta}, so labels 0..${bound} suffice.`,
        0,
        undefined,
        {
            delta,
            bound,
        },
    );

    for (const id of postorder) {
        const kids = children.get(id) ?? [];
        const startStates: Record<string, EntityState> = {};
        for (const nodeId of ids) {
            startStates[nodeId] = nodeId === id ? "active" : dp.has(nodeId) ? "visited" : "idle";
        }
        yield emit(startStates, `Process ${id} from the leaves upward.`, 1, undefined, {
            node: id,
        });

        const table = new Map<string, number>();
        const picks = new Map<string, string[]>();
        const width = bound + 1;
        const masks = 1 << width;
        for (let label = 0; label <= bound; label += 1) {
            for (let parentLabel = -1; parentLabel <= bound; parentLabel += 1) {
                if (parentLabel >= 0 && Math.abs(label - parentLabel) < 2) {
                    table.set(key(label, parentLabel), Infinity);
                    continue;
                }
                // Bottleneck assignment of distinct labels to the children.
                let assign = new Array<number>(masks).fill(Infinity);
                assign[0] = label;
                const back: Array<Map<number, { mask: number; label: number }>> = [];
                for (const child of kids) {
                    const childTable = dp.get(child) ?? new Map<string, number>();
                    const next = new Array<number>(masks).fill(Infinity);
                    const prev = new Map<number, { mask: number; label: number }>();
                    for (let mask = 0; mask < masks; mask += 1) {
                        const base = assign[mask] ?? Infinity;
                        if (!Number.isFinite(base)) {
                            continue;
                        }
                        for (let childLabel = 0; childLabel <= bound; childLabel += 1) {
                            if ((mask & (1 << childLabel)) !== 0 || childLabel === parentLabel) {
                                continue;
                            }
                            const value = childTable.get(key(childLabel, label)) ?? Infinity;
                            if (!Number.isFinite(value)) {
                                continue;
                            }
                            const nextMask = mask | (1 << childLabel);
                            const nextValue = Math.max(base, value);
                            if (nextValue < (next[nextMask] ?? Infinity)) {
                                next[nextMask] = nextValue;
                                prev.set(nextMask, { mask, label: childLabel });
                            }
                        }
                    }
                    assign = next;
                    back.push(prev);
                }
                let bestMask = -1;
                let bestValue = Infinity;
                for (let mask = 0; mask < masks; mask += 1) {
                    if ((assign[mask] ?? Infinity) < bestValue) {
                        bestValue = assign[mask] as number;
                        bestMask = mask;
                    }
                }
                table.set(key(label, parentLabel), bestMask >= 0 ? bestValue : Infinity);
                if (bestMask >= 0) {
                    const chosen: string[] = new Array(kids.length);
                    let mask = bestMask;
                    for (let i = kids.length - 1; i >= 0; i -= 1) {
                        const entry = back[i]?.get(mask);
                        if (!entry) {
                            break;
                        }
                        chosen[i] = `${kids[i]}:${entry.label}`;
                        mask = entry.mask;
                    }
                    picks.set(key(label, parentLabel), chosen);
                }
            }
        }
        dp.set(id, table);
        choice.set(id, picks);
        if (kids.length === 0) {
            continue;
        }

        let bestState = "";
        let bestValue = Infinity;
        for (const [state, value] of table) {
            if (value < bestValue) {
                bestValue = value;
                bestState = state;
            }
        }
        const [bestLabel, bestParent] = bestState.split("|").map(Number) as [number, number];
        const childStates: Record<string, EntityState> = {};
        for (const nodeId of ids) {
            childStates[nodeId] =
                nodeId === id ? "active" : kids.includes(nodeId) ? "comparing" : "visited";
        }
        const stateLabels = new Map<string, string>();
        stateLabels.set(id, `${id}:${bestLabel}/${bestParent}`);
        yield emit(
            childStates,
            `${id}: a state is (own label, parent label); ${table.size} states are stored.`,
            2,
            stateLabels,
            { node: id, states: table.size },
        );
        yield emit(
            childStates,
            `For state (${bestLabel}, ${bestParent}), each child label must differ by at least two from ${bestLabel}.`,
            3,
            stateLabels,
            { node: id, state: bestState, children: picks.get(bestState) ?? [] },
        );
        yield emit(
            childStates,
            `Distance two forbids a child from reusing the grandparent label ${bestParent < 0 ? "(none)" : bestParent}.`,
            4,
            stateLabels,
            { node: id, grandparent: bestParent },
        );
        yield emit(
            childStates,
            `The largest label needed below ${id} is ${bestValue} for this state.`,
            5,
            stateLabels,
            { node: id, best: bestValue },
        );
    }

    const rootTable = dp.get(root) ?? new Map<string, number>();
    let rootLabel = 0;
    let span = Infinity;
    for (let label = 0; label <= bound; label += 1) {
        const value = rootTable.get(key(label, -1)) ?? Infinity;
        if (value < span) {
            span = value;
            rootLabel = label;
        }
    }
    yield emit(
        {},
        `At the root, the smallest span is ${span}, achieved with root label ${rootLabel}.`,
        6,
        undefined,
        {
            span,
            rootLabel,
        },
    );

    const labels = new Map<string, number>();
    const assign = (id: string, label: number, parentLabel: number): void => {
        labels.set(id, label);
        const chosen = choice.get(id)?.get(key(label, parentLabel)) ?? [];
        for (const entry of chosen) {
            const [child, childLabel] = entry.split(":");
            assign(child as string, Number(childLabel), label);
        }
    };
    assign(root, rootLabel, -1);

    const finalLabelMap = new Map<string, string>();
    for (const id of ids) {
        finalLabelMap.set(id, `${id}:${labels.get(id) ?? 0}`);
    }
    const finalStates: Record<string, EntityState> = {};
    for (const id of ids) {
        finalStates[id] = "sorted";
    }
    yield emit(
        finalStates,
        `Minimum span ${span}: ${ids.map((id) => `${id}=${labels.get(id)}`).join(", ")}.`,
        7,
        finalLabelMap,
        {
            span,
            labels: Object.fromEntries([...labels.entries()].map(([id, label]) => [id, label])),
        },
    );
}

const module: AlgorithmModule = {
    id: "tree-l21-labeling",
    name: "L(2,1)-Labeling of a Tree",
    category: "tree",
    complexity: { time: "O(n * span^3)", space: "O(n * span^2)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "A", E: "B" },
        ids: ["A", "B", "C", "D", "E"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and find its maximum degree",
        "process nodes from leaves to root",
        "state: label of this node and label of its parent",
        "for each child, try a label two away from this node",
        "forbid the grandparent label to keep distance two distinct",
        "take the largest label used in the subtree",
        "choose the smallest span at the root",
        "reconstruct the labels from the stored choices",
    ],
    education: {
        intuition:
            "An L(2,1)-labeling is a graph coloring with two spacing rules: neighbors must be far apart (difference at least two) and distance-two nodes must not share a label. On a tree, a node only needs to remember its own label and its parent's label, because those two values determine every constraint on its children.",
        invariants: [
            "Adjacent labels differ by at least two.",
            "Nodes at distance two carry different labels.",
            "dp[v][label][parentLabel] is the smallest maximum label in v's subtree under that state.",
        ],
        correctness:
            "For fixed labels of a node and its parent, the child subtrees are independent: each child must avoid the parent's label and must differ from the node by at least two. The recurrence takes the best valid child label and the maximum over children, so by induction in postorder every state holds the exact minimum subtree span. Minimizing over root labels with no parent gives the global optimum, and the stored argmins reconstruct it.",
        complexityRationale:
            "With span bound k there are O(k^2) states per node and O(k) child labels to try, so the time is O(n * k^3) and the stored tables use O(n * k^2) space. For trees k is at most the maximum degree plus two, so k is small.",
        uses: [
            "Frequency assignment in wireless networks",
            "Channel spacing in broadcast scheduling",
            "Code assignment with interference constraints",
        ],
        references: [
            "Griggs and Yeh, Labeling Graphs with a Condition at Distance 2, SIAM Journal on Discrete Mathematics, 1992",
            "Chang and Kuo, The L(2,1)-Labeling Problem on Graphs, SIAM Journal on Discrete Mathematics, 1996",
        ],
        workedExample:
            "For a star with three leaves, the center needs a label at least two away from every leaf and the leaves are pairwise distance two, so they must all differ. Labels center 0, leaves 2, 3, 4 give span 4, matching the maximum-degree lower bound of 3 plus one.",
    },
};

export default module;
