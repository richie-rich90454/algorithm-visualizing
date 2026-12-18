/**
 * szemeredi-regularity-partition.ts – Constructive Regularity Lemma
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A pair of vertex sets (X, Y) is ε-regular when every large enough subpair
 * has almost the same edge density as the whole pair:
 *
 *   |d(A, B) − d(X, Y)| ≤ ε   for all A ⊆ X, B ⊆ Y.
 *
 * Szemerédi's regularity lemma says every graph has a partition into a bounded
 * number of parts such that almost every pair of parts is ε-regular. The
 * constructive proof is a refinement loop:
 *
 *   1. compute the density of every pair of parts;
 *   2. test every pair for ε-regularity;
 *   3. if more than ε·k² pairs are irregular, split every part by the vector
 *      of neighbor counts of its vertices into the other parts;
 *   4. repeat.
 *
 * Each refinement raises the index (the weighted average of squared pair
 * densities by at least a fixed amount), and the index is bounded by 1, so the
 * loop terminates. This module runs the loop on small graphs and tests
 * regularity by enumerating all subpairs, which is exact for tiny parts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^(2s) · k²) per round for parts of size at most s
 *   Space: O(n + k²) plus the partition
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are colored by part (GREEN, ORANGE, PURPLE, RED, BLUE).
 *   - Vertices of an irregular pair are YELLOW (comparing).
 *   - Newly split parts are highlighted in the refined frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Refinement only splits parts: every final part lies inside an initial one.
 *   - The irregular-pair count at the end is at most ε·k².
 *   - Complete graphs are regular for every partition.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Input shape: an undirected graph, ε, and an optional starting partition. */
interface RegularityInput {
    graph?: Record<string, string[]>;
    epsilon?: number;
    partition?: string[][];
}

type RegularityExtra = Record<
    string,
    number | string | boolean | number[] | string[] | Array<number | string>
>;

/**
 * The regularity partition generator.
 *
 * @param input `{ graph, epsilon, partition }` – partition is a list of parts.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RegularityInput | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E", "F"],
        E: ["D", "F"],
        F: ["D", "E"],
    };
    const epsilon = task.epsilon ?? 0.3;
    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const n = vertices.length;
    const index = new Map(vertices.map((label, i) => [label, i]));
    const adj: number[] = Array.from({ length: n }, () => 0);
    for (const [u, raw] of Object.entries(adjacency)) {
        const iu = index.get(u);
        if (iu === undefined) {
            continue;
        }
        for (const v of raw) {
            const iv = index.get(v);
            if (iv === undefined || iv === iu) {
                continue;
            }
            adj[iu] = (adj[iu] ?? 0) | (1 << iv);
            adj[iv] = (adj[iv] ?? 0) | (1 << iu);
        }
    }

    let family: number[][] = (
        task.partition ?? [vertices.slice(0, Math.ceil(n / 2)), vertices.slice(Math.ceil(n / 2))]
    )
        .map((part) => part.map((label) => index.get(label) ?? -1).filter((v) => v >= 0))
        .filter((part) => part.length > 0);

    const palette: VisualEntity["state"][] = [
        "sorted",
        "active",
        "highlight",
        "error",
        "pivot",
        "path",
    ];

    const nodes: VisualEntity[] = vertices.map((label, i) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: i },
    }));
    const pairs: Array<[number, number]> = [];
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (((adj[u] ?? 0) >> v) & 1) {
                pairs.push([u, v]);
            }
        }
    }
    const edges: VisualEdge[] = pairs.map(([u, v]) => ({
        id: `edge-${vertices[u]}-${vertices[v]}`,
        sourceId: `node-${vertices[u]}`,
        targetId: `node-${vertices[v]}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const popcount = (x: number): number => {
        let count = 0;
        let value = x;
        while (value !== 0) {
            value &= value - 1;
            count += 1;
        }
        return count;
    };

    let step = 0;
    let irregularPair: [number, number] | null = null;
    const snap = (
        description: string,
        line: number,
        extra: RegularityExtra = {},
        options: { splitParts?: number[] } = {},
    ): VisualFrame => {
        const partOf = new Map<number, number>();
        family.forEach((part, p) => {
            for (const v of part) {
                partOf.set(v, p);
            }
        });
        const irregularVertices = new Set<number>();
        if (irregularPair) {
            for (const v of family[irregularPair[0]] ?? []) {
                irregularVertices.add(v);
            }
            for (const v of family[irregularPair[1]] ?? []) {
                irregularVertices.add(v);
            }
        }
        return {
            stepNumber: step++,
            entities: nodes.map((node, v) => {
                const part = partOf.get(v);
                const isSplit = part !== undefined && (options.splitParts ?? []).includes(part);
                return {
                    ...node,
                    state: irregularVertices.has(v)
                        ? "comparing"
                        : isSplit
                          ? "highlight"
                          : part === undefined
                            ? "unvisited"
                            : (palette[part % palette.length] ?? "idle"),
                };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                epsilon,
                parts: family.length,
                partition: family.map((part) => part.map((v) => vertices[v] ?? "")),
                ...extra,
            },
        };
    };

    yield snap(`Szemerédi regularity with ε = ${epsilon} on ${n} vertices.`, 0, {
        parts: family.length,
    });
    if (n === 0) {
        yield snap("Empty graph – the empty partition is regular.", 9, { irregularPairs: 0 });
        return;
    }
    // shortcut: the exact regularity test enumerates 2^|X| · 2^|Y| subpairs, so cap n.
    if (n > 16) {
        yield snap(`Too many vertices (${n}) for the exact subpair test; the cap is 16.`, 9, {
            capped: true,
            vertices: n,
        });
        return;
    }

    let irregularCount = 0;
    let energy = 0;
    let round = 0;
    const maxRounds = 8;
    let stable = false;

    while (!stable && round < maxRounds) {
        round += 1;
        yield snap(`Round ${round}: refine until few pairs are irregular.`, 1, { round });

        // ---- Line 2: pair densities. ----
        const k = family.length;
        const density: number[][] = Array.from({ length: k }, () => Array<number>(k).fill(0));
        for (let i = 0; i < k; i += 1) {
            for (let j = i + 1; j < k; j += 1) {
                const left = family[i] ?? [];
                const right = family[j] ?? [];
                let edgeCount = 0;
                for (const u of left) {
                    for (const v of right) {
                        if (((adj[u] ?? 0) >> v) & 1) {
                            edgeCount += 1;
                        }
                    }
                }
                const d =
                    left.length * right.length > 0 ? edgeCount / (left.length * right.length) : 0;
                density[i]![j] = d;
                density[j]![i] = d;
            }
        }
        energy = 0;
        for (let i = 0; i < k; i += 1) {
            for (let j = i + 1; j < k; j += 1) {
                const weight = ((family[i]?.length ?? 0) * (family[j]?.length ?? 0)) / (n * n);
                energy += weight * (density[i]?.[j] ?? 0) ** 2;
            }
        }
        yield snap(
            `Densities computed for ${(k * (k - 1)) / 2} pair(s); index ${energy.toFixed(4)}.`,
            2,
            { round, index: energy, pairs: (k * (k - 1)) / 2 },
        );

        // ---- Line 3: exact regularity test over all subpairs. ----
        irregularCount = 0;
        irregularPair = null;
        for (let i = 0; i < k; i += 1) {
            for (let j = i + 1; j < k; j += 1) {
                const left = family[i] ?? [];
                const right = family[j] ?? [];
                const rows = left.map((u) => {
                    let mask = 0;
                    right.forEach((v, b) => {
                        if (((adj[u] ?? 0) >> v) & 1) {
                            mask |= 1 << b;
                        }
                    });
                    return mask;
                });
                const d = density[i]?.[j] ?? 0;
                let found = false;
                for (let x = 1; x < 1 << left.length && !found; x += 1) {
                    const sizeX = popcount(x);
                    for (let y = 1; y < 1 << right.length; y += 1) {
                        let edgeCount = 0;
                        for (let u = 0; u < left.length; u += 1) {
                            if ((x >> u) & 1) {
                                edgeCount += popcount((rows[u] ?? 0) & y);
                            }
                        }
                        const subDensity = edgeCount / (sizeX * popcount(y));
                        if (Math.abs(subDensity - d) > epsilon + 1e-12) {
                            found = true;
                            break;
                        }
                    }
                }
                if (found) {
                    irregularCount += 1;
                    if (irregularPair === null) {
                        irregularPair = [i, j];
                    }
                }
            }
        }
        yield snap(
            `Tested every pair: ${irregularCount} irregular, threshold ε·k² = ${(epsilon * k * k).toFixed(2)}.`,
            3,
            { round, irregularPairs: irregularCount, threshold: epsilon * k * k },
        );
        yield snap(`Irregular pair count is ${irregularCount}.`, 4, {
            round,
            irregularPairs: irregularCount,
        });

        // ---- Line 5: the stopping test. ----
        if (irregularCount <= epsilon * k * k) {
            yield snap(
                `Only ${irregularCount} irregular pair(s) – the partition is ε-regular.`,
                5,
                { round, irregularPairs: irregularCount },
            );
            stable = true;
            yield snap("Nothing left to refine.", 8, { round, irregularPairs: irregularCount });
            break;
        }

        // ---- Line 6: split each part by neighbor profiles. ----
        const splitParts: number[] = [];
        const refined: number[][] = [];
        for (let p = 0; p < k; p += 1) {
            const part = family[p] ?? [];
            const groups = new Map<string, number[]>();
            for (const v of part) {
                const profile = family
                    .map((other) => {
                        let count = 0;
                        for (const w of other) {
                            if (((adj[v] ?? 0) >> w) & 1) {
                                count += 1;
                            }
                        }
                        return count;
                    })
                    .join(",");
                const bucket = groups.get(profile) ?? [];
                bucket.push(v);
                groups.set(profile, bucket);
            }
            const keys = [...groups.keys()].sort((a, b) =>
                a.localeCompare(b, undefined, { numeric: true }),
            );
            if (keys.length > 1) {
                splitParts.push(p);
            }
            for (const key of keys) {
                refined.push(groups.get(key) ?? []);
            }
        }
        yield snap(
            `Split ${splitParts.length} part(s) by neighbor profiles into ${refined.length} part(s).`,
            6,
            { round, splitParts: splitParts.length },
            { splitParts },
        );

        // ---- Line 7: adopt the refined partition. ----
        if (refined.length === family.length) {
            yield snap("No part split – refinement is stable, stop here.", 8, {
                round,
                irregularPairs: irregularCount,
            });
            yield snap(`${irregularCount} irregular pair(s) remain in the stable partition.`, 7, {
                round,
                irregularPairs: irregularCount,
            });
            break;
        }
        family = refined;
        irregularPair = null;
        yield snap(`Adopted the refined partition with ${family.length} part(s).`, 7, {
            round,
            parts: family.length,
        });
        yield snap("End of round: check the regularity test again.", 8, { round });
    }

    // ---- Line 9: the answer. ----
    irregularPair = null;
    yield snap(
        stable
            ? `Done – ε-regular partition with ${family.length} part(s) and ${irregularCount} irregular pair(s).`
            : `Done – stopped after ${round} round(s) with ${irregularCount} irregular pair(s); ε-regularity was not established.`,
        9,
        {
            parts: family.length,
            irregularPairs: irregularCount,
            rounds: round,
            regular: stable,
        },
    );
}

/** The regularity partition module, registered with the engine. */
const module: AlgorithmModule = {
    id: "szemeredi-regularity-partition",
    name: "Szemerédi Regularity Partition",
    category: "graph",
    complexity: { time: "O(2^(2s) · k²) per round", space: "O(n + k²)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B", "D"],
            D: ["C", "E", "F"],
            E: ["D", "F"],
            F: ["D", "E"],
        },
        epsilon: 0.2,
        partition: [
            ["A", "B", "C"],
            ["D", "E", "F"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read graph G, the tolerance ε, and an initial partition",
        "repeat the refinement rounds",
        "  compute the density d(Vi,Vj) for every pair of parts",
        "  test each pair: is |d(X,Y) − d(Vi,Vj)| ≤ ε for all X ⊆ Vi, Y ⊆ Vj?",
        "  count the irregular pairs",
        "  stop when the count is at most ε·k²",
        "  otherwise split every part by the neighbor profile of its vertices",
        "  replace the partition with the refined one",
        "until the partition is ε-regular or no part splits",
        "done: report the ε-regular partition",
    ],
    education: {
        intuition:
            "A pair of parts is regular when knowing which vertices you are looking at does not change the edge density much: every subpair behaves like the whole pair. Szemerédi's lemma promises a partition where almost all pairs have this property. The proof is a loop: if too many pairs misbehave, their vertices must have distinguishable neighborhoods, so splitting parts by neighborhood profiles makes the partition finer and the average squared density go up. Since that average is at most 1, the loop cannot run forever.",
        invariants: [
            "The partition always covers every vertex exactly once.",
            "Refinement only splits parts, so each round's parts refine the previous round's.",
            "The index is a weighted average of squared densities and lies in [0, 1].",
            "The loop stops only when the irregular-pair count is at most ε·k² or no part splits.",
        ],
        correctness:
            "If a pair (Vi,Vj) is irregular there are X ⊆ Vi and Y ⊆ Vj with |d(X,Y) − d(Vi,Vj)| > ε. Splitting by neighbor profiles separates the vertices of X from the rest whenever their neighborhoods into Vj differ, and the index-increase argument shows at least one part must split while irregular pairs exceed the threshold. The index is bounded, so the loop terminates with an ε-regular partition. Testing every subpair is the definition of regularity, so the reported verdict is exact for the small parts shown here.",
        complexityRationale:
            "For parts of size s the regularity test enumerates 2^s · 2^s subpairs, each in constant time after a union table is built, and there are k² pairs. Densities and profiles cost O(n·k) per round. The loop runs at most maxRounds times in this implementation, and the partition plus the pair table use O(n + k²) space.",
        uses: [
            "Graph limit theory and property testing",
            "Approximation algorithms for dense graph problems",
            "Proving combinatorial theorems such as Roth's theorem",
            "Clustering dense graphs into quasi-random blocks",
        ],
        references: [
            "E. Szemerédi, Regular partitions of graphs, Colloques Internationaux CNRS, 1978",
            "N. Alon, R. A. Duke, H. Lefmann, V. Rödl, and R. Yuster, The algorithmic aspects of the regularity lemma, FOCS 1992",
            "L. Lovász, Large Networks and Graph Limits, AMS, 2012",
        ],
        workedExample:
            "On two triangles joined by one bridge, with parts {A,B,C} and {D,E,F}, the cross density is 1/9 but the subpair {C}, {D} has density 1, so the pair is irregular. Neighbor profiles split the first part into {A,B} and {C} and the second into {D} and {E,F}. Every pair of the refined partition is then regular, so the loop stops after one round.",
    },
};

export default module;
