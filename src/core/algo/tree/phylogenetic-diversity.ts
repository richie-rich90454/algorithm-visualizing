/**
 * phylogenetic-diversity.ts – Faith's Phylogenetic Diversity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Phylogenetic diversity (PD) measures how much evolutionary history a set of
 * taxa represents. On a rooted tree with branch lengths it is the total length
 * of the minimal subtree that connects the chosen tips to the root: a branch
 * counts exactly once if at least one chosen tip lies below it.
 *
 * PD is the standard currency of conservation planning, where saving a set of
 * species is valued by the amount of the tree of life it preserves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one postorder pass
 *   Space: O(n) for children, marks, and the running total
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Chosen tips are BLUE (active).
 *   - Nodes with a chosen tip below are ORANGE (visited).
 *   - Included branches are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - PD is monotone: adding a taxon never decreases it.
 *   - PD of all tips equals the total tree length.
 *   - PD of one tip is its distance to the root.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface PdInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    branchLengths?: Record<string, number>;
    taxa?: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PdInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "C",
            },
        ),
    );
    const ids = [...(task.ids ?? ["A", "B", "C", "D", "E", "F", "G"])];
    const branchLengths = task.branchLengths ?? { B: 1, C: 2, D: 1, E: 1, F: 1, G: 1 };
    const taxa = new Set(task.taxa ?? ["D", "F", "G"]);

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids).map((edge) => {
        const child = edge.targetId.replace("node-", "");
        return { ...edge, label: String(branchLengths[child] ?? 1) };
    });

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && children.has(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        ids.find((id) => {
            const parent = parentMap.get(id) ?? null;
            return parent === null || !ids.includes(parent);
        }) ?? ids[0];

    const chosen = new Set<string>();
    for (const id of ids) {
        if ((children.get(id) ?? []).length === 0 && taxa.has(id)) {
            chosen.add(id);
        }
    }

    const below = new Set<string>();
    const included = new Set<string>();
    let total = 0;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: string | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            if (node.label === active) {
                state = "comparing";
            } else if (chosen.has(node.label)) {
                state = "active";
            } else if (below.has(node.label)) {
                state = "visited";
            }
            return {
                ...node,
                state,
                metadata: {
                    ...node.metadata,
                    chosen: chosen.has(node.label),
                    below: below.has(node.label),
                    included: included.has(node.label),
                },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => {
                const child = edge.targetId.replace("node-", "");
                return {
                    ...edge,
                    state: included.has(child) ? "sorted" : below.has(child) ? "visited" : "idle",
                };
            }),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { selected: chosen.size, pd: total, ...extra },
        };
    };

    if (!root) {
        yield snap("Empty tree: phylogenetic diversity is 0.", 0, null, { pd: 0 });
        return;
    }

    yield snap("Root the tree and attach a length to every branch.", 0, root, { root });

    for (const id of ids) {
        if (chosen.has(id)) {
            below.add(id);
            yield snap(`Tip ${id} is in the target set.`, 1, id, { tip: id });
        }
    }

    const post: string[] = [];
    const visited = new Set<string>();
    const visit = (u: string): void => {
        if (visited.has(u)) {
            return;
        }
        visited.add(u);
        for (const child of children.get(u) ?? []) {
            visit(child);
        }
        post.push(u);
    };
    visit(root);
    for (const id of ids) {
        visit(id);
    }

    for (const u of post) {
        let mark = below.has(u);
        for (const child of children.get(u) ?? []) {
            mark = mark || below.has(child);
        }
        if (mark) {
            below.add(u);
        }
        yield snap(
            `Postorder at ${u}: ${mark ? "a chosen tip lies below" : "no chosen tip lies below"}.`,
            2,
            u,
            { node: u, mark },
        );
    }

    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent === null) {
            continue;
        }
        const length = branchLengths[id] ?? 1;
        if (below.has(id)) {
            included.add(id);
            total += length;
            yield snap(
                `Branch ${parent}–${id} is on a path to a chosen tip; add length ${length}.`,
                3,
                id,
                { edge: `${parent}-${id}`, length },
            );
            yield snap(
                `Running phylogenetic diversity is ${total}.`,
                4,
                id,
                { pd: total },
            );
        } else {
            yield snap(
                `Branch ${parent}–${id} has no chosen descendant; skip it.`,
                3,
                id,
                { edge: `${parent}-${id}`, length },
            );
        }
    }

    yield snap(
        `Phylogenetic diversity of the selected taxa is ${total}.`,
        5,
        null,
        { pd: total },
    );
}

const module: AlgorithmModule = {
    id: "phylogenetic-diversity",
    name: "Phylogenetic Diversity",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
        branchLengths: { B: 1, C: 2, D: 1, E: 1, F: 1, G: 1 },
        taxa: ["D", "F", "G"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and attach a length to every branch",
        "mark each tip that belongs to the target set",
        "postorder: does any selected tip lie below this node",
        "include a branch when its descendant set intersects the target",
        "add the included branch lengths to the diversity",
        "return the phylogenetic diversity of the set",
    ],
    education: {
        intuition:
            "Color the chosen tips and then walk upward. Every branch that leads to at least one colored tip is part of the story the chosen species share, so its length is counted once. The result is the size of the smallest subtree that holds the whole selection.",
        invariants: [
            "A node is marked exactly when one of its descendants is chosen.",
            "Each branch is counted at most once.",
            "The marked set is closed under taking ancestors.",
        ],
        correctness:
            "The postorder mark is true for a node precisely when its descendant tips include a chosen one, because it ORs the children's marks with the node's own mark. A branch lies in the minimal connecting subtree exactly when it has a chosen descendant. Summing those lengths therefore gives the subtree's total length, which is the definition of phylogenetic diversity.",
        complexityRationale:
            "Every node is visited once in the postorder and every branch once in the accumulation, so time is linear. The children map, the mark set, and the included set each hold at most one entry per node.",
        uses: [
            "Conservation prioritization on the tree of life",
            "Comparing the evolutionary breadth of communities",
            "Selecting taxa to maximize preserved history",
            "Measuring the impact of species loss",
        ],
        references: [
            "Faith, Conservation Evaluation and Phylogenetic Diversity, Biological Conservation, 1992",
            "Steel, Phylogenetic Diversity and the Greedy Algorithm, 2005",
        ],
        workedExample:
            "If D and F are chosen under separate clades and G is a sibling of F, the branches on the paths from the root to D, F, and G are counted once each. The two stem branches are shared, so the total is smaller than the sum of the three root distances.",
    },
};

export default module;
