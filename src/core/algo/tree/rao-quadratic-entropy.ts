/**
 * rao-quadratic-entropy.ts – Rao's Quadratic Entropy
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rao's quadratic entropy Q combines species abundances with the phylogenetic
 * distance between species. For abundances p_i that sum to one and pairwise
 * distances d_ij, it is the double sum of p_i p_j d_ij. It behaves like a
 * diversity index that counts both how many taxa are present and how far
 * apart they are: a community of close relatives has smaller Q than a
 * community of distant lineages with the same abundances.
 *
 * Because d_ii is zero, only distinct pairs contribute, and each unordered
 * pair appears twice in the double sum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) – every tip pair needs a distance
 *   Space: O(n) for parents, depths, and root distances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two tips of the current pair are YELLOW (comparing).
 *   - The path between them is BLUE (path).
 *   - Tips whose pairs are finished are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Q is nonnegative and vanishes when only one tip has abundance.
 *   - For two taxa with equal abundance and distance d, Q = d/2.
 *   - Q is invariant to the order in which pairs are visited.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface RaoInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    branchLengths?: Record<string, number>;
    abundances?: Record<string, number>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RaoInput | null) ?? {};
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
    breakParentCycles(parentMap);
    const ids = [...(task.ids ?? ["A", "B", "C", "D", "E", "F", "G"])];
    const branchLengths = task.branchLengths ?? { B: 1, C: 2, D: 1, E: 1, F: 1, G: 1 };
    const abundances = task.abundances ?? { D: 2, E: 1, F: 1, G: 2 };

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
                depth.set(child, (depth.get(u) ?? 0) + 1);
                rootDist.set(child, (rootDist.get(u) ?? 0) + (branchLengths[child] ?? 1));
                queue.push(child);
            }
        }
    }

    const tips = ids.filter((id) => (children.get(id) ?? []).length === 0);
    const raw = tips.map((id) => Math.max(0, abundances[id] ?? 0));
    const total = raw.reduce((sum, value) => sum + value, 0);
    const p = new Map<string, number>();
    tips.forEach((id, index) => {
        p.set(id, total === 0 ? 0 : (raw[index] as number) / total);
    });

    const lca = (u: string, v: string): string => {
        let a = u;
        let b = v;
        while ((depth.get(a) ?? 0) > (depth.get(b) ?? 0)) {
            a = parentMap.get(a) ?? a;
        }
        while ((depth.get(b) ?? 0) > (depth.get(a) ?? 0)) {
            b = parentMap.get(b) ?? b;
        }
        while (a !== b) {
            const pa = parentMap.get(a) ?? null;
            const pb = parentMap.get(b) ?? null;
            if (pa === null && pb === null) {
                return a;
            }
            a = pa ?? a;
            b = pb ?? b;
        }
        return a;
    };
    const distance = (u: string, v: string): number =>
        (rootDist.get(u) ?? 0) + (rootDist.get(v) ?? 0) - 2 * (rootDist.get(lca(u, v)) ?? 0);

    let step = 0;
    const pathEdges = new Set<string>();
    const done = new Set<string>();
    const snap = (
        description: string,
        line: number,
        active: [string, string] | null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = "unvisited";
            if (active && (node.label === active[0] || node.label === active[1])) {
                state = "comparing";
            } else if (done.has(node.label)) {
                state = "sorted";
            } else if (tips.includes(node.label)) {
                state = "visited";
            }
            return {
                ...node,
                state,
                metadata: {
                    ...node.metadata,
                    tip: tips.includes(node.label),
                    probability: p.get(node.label) ?? 0,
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
                    state: pathEdges.has(child) ? "path" : "idle",
                };
            }),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { tips: tips.length, ...extra },
        };
    };

    if (!root) {
        yield snap("Empty tree: Rao's quadratic entropy is 0.", 0, null, { rao: 0 });
        return;
    }

    yield snap("Attach an abundance to every tip and prepare the normalization.", 0, null, {
        taxa: tips.length,
    });
    yield snap(
        `Normalized abundances: ${tips.map((id) => `${id}=${(p.get(id) ?? 0).toFixed(3)}`).join(", ")}.`,
        1,
        null,
        { total: total === 0 ? 0 : 1 },
    );

    let rao = 0;
    for (let i = 0; i < tips.length; i += 1) {
        for (let j = i; j < tips.length; j += 1) {
            const u = tips[i] as string;
            const v = tips[j] as string;
            const d = distance(u, v);

            pathEdges.clear();
            const ancestor = lca(u, v);
            let a = u;
            let guardA = ids.length + 1;
            while (a !== ancestor && guardA > 0) {
                pathEdges.add(a);
                a = parentMap.get(a) ?? a;
                guardA -= 1;
            }
            let b = v;
            let guardB = ids.length + 1;
            while (b !== ancestor && guardB > 0) {
                pathEdges.add(b);
                b = parentMap.get(b) ?? b;
                guardB -= 1;
            }

            yield snap(`Distance between ${u} and ${v} is ${d}.`, 2, [u, v], {
                pair: `${u}-${v}`,
                distance: d,
            });

            const pu = p.get(u) ?? 0;
            const pv = p.get(v) ?? 0;
            const term = pu * pv * d;
            yield snap(
                `Product ${pu.toFixed(3)} × ${pv.toFixed(3)} × ${d} = ${term.toFixed(4)}.`,
                3,
                [u, v],
                { pair: `${u}-${v}`, term },
            );

            const contribution = i === j ? term : 2 * term;
            rao += contribution;
            yield snap(
                i === j
                    ? `Diagonal pair ${u}-${u} contributes ${contribution.toFixed(4)}.`
                    : `Distinct pair ${u}-${v} appears twice, contributing ${contribution.toFixed(4)}.`,
                4,
                [u, v],
                { pair: `${u}-${v}`, contribution, rao },
            );

            done.add(u);
            if (i !== j) {
                done.add(v);
            }
        }
    }

    yield snap(`Rao's quadratic entropy is ${rao.toFixed(4)}.`, 5, null, { rao });
}

const module: AlgorithmModule = {
    id: "rao-quadratic-entropy",
    name: "Rao's Quadratic Entropy",
    category: "tree",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
        branchLengths: { B: 1, C: 2, D: 1, E: 1, F: 1, G: 1 },
        abundances: { D: 2, E: 1, F: 1, G: 2 },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "attach relative abundances to every tip",
        "normalize abundances so they sum to one",
        "compute the phylogenetic distance for each tip pair",
        "multiply the two abundances and the pair distance",
        "add twice the product for distinct pairs to the total",
        "return Rao's quadratic entropy",
    ],
    education: {
        intuition:
            "Species abundances alone treat a community of close relatives like a community of distant ones. Rao's quadratic entropy fixes that by weighting each pair of species by both of their abundances and the evolutionary distance between them.",
        invariants: [
            "Normalized abundances sum to one.",
            "The distance from a tip to itself is zero.",
            "Each distinct unordered pair is counted twice.",
        ],
        correctness:
            "Expanding the double sum over ordered pairs groups (i,j) and (j,i) into two copies of p_i p_j d_ij, while diagonal terms vanish because d_ii is zero. The loop therefore accumulates exactly the double sum once each unordered pair is doubled, and the final total is the quadratic entropy.",
        complexityRationale:
            "There are n tips, hence n(n+1)/2 unordered pairs, and each distance is computed by walking to the lowest common ancestor in O(height). For small trees this is O(n²) time. The parent, depth, and distance tables each store one value per node.",
        uses: [
            "Measuring functional or phylogenetic diversity of communities",
            "Comparing ecosystems with both richness and evolutionary breadth",
            "Conservation prioritization",
            "Ecology teaching as a generalization of the Gini-Simpson index",
        ],
        references: [
            "Rao, Diversity and Dissimilarity Coefficients: A Unified Approach, Theoretical Population Biology, 1982",
            "Pavoine and Bonsall, Measuring Biodiversity to Explain Community Assembly: A Unified Approach, 2011",
        ],
        workedExample:
            "Two equally abundant taxa at distance 4 give Q = 2 × 0.5 × 0.5 × 4 = 2. Four equally abundant taxa with all pairwise distances 2 give Q = 12 × (1/16) × 2 = 1.5.",
    },
};

export default module;
