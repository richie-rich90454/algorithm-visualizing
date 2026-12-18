/**
 * independent-contrasts.ts – Felsenstein's independent contrasts.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When species are related, their trait values are not independent, so plain
 * statistics over tips are misleading. Felsenstein's method turns the tip
 * values into a set of independent contrasts by walking the tree from the tips
 * upward. At each internal node the child values are combined into a weighted
 * mean, and each child contributes a standardized deviation, its contrast.
 * Under Brownian motion these contrasts are independent and identically
 * distributed, which makes them usable for regression and correlation tests.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n nodes
 *   Space: O(n) for the post-order and the stored estimates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The internal node being combined is YELLOW (comparing).
 *   - Finished nodes are GREEN (sorted).
 *   - The child whose contrast is being computed is CYAN (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The node estimate is the inverse-variance weighted mean of its children.
 *   - The contrasts at a node are orthogonal to the node estimate.
 *   - A star tree reduces to contrasts of the form (x_i - x_j)/sqrt(l_i + l_j).
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Task {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    traits?: Record<string, number>;
    lengths?: Record<string, number>;
}

const DEFAULT_PARENT: Record<string, string | null> = { A: "R", I: "R", B: "I", C: "I" };
const DEFAULT_IDS = ["R", "A", "I", "B", "C"];
const DEFAULT_TRAITS: Record<string, number> = { A: 10, B: 14, C: 18 };
const DEFAULT_LENGTHS: Record<string, number> = { A: 1, I: 1, B: 2, C: 2 };

/**
 * The Independent Contrasts generator.
 *
 * @param input `{ parentMap, ids, traits, lengths }` – a rooted tree with tip
 *        values and branch lengths.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT),
    );
    breakParentCycles(parentMap);
    const ids = task.ids ?? DEFAULT_IDS;
    const traits = task.traits ?? DEFAULT_TRAITS;
    const lengths = task.lengths ?? DEFAULT_LENGTHS;

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    let root = ids.find((id) => !parentMap.get(id)) ?? ids[0] ?? "R";
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent) {
            children.get(parent)?.push(id);
        } else {
            root = id;
        }
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const byId = new Map(nodes.map((node) => [node.id.slice("node-".length), node]));

    let step = 0;
    const contrasts: number[] = [];
    const frame = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
        step += 1;
        return result;
    };
    const round = (value: number): number => Math.round(value * 1000) / 1000;

    yield frame(`Attach tip values and branch lengths to ${ids.length} nodes.`, 0, {
        tips: Object.keys(traits).length,
    });

    function* process(node: string): Generator<VisualFrame, { x: number; v: number }, unknown> {
        const kids = children.get(node) ?? [];
        const entity = byId.get(node);
        if (kids.length === 0) {
            if (entity) {
                entity.state = "visited";
            }
            return { x: traits[node] ?? 0, v: 0 };
        }

        if (entity) {
            entity.state = "comparing";
        }
        yield frame(`Process internal node ${node} after its ${kids.length} children.`, 1, {
            node,
            children: kids.length,
        });

        const combined: { child: string; x: number; v: number }[] = [];
        for (const child of kids) {
            const result = yield* process(child);
            const effective = (lengths[child] ?? 1) + result.v;
            combined.push({ child, x: result.x, v: effective });
        }

        const weights = combined.map((entry) => 1 / entry.v);
        const denominator = weights.reduce((sum, weight) => sum + weight, 0);
        const estimate =
            combined.reduce((sum, entry, index) => sum + entry.x * (weights[index] as number), 0) /
            denominator;

        if (entity) {
            entity.state = "comparing";
        }
        yield frame(
            `Weight children of ${node} by inverse variance: ${combined
                .map((entry) => `${entry.child}=${round(entry.v)}`)
                .join(", ")}.`,
            2,
            {
                node,
                variances: Object.fromEntries(
                    combined.map((entry) => [entry.child, round(entry.v)]),
                ),
            },
        );
        yield frame(
            `Weighted mean at ${node} is ${round(estimate)} (variance ${round(1 / denominator)}).`,
            3,
            { node, estimate: round(estimate), variance: round(1 / denominator) },
        );

        for (let index = 0; index < combined.length; index += 1) {
            const entry = combined[index] as { child: string; x: number; v: number };
            const contrast = (entry.x - estimate) / Math.sqrt(entry.v);
            contrasts.push(contrast);
            const childEntity = byId.get(entry.child);
            if (childEntity) {
                childEntity.state = "active";
            }
            yield frame(
                `Contrast for ${entry.child}: (${round(entry.x)} - ${round(estimate)}) / sqrt(${round(entry.v)}) = ${round(contrast)}.`,
                4,
                { node, child: entry.child, contrast: round(contrast) },
            );
            if (childEntity) {
                childEntity.state = "sorted";
            }
        }

        const variance = 1 / denominator;
        if (entity) {
            entity.state = "sorted";
        }
        yield frame(
            `Replace children of ${node} by estimate ${round(estimate)} with variance ${round(variance)}.`,
            5,
            { node, estimate: round(estimate), variance: round(variance) },
        );
        return { x: estimate, v: variance };
    }

    const rootResult = yield* process(root);
    yield frame(`Independent contrasts complete: [${contrasts.map(round).join(", ")}].`, 6, {
        rootEstimate: round(rootResult.x),
        rootVariance: round(rootResult.v),
        contrasts: contrasts.map(round),
        count: contrasts.length,
    });
}

/** The Independent Contrasts module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Related species share ancestry, so their traits are correlated and cannot be treated as independent samples. Independent contrasts fix this by comparing each pair of sibling lineages at their common ancestor: the difference between their values, scaled by branch lengths, is one independent observation. Replacing siblings by their weighted mean and repeating upward produces one contrast per branch.",
        invariants: [
            "The estimate at a node is the inverse-variance weighted mean of its children.",
            "Each contrast is measured relative to that node estimate and scaled by the child's standard deviation.",
            "After a node is processed its whole subtree is summarized by one value and one variance.",
        ],
        correctness:
            "Under Brownian motion the trait values at the tips are jointly Gaussian with covariance proportional to shared path length. The transformation from tips to contrasts is a linear change of basis that diagonalizes this covariance, so the resulting contrasts are independent Gaussians with unit variance. The weighted mean is the generalized least squares estimate at each node, and the contrast divides the deviation by its standard deviation, which is exactly the normalization that makes the variance one. Induction from the tips to the root proves that every branch yields one independent standardized contrast.",
        complexityRationale:
            "Every node is visited once in post-order. Combining children at a node takes time proportional to its number of children, and each edge belongs to exactly one node, so the total work is O(n). Storing estimates, variances, and contrasts takes O(n) space.",
        uses: [
            "Comparative analysis of traits across species",
            "Correcting regressions for phylogenetic relatedness",
            "Testing for correlated evolution of continuous characters",
        ],
        references: [
            "Felsenstein, Phylogenies and the Comparative Method, American Naturalist 125 (1985)",
            "Harvey and Pagel, The Comparative Method in Evolutionary Biology, Oxford University Press 1991",
        ],
        workedExample:
            "For a tree where tips B and C (values 14 and 18, lengths 2) join at I, the weighted mean is 16 and the contrasts are -1.414 and 1.414. Node I then has variance 1. With tip A (value 10, length 1) and branch I-R of length 1, the root estimate is (10/1 + 16/2) / 1.5 = 12, giving contrasts -2 for A and 2.828 for I.",
    },
    id: "independent-contrasts",
    name: "Independent Contrasts",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: DEFAULT_PARENT,
        ids: DEFAULT_IDS,
        traits: DEFAULT_TRAITS,
        lengths: DEFAULT_LENGTHS,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "attach a trait value to every tip",
        "process internal nodes from the tips upward",
        "weight each child by the inverse of its total variance",
        "the node estimate is the weighted mean of child values",
        "each child contrast is its deviation over its standard deviation",
        "replace the children by the combined estimate and variance",
        "return every standardized contrast",
    ],
};

export default module;
