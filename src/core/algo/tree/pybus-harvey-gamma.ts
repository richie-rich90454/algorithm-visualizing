/**
 * pybus-harvey-gamma.ts – Pybus-Harvey Gamma Statistic
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The gamma statistic summarizes the shape of a phylogeny through its
 * lineage-through-time curve. Reading a tree from the root to the present, let
 * g_j be the time during which exactly j lineages coexist. The total time
 * weighted by lineage count is T = sum of j g_j. If branching events cluster
 * near the root the curve rises early and gamma is negative; if they cluster
 * near the tips gamma is positive. A pure-birth process sits near zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – dominated by sorting the internal node ages
 *   Space: O(n) for ages, intervals, and partial sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The internal node whose age is being computed is YELLOW (comparing).
 *   - Ages that are already known are ORANGE (visited).
 *   - Nodes touched by the current lineage interval are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Branch lengths must be in time units and the tree should be ultrametric.
 *   - Gamma is invariant under uniform rescaling of all branch lengths.
 *   - A star tree with n tips has gamma = -sqrt(3 (n - 2)).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface GammaInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    branchLengths?: Record<string, number>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GammaInput | null) ?? {};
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
    const branchLengths = task.branchLengths ?? { B: 2, C: 2, D: 1, E: 1, F: 1, G: 1 };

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

    const height = new Map<string, number>();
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
    if (root) {
        visit(root);
    }
    for (const id of ids) {
        visit(id);
    }

    let step = 0;
    const highlighted = new Set<string>();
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
            } else if (highlighted.has(node.label)) {
                state = "sorted";
            } else if (height.has(node.label)) {
                state = "visited";
            }
            return {
                ...node,
                state,
                metadata: {
                    ...node.metadata,
                    age: height.get(node.label) ?? 0,
                    internal: (children.get(node.label) ?? []).length > 0,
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
            meta: { tips: ids.filter((id) => (children.get(id) ?? []).length === 0).length, ...extra },
        };
    };

    if (!root) {
        yield snap("Empty tree: the gamma statistic is 0.", 0, null, { gamma: 0 });
        return;
    }

    yield snap("Root the tree and read every branch length as elapsed time.", 0, root, { root });

    for (const u of post) {
        const kids = children.get(u) ?? [];
        if (kids.length === 0) {
            height.set(u, 0);
        } else {
            let age = 0;
            for (const child of kids) {
                age = Math.max(age, (height.get(child) ?? 0) + (branchLengths[child] ?? 1));
            }
            height.set(u, age);
        }
        if (kids.length > 0) {
            highlighted.add(u);
            yield snap(`Age of internal node ${u} is ${height.get(u) ?? 0}.`, 1, u, {
                node: u,
                age: height.get(u) ?? 0,
            });
        }
    }

    const internal = ids.filter((id) => (children.get(id) ?? []).length > 0);
    const ages = internal
        .map((id) => ({ id, age: height.get(id) ?? 0 }))
        .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id));
    yield snap(
        `Internal ages from oldest to youngest: ${ages.map((entry) => `${entry.id}=${entry.age}`).join(", ")}.`,
        2,
        null,
        { events: ages.length },
    );

    const tips = ids.filter((id) => (children.get(id) ?? []).length === 0).length;
    const g = new Array<number>(Math.max(tips + 1, 2)).fill(0);
    let lineages = children.get(root)?.length ?? 1;
    let currentAge = height.get(root) ?? 0;
    for (let i = 1; i < ages.length; i += 1) {
        const event = ages[i] as { id: string; age: number };
        g[lineages] = (g[lineages] ?? 0) + (currentAge - event.age);
        yield snap(
            `With ${lineages} lineages for ${currentAge - event.age} time units, g[${lineages}] becomes ${g[lineages]}.`,
            3,
            event.id,
            { lineages, interval: currentAge - event.age },
        );
        lineages += Math.max(0, (children.get(event.id) ?? []).length - 1);
        currentAge = event.age;
    }
    g[lineages] = (g[lineages] ?? 0) + currentAge;
    yield snap(
        `With ${lineages} lineages from age ${currentAge} to the present, g[${lineages}] becomes ${g[lineages]}.`,
        3,
        null,
        { lineages, interval: currentAge },
    );

    let T = 0;
    for (let j = 2; j <= tips; j += 1) {
        T += j * (g[j] ?? 0);
    }
    yield snap(`Total weighted time T = ${T}.`, 4, null, { T });

    const partials: number[] = [];
    let running = 0;
    for (let i = 2; i <= tips - 1; i += 1) {
        running += i * (g[i] ?? 0);
        partials.push(running);
        yield snap(`Partial sum through ${i} lineages is ${running}.`, 5, null, {
            lineages: i,
            partial: running,
        });
    }

    const n = tips;
    let gamma = 0;
    if (n >= 3 && T > 0) {
        const sum = partials.reduce((acc, value) => acc + value, 0);
        gamma =
            (sum / (n - 2) - T / 2) / (T * Math.sqrt(1 / (12 * (n - 2))));
    }
    yield snap(
        `Apply the gamma formula to ${n} tips: gamma = ${gamma.toFixed(4)}.`,
        6,
        null,
        { gamma, T },
    );
    yield snap(
        gamma < 0
            ? `Gamma is ${gamma.toFixed(4)}: branching is concentrated near the root.`
            : gamma > 0
              ? `Gamma is ${gamma.toFixed(4)}: branching is concentrated near the tips.`
              : `Gamma is ${gamma.toFixed(4)}: branching is spread evenly in time.`,
        7,
        null,
        { gamma },
    );
}

const module: AlgorithmModule = {
    id: "pybus-harvey-gamma",
    name: "Pybus-Harvey Gamma",
    category: "tree",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C" },
        ids: ["A", "B", "C", "D", "E", "F", "G"],
        branchLengths: { B: 2, C: 2, D: 1, E: 1, F: 1, G: 1 },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and read every branch length as elapsed time",
        "postorder: compute the age of every internal node",
        "sort internal node ages from oldest to youngest",
        "form interval g_j spent with exactly j lineages",
        "compute total T = sum of j times g_j",
        "accumulate the partial sums of j times g_j",
        "apply the Pybus-Harvey gamma formula",
        "return the gamma statistic",
    ],
    education: {
        intuition:
            "Watch how the number of lineages grows from the root to the present. A tree that branches early spends most of its time with many lineages; a tree that branches late spends most of its time with few. Gamma summarizes that timing in one signed number.",
        invariants: [
            "The intervals g_j partition the time from the root to the present.",
            "Lineage count increases by children minus one at each internal node.",
            "T equals the area under the lineage-through-time curve.",
        ],
        correctness:
            "The postorder pass computes each node's age as the longest path to a descendant tip, which is its branching time on an ultrametric tree. Sorting the ages and adding elapsed time at the current lineage count produces exactly the g_j intervals. The formula then compares the average cumulative lineage time, which measures how early branching happened, with half of T, the value expected when branching times are spread uniformly. Dividing by the standard deviation of that average under a pure-birth process gives the standardized gamma.",
        complexityRationale:
            "Ages take one linear traversal, the intervals take one pass over sorted events, and the sort costs O(n log n). All arrays hold at most one entry per tip.",
        uses: [
            "Testing whether a phylogeny is consistent with a constant-rate birth process",
            "Detecting an early burst of diversification",
            "Comparing clades with different diversification histories",
            "Teaching lineage-through-time plots",
        ],
        references: [
            "Pybus and Harvey, Testing Macro-evolutionary Models Using Incomplete Molecular Phylogenies, 2000",
            "Nee, May, and Harvey, The Reconstructed Evolutionary Process, 1994",
        ],
        workedExample:
            "A balanced four-tip tree with root age 3 and two node ages 1 has g2 = 2, g3 = 0, g4 = 1, so T = 8. The partial sums are 4 and 4, their average is 4, and T/2 is also 4, giving gamma = 0.",
    },
};

export default module;
