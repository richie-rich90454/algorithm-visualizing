/**
 * unifrac-distance.ts – UniFrac Distance Between Two Communities
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * UniFrac compares two communities of organisms using a phylogenetic tree.
 * Every branch is assigned a length, and the two tip sets are pushed down the
 * tree: a branch that lies below tips of only one community is unique to that
 * community, while a branch below tips of both is shared. The unweighted
 * distance is the unique length divided by the length of the union of the two
 * communities' trees.
 *
 * Identical communities share everything and score 0; communities on disjoint
 * tips score their private branches divided by everything they jointly cover.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one postorder pass over the tree
 *   Space: O(n) for children, labels, and totals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tips of sample A are BLUE (active), tips of sample B are ORANGE (visited).
 *   - Shared branches are GREEN (sorted).
 *   - Branches unique to one sample are YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The distance is symmetric in the two samples.
 *   - It is always between 0 and 1.
 *   - An empty sample leaves the other sample's branches all unique.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface UnifracInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    branchLengths?: Record<string, number>;
    sampleA?: string[];
    sampleB?: string[];
}

const A = 1;
const B = 2;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as UnifracInput | null) ?? {};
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
    const sampleA = new Set(task.sampleA ?? ["D", "F"]);
    const sampleB = new Set(task.sampleB ?? ["E", "G"]);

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

    const tipMask = new Map<string, number>();
    for (const id of ids) {
        if ((children.get(id) ?? []).length > 0) {
            continue;
        }
        let mask = 0;
        if (sampleA.has(id)) {
            mask |= A;
        }
        if (sampleB.has(id)) {
            mask |= B;
        }
        tipMask.set(id, mask);
    }

    const below = new Map<string, number>();
    let uniqueA = 0;
    let uniqueB = 0;
    let shared = 0;
    let union = 0;
    let totalTree = 0;
    let edgeState = new Map<string, EntityState>();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        active: string | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const mask = below.get(node.label) ?? tipMask.get(node.label) ?? 0;
            let state: EntityState = "unvisited";
            if (node.label === active) {
                state = "comparing";
            } else if ((mask & A) !== 0 && (mask & B) !== 0) {
                state = "sorted";
            } else if ((mask & A) !== 0) {
                state = "active";
            } else if ((mask & B) !== 0) {
                state = "visited";
            }
            return {
                ...node,
                state,
                metadata: {
                    ...node.metadata,
                    inA: (mask & A) !== 0,
                    inB: (mask & B) !== 0,
                },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => {
                const child = edge.targetId.replace("node-", "");
                return { ...edge, state: edgeState.get(child) ?? "idle" };
            }),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                unifrac: union === 0 ? 0 : (uniqueA + uniqueB) / union,
                uniqueA,
                uniqueB,
                shared,
                union,
                totalTree,
                ...extra,
            },
        };
    };

    if (!root) {
        yield snap("Empty tree: the UniFrac distance is 0.", 0, null, { unifrac: 0 });
        return;
    }

    yield snap("Root the tree and attach a length to every branch.", 0, root, { root });

    for (const id of ids) {
        const mask = tipMask.get(id);
        if (mask !== undefined) {
            below.set(id, mask);
            yield snap(
                `Tip ${id} belongs to ${mask === A ? "sample A" : mask === B ? "sample B" : mask === (A | B) ? "both samples" : "neither sample"}.`,
                1,
                id,
                { tip: id, mask },
            );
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
        let mask = below.get(u) ?? 0;
        for (const child of children.get(u) ?? []) {
            mask |= below.get(child) ?? 0;
        }
        below.set(u, mask);
        yield snap(
            `Postorder at ${u}: sample labels below are ${mask === 0 ? "none" : `${(mask & A) !== 0 ? "A" : ""}${(mask & B) !== 0 ? "B" : ""}`}.`,
            2,
            u,
            { node: u, mask },
        );
    }

    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent === null) {
            continue;
        }
        const length = branchLengths[id] ?? 1;
        const mask = below.get(id) ?? 0;
        const inA = (mask & A) !== 0;
        const inB = (mask & B) !== 0;
        totalTree += length;
        let kind: string;
        if (inA && inB) {
            shared += length;
            union += length;
            kind = "shared";
            edgeState.set(id, "sorted");
        } else if (inA || inB) {
            if (inA) {
                uniqueA += length;
            } else {
                uniqueB += length;
            }
            union += length;
            kind = inA ? "unique to A" : "unique to B";
            edgeState.set(id, "comparing");
        } else {
            kind = "outside the samples";
            edgeState.set(id, "idle");
        }
        yield snap(
            `Branch ${parent}–${id} (length ${length}) is ${kind}.`,
            3,
            id,
            { edge: `${parent}-${id}`, length, kind },
        );
        if (inA || inB) {
            yield snap(
                `Update totals after ${parent}–${id}: unique ${uniqueA + uniqueB}, shared ${shared}, union ${union}.`,
                4,
                id,
                { uniqueA, uniqueB, shared, union },
            );
            yield snap(
                `Union length is now ${union}; the tree length seen so far is ${totalTree}.`,
                5,
                id,
                { union, totalTree },
            );
        }
    }

    const distance = union === 0 ? 0 : (uniqueA + uniqueB) / union;
    yield snap(
        `Divide unique length ${uniqueA + uniqueB} by union length ${union}: ${distance.toFixed(4)}.`,
        6,
        null,
        { unifrac: distance },
    );
    yield snap(
        `UniFrac distance between the two samples is ${distance.toFixed(4)}.`,
        7,
        null,
        { unifrac: distance, uniqueA, uniqueB, shared, union },
    );
}

const module: AlgorithmModule = {
    id: "unifrac-distance",
    name: "UniFrac Distance",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
        branchLengths: { B: 1, C: 2, D: 1, E: 1, F: 1, G: 1 },
        sampleA: ["D", "F"],
        sampleB: ["E", "G"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and attach a length to every branch",
        "label each tip as sample A, sample B, or both",
        "postorder: OR the sample labels below every node",
        "classify each branch by the labels below it",
        "add branch length to the unique total when only one sample is below",
        "add branch length to the union total when any sample is below",
        "divide the unique total by the union total",
        "return the UniFrac distance between the samples",
    ],
    education: {
        intuition:
            "Think of the two communities as two colors painted on the tips of a tree. A branch is shared if both colors reach it from below, and private if only one does. UniFrac asks how much of the jointly occupied tree is private to one side.",
        invariants: [
            "A node's label is the OR of its children's labels.",
            "Every branch below tips of both samples is counted as shared.",
            "The union total is the sum of lengths of branches with at least one sample below.",
            "The distance is unchanged when the two samples are swapped.",
        ],
        correctness:
            "The postorder pass computes exactly which samples occur below each node, because a node's descendants are the union of its children's descendants plus itself. A branch is therefore classified correctly as private or shared. Summing private lengths in the numerator and all occupied lengths in the denominator gives the fraction of the joint tree that is private, which is the unweighted UniFrac definition.",
        complexityRationale:
            "Each node and each branch is processed once, so the running time is linear in the number of nodes. The children lists and the label map each use linear space.",
        uses: [
            "Comparing microbial communities from different body sites",
            "Measuring beta diversity in ecology",
            "Clustering samples by shared evolutionary history",
            "Quality control of sequencing studies",
        ],
        references: [
            "Lozupone and Knight, UniFrac: a New Phylogenetic Method for Comparing Microbial Communities, 2005",
            "Lozupone, Hamady, Kelley, and Knight, Quantitative and Qualitative Beta Diversity Measures, 2007",
        ],
        workedExample:
            "On a tree where sample A owns two tips under one clade and sample B owns two tips under another, the four tip branches are private (two per sample) and the two stem branches are shared. With all lengths 1, the distance is (2+2)/(2+2+2) = 2/3.",
    },
};

export default module;
