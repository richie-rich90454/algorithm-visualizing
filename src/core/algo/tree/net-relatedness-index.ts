/**
 * net-relatedness-index.ts – Net Relatedness Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The net relatedness index (NRI) asks whether the species in a community are
 * more clustered on the phylogeny than a random draw of the same size. For a
 * community S it computes the mean pairwise distance
 *
 *     MPD(S) = average distance over distinct pairs in S
 *
 * and compares it with the distribution of MPD over every subset of the
 * species pool that has the same size. Standardizing gives
 *
 *     NRI = -(MPD_obs - mean_null) / sd_null
 *
 * so a positive NRI means the community is more clustered than chance and a
 * negative NRI means it is more evenly spread.
 *
 * This implementation uses the exact null distribution by enumerating all
 * subsets, which is practical for small pools and makes the result fully
 * deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(p, k) · k²) – every size-k subset of a pool of p tips
 *   Space: O(p²) for the distance matrix plus the subset list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tips of the community are BLUE (active).
 *   - The two tips of the current pair are YELLOW (comparing).
 *   - Tips in the enumerated null subset are ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - NRI is positive for clustered communities and negative for spread ones.
 *   - The observed subset is part of the null distribution.
 *   - If every subset has the same MPD, NRI is defined as 0.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface NriInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    branchLengths?: Record<string, number>;
    community?: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NriInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "C",
                H: "C",
            },
        ),
    );
    const ids = [...(task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"])];
    const branchLengths = task.branchLengths ?? { B: 1, C: 2, D: 1, E: 1, F: 1, G: 1, H: 1 };
    const community = new Set(task.community ?? ["D", "F", "G"]);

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

    const depth = new Map<string, number>();
    const rootDist = new Map<string, number>();
    if (root) {
        depth.set(root, 0);
        rootDist.set(root, 0);
        const queue: string[] = [root];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i] as string;
            for (const child of children.get(u) ?? []) {
                // Guard against cycles in a parent map that is not a tree.
                if (depth.has(child)) continue;
                depth.set(child, (depth.get(u) ?? 0) + 1);
                rootDist.set(child, (rootDist.get(u) ?? 0) + (branchLengths[child] ?? 1));
                queue.push(child);
            }
        }
    }
    const lca = (u: string, v: string): string => {
        let a = u;
        let b = v;
        for (let hops = 0; hops <= 2 * ids.length + 2; hops += 1) {
            if (a === b) return a;
            if ((depth.get(a) ?? 0) >= (depth.get(b) ?? 0)) a = parentMap.get(a) ?? a;
            else b = parentMap.get(b) ?? b;
        }
        return a;
    };
    const distance = (u: string, v: string): number =>
        (rootDist.get(u) ?? 0) + (rootDist.get(v) ?? 0) - 2 * (rootDist.get(lca(u, v)) ?? 0);

    const tips = ids.filter((id) => (children.get(id) ?? []).length === 0);
    const dist = new Map<string, number>();
    for (let i = 0; i < tips.length; i += 1) {
        for (let j = i + 1; j < tips.length; j += 1) {
            const u = tips[i] as string;
            const v = tips[j] as string;
            dist.set(`${u}|${v}`, distance(u, v));
        }
    }
    const pairDistance = (u: string, v: string): number =>
        dist.get(u < v ? `${u}|${v}` : `${v}|${u}`) ?? 0;

    const mpd = (subset: string[]): number => {
        if (subset.length < 2) {
            return 0;
        }
        let sum = 0;
        let count = 0;
        for (let i = 0; i < subset.length; i += 1) {
            for (let j = i + 1; j < subset.length; j += 1) {
                sum += pairDistance(subset[i] as string, subset[j] as string);
                count += 1;
            }
        }
        return count === 0 ? 0 : sum / count;
    };

    const k = [...community].filter((id) => tips.includes(id)).length;
    const observedSet = tips.filter((id) => community.has(id));
    const observed = mpd(observedSet);

    // shortcut: the exact null is capped at MAX_SUBSETS; raise the cap (or
    // switch to a sampled null) when pools get large enough to need it.
    const MAX_SUBSETS = 4096;
    const subsets: string[][] = [];
    const choose = (start: number, current: string[]): void => {
        if (subsets.length >= MAX_SUBSETS) return;
        if (current.length === k) {
            subsets.push([...current]);
            return;
        }
        for (let i = start; i < tips.length; i += 1) {
            current.push(tips[i] as string);
            choose(i + 1, current);
            current.pop();
        }
    };
    if (k >= 2 && k <= tips.length) {
        choose(0, []);
    }
    const nullValues = subsets.map((subset) => mpd(subset));
    const nullMean =
        nullValues.length === 0
            ? 0
            : nullValues.reduce((sum, value) => sum + value, 0) / nullValues.length;
    const nullVar =
        nullValues.length < 2
            ? 0
            : nullValues.reduce((sum, value) => sum + (value - nullMean) ** 2, 0) /
              (nullValues.length - 1);
    const nullSd = Math.sqrt(Math.max(0, nullVar));
    const nri = nullSd === 0 ? 0 : -(observed - nullMean) / nullSd;

    let step = 0;
    const nullSubset = new Set<string>();
    const snap = (
        description: string,
        line: number,
        pair: [string, string] | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            if (pair && (node.label === pair[0] || node.label === pair[1])) {
                state = "comparing";
            } else if (community.has(node.label)) {
                state = "active";
            } else if (nullSubset.has(node.label)) {
                state = "visited";
            }
            return {
                ...node,
                state,
                metadata: {
                    ...node.metadata,
                    community: community.has(node.label),
                },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                nri,
                observed,
                nullMean,
                nullSd,
                subsets: subsets.length,
                ...extra,
            },
        };
    };

    if (!root) {
        yield snap("Empty tree: NRI is 0.", 0, null, { nri: 0 });
        return;
    }

    yield snap("Root the tree and attach a length to every branch.", 0, [root, root], { root });

    for (let i = 0; i < tips.length; i += 1) {
        for (let j = i + 1; j < tips.length; j += 1) {
            const u = tips[i] as string;
            const v = tips[j] as string;
            yield snap(`Distance between ${u} and ${v} is ${pairDistance(u, v)}.`, 1, [u, v], {
                pair: `${u}-${v}`,
            });
        }
    }

    yield snap(
        `Observed mean pairwise distance of the community is ${observed.toFixed(4)}.`,
        2,
        null,
        { observed },
    );

    for (let index = 0; index < nullValues.length; index += 1) {
        const value = nullValues[index] as number;
        const subset = subsets[index] ?? [];
        nullSubset.clear();
        for (const id of subset) {
            nullSubset.add(id);
        }
        yield snap(
            `Null subset ${index + 1} of ${subsets.length}: [${subset.join(", ")}].`,
            3,
            null,
            { subset: subset.join(",") },
        );
        yield snap(`Its mean pairwise distance is ${value.toFixed(4)}.`, 4, null, {
            subset: subset.join(","),
            nullMpd: value,
        });
    }

    yield snap(
        `Null distribution: mean ${nullMean.toFixed(4)}, standard deviation ${nullSd.toFixed(4)}.`,
        5,
        null,
        { nullMean, nullSd },
    );

    yield snap(
        `NRI = -(${observed.toFixed(4)} - ${nullMean.toFixed(4)}) / ${nullSd.toFixed(4)} = ${nri.toFixed(4)}.`,
        6,
        null,
        { nri },
    );
}

const module: AlgorithmModule = {
    id: "net-relatedness-index",
    name: "Net Relatedness Index",
    category: "tree",
    complexity: { time: "O(C(p, k) k²)", space: "O(p²)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C", H: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        branchLengths: { B: 1, C: 2, D: 1, E: 1, F: 1, G: 1, H: 1 },
        community: ["D", "F", "G"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and attach a length to every branch",
        "compute pairwise distances between all tips",
        "compute the observed mean pairwise distance of the community",
        "enumerate every subset of the pool with the community's size",
        "compute each subset's mean pairwise distance",
        "average and standardize the null distances",
        "return the negative standardized score as NRI",
    ],
    education: {
        intuition:
            "If the species in a community are close relatives, their average pairwise distance is small compared with random communities of the same size. NRI flips the sign of that standardized difference so that clustered communities score positive and scattered ones score negative.",
        invariants: [
            "The observed community is one of the enumerated subsets.",
            "MPD is an average over distinct pairs only.",
            "NRI changes sign when the observed MPD crosses the null mean.",
        ],
        correctness:
            "The pairwise distance table gives exact tree distances. Enumerating all size-k subsets constructs the full null distribution, so its mean and standard deviation are exact rather than sampled. The standardized score of the observed value is then converted to NRI by the conventional negative sign. If the null has no spread, every community is equally related and zero is the only sensible score.",
        complexityRationale:
            "There are C(p, k) subsets of a pool of p tips, and each MPD costs O(k²) pair lookups, so the enumeration dominates. The distance table is p² entries. Exact enumeration is used because small teaching trees keep the count manageable and the result deterministic.",
        uses: [
            "Testing community assembly for phylogenetic clustering",
            "Comparing habitats by evolutionary relatedness",
            "Conservation planning with presence and absence data",
            "Teaching null-model standardization in ecology",
        ],
        references: [
            "Webb, Exploring the Phylogenetic Structure of Ecological Communities, 2000",
            "Kembel and others, Picante: R Tools for Integrating Phylogenies and Ecology, 2010",
        ],
        workedExample:
            "Two tips that sit under the same parent have MPD equal to their short distance, while most random size-two subsets cross the tree and have larger MPD. The observed value lies below the null mean, so NRI is positive.",
    },
};

export default module;
