/**
 * power-domination.ts – Power Domination Number (Exact)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Power domination models placing phasor measurement units (PMUs) in a power
 * grid. A chosen vertex observes itself and all of its neighbors – the
 * domination step. After that the observation spreads by a zero-forcing rule:
 * any observed vertex with exactly one unobserved neighbor forces that
 * neighbor to become observed. A set S is a power dominating set when this
 * process eventually observes the whole graph, and the power domination number
 * is the size of the smallest such S.
 *
 * The module tries every subset in increasing size order, simulates the
 * domination and propagation for each, and returns the first size that works.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · (n + m))
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Selected vertices are PURPLE (pivot).
 *   - Observed-by-domination vertices are BLUE (visited).
 *   - Forced-by-propagation vertices are GREEN (sorted).
 *   - The forcing vertex is YELLOW (comparing) and its target ORANGE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The propagation closure is independent of the order in which forces are
 *     applied.
 *   - Every dominating set is power dominating, so γ_P ≤ γ.
 *   - On a path, one well-placed vertex suffices.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const popcount = (mask: number): number => {
    let count = 0;
    let m = mask;
    while (m > 0) {
        count += m & 1;
        m >>= 1;
    }
    return count;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E", "F"],
        E: ["D", "F"],
        F: ["D", "E"],
    };

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const adj: number[][] = Array.from({ length: n }, () => []);
    const seen = new Set<string>();
    const pairs: Array<[number, number]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        const iu = index.get(u);
        if (iu === undefined) {
            continue;
        }
        for (const v of neighbors) {
            const iv = index.get(v);
            if (iv === undefined || iu === iv) {
                continue;
            }
            const k = iu < iv ? `${iu}-${iv}` : `${iv}-${iu}`;
            if (seen.has(k)) {
                continue;
            }
            seen.add(k);
            adj[iu]?.push(iv);
            adj[iv]?.push(iu);
            pairs.push([Math.min(iu, iv), Math.max(iu, iv)]);
        }
    }

    const nodes = makeGraphNodes(labels);
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${labels[u]}-${labels[v]}`,
        sourceId: `node-${labels[u]}`,
        targetId: `node-${labels[v]}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    let step = 0;
    let selectedNow = new Set<number>();
    let coloredNow = new Set<number>();
    let forcedNow = new Set<number>();
    let forcing = -1;
    let forced = -1;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node, i) => {
            let state: VisualEntity["state"] = "unvisited";
            if (i === forcing) {
                state = "comparing";
            } else if (i === forced) {
                state = "active";
            } else if (selectedNow.has(i)) {
                state = "pivot";
            } else if (forcedNow.has(i)) {
                state = "sorted";
            } else if (coloredNow.has(i)) {
                state = "visited";
            }
            return { ...node, state };
        });
        const frameEdges: VisualEdge[] = edges.map((edge, k) => {
            const pair = pairs[k];
            if (!pair) {
                return { ...edge };
            }
            const [u, v] = pair;
            const isForceEdge = (u === forcing && v === forced) || (v === forcing && u === forced);
            const both = coloredNow.has(u) && coloredNow.has(v);
            return {
                ...edge,
                state: isForceEdge ? "comparing" : both ? "active" : "idle",
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: frameEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                colored: coloredNow.size,
                ...extra,
            },
        };
    };

    yield snap("Power domination – begin with k = 0.", 0, { k: 0 });

    if (n === 0) {
        yield snap("Empty graph – the power domination number is 0.", 7, {
            powerDominationNumber: 0,
            witness: [],
        });
        return;
    }

    let answer: number | null = null;
    let witness: number[] = [];
    // shortcut: subset search is 2^n, so cap how many subsets are simulated;
    // the default input is far below the cap.
    const MAX_SUBSETS = 4096;
    let examined = 0;
    let exhausted = false;

    const maskLimit = n >= 31 ? Number.POSITIVE_INFINITY : 1 << n;
    for (let k = 0; k <= n && answer === null && !exhausted; k += 1) {
        for (let mask = 0; mask < maskLimit; mask += 1) {
            if (popcount(mask) !== k) {
                continue;
            }
            if (examined >= MAX_SUBSETS || n >= 31) {
                exhausted = true;
                break;
            }
            examined += 1;
            const chosen: number[] = [];
            for (let i = 0; i < n; i += 1) {
                if ((mask >> i) & 1) {
                    chosen.push(i);
                }
            }
            selectedNow = new Set(chosen);
            coloredNow = new Set(chosen);
            forcedNow = new Set();
            forcing = -1;
            forced = -1;
            yield snap(`Try the ${k}-vertex set {${chosen.map((i) => labels[i]).join(", ")}}.`, 1, {
                k,
                subset: chosen.map((i) => labels[i] ?? ""),
            });

            for (const s of chosen) {
                for (const w of adj[s] ?? []) {
                    coloredNow.add(w);
                }
            }
            yield snap(
                `Dominate: observe every vertex in N[{${chosen.map((i) => labels[i]).join(", ")}}].`,
                2,
                {
                    k,
                    observed: coloredNow.size,
                },
            );

            let grew = true;
            while (grew) {
                grew = false;
                forcing = -1;
                forced = -1;
                let target = -1;
                for (let v = 0; v < n && target === -1; v += 1) {
                    if (!coloredNow.has(v)) {
                        continue;
                    }
                    const uncolored = (adj[v] ?? []).filter((w) => !coloredNow.has(w));
                    if (uncolored.length === 1) {
                        forcing = v;
                        target = uncolored[0] as number;
                    }
                }
                yield snap(
                    target === -1
                        ? "No observed vertex has exactly one unobserved neighbor."
                        : `Observed ${labels[forcing]} has exactly one unobserved neighbor ${labels[target]}.`,
                    3,
                    { k },
                );
                if (target !== -1) {
                    forced = target;
                    coloredNow.add(target);
                    forcedNow.add(target);
                    grew = true;
                    yield snap(`Force ${labels[target]} to become observed.`, 4, { k });
                }
            }
            forcing = -1;
            forced = -1;

            if (coloredNow.size === n) {
                answer = k;
                witness = chosen;
                yield snap(
                    `All vertices observed – {${chosen.map((i) => labels[i]).join(", ")}} is power dominating.`,
                    5,
                    { k, powerDominationNumber: k },
                );
                break;
            }
        }
        if (answer === null && !exhausted) {
            yield snap(`No subset of size ${k} works; raise k to ${k + 1}.`, 6, { k: k + 1 });
        }
    }

    if (answer === null) {
        yield snap(
            `Done: search capped after ${examined} subset(s) without finding a power dominating set; the number is undecided.`,
            7,
            { powerDominationNumber: "undecided", witness: [], exhausted },
        );
        return;
    }
    yield snap(
        `Done – the power domination number is ${answer}, witnessed by {${witness
            .map((i) => labels[i])
            .join(", ")}}.`,
        7,
        {
            powerDominationNumber: answer,
            witness: witness.map((i) => labels[i] ?? ""),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A PMU observes its own bus and every adjacent bus. Once those are observed, any observed bus with a single unobserved neighbor can force that neighbor to be observed too, because its state is determined by the others. The question is how few PMUs are needed to eventually observe everything.",
        invariants: [
            "Every selected vertex is observed.",
            "Every neighbor of a selected vertex is observed.",
            "A vertex added by propagation had exactly one unobserved neighbor at the moment it was forced.",
            "The final closure does not depend on the order of forcing.",
        ],
        correctness:
            "The propagation rule is exactly the zero-forcing rule applied after the initial closed neighborhood is observed, which is the definition of a power dominating set. Trying all subsets in increasing size order means the first size that succeeds is the minimum. Conversely, a subset of smaller size would have been tried earlier, so the reported number cannot be beaten.",
        complexityRationale:
            "There are 2^n subsets, and simulating domination plus propagation costs O(n + m) each. Storing the graph and the boolean sets costs O(n + m).",
        uses: [
            "PMU placement in electrical power grids",
            "Sensor selection for network state estimation",
            "Zero forcing and its graph parameters",
            "Controllability of networks",
        ],
        references: [
            "T. W. Haynes, S. M. Hedetniemi, S. T. Hedetniemi, M. A. Henning, Domination in Graphs Applied to Electric Power Networks, 2002",
            "AIM Minimum Rank – Special Graphs Work Group, Zero forcing sets and the minimum rank of graphs, 2008",
            "D. J. Brueni and L. S. Heath, The PMU placement problem, 2005",
        ],
        workedExample:
            "On a 6-vertex path, selecting the third vertex observes vertices 2, 3 and 4. Vertex 2 then forces 1, vertex 4 forces 5, and vertex 1 forces the left endpoint, so one PMU observes the whole path. On two triangles joined by a bridge, one PMU cannot spread across the bridge and two are needed.",
    },
    id: "power-domination",
    name: "Power Domination Number",
    category: "graph",
    complexity: { time: "O(2^n · (n + m))", space: "O(n + m)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B", "D"],
            D: ["C", "E", "F"],
            E: ["D", "F"],
            F: ["D", "E"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and set k ← 0",
        "for every k-element subset S of vertices",
        "mark S and all neighbors of S as observed",
        "while some observed vertex has exactly one unobserved neighbor",
        "  mark that neighbor observed",
        "if all vertices are observed, return k with witness S",
        "no subset of size k works: k ← k + 1 and repeat",
        "done: report the power domination number and a witness set",
    ],
};

export default module;
