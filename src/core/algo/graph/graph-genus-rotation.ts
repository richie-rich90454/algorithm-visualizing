/**
 * graph-genus-rotation.ts - Minimum Genus by Rotation Systems
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The genus of a graph is the smallest number of handles a surface needs to
 * carry an embedding with no crossing edges: 0 for planar graphs, 1 for the
 * torus, and so on. An orientable embedding is encoded by a rotation system,
 * a cyclic order of the neighbors at every vertex. Walking alternating darts
 * around the rotation gives the faces, and the Euler formula
 * V - E + F = 2c - 2g turns the face count into the genus.
 *
 * This module enumerates every rotation system of a small graph, keeps the
 * one with the fewest handles, and reports the Euler check.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(prod(deg(v) - 1)! * (V + E)) - every rotation system
 *   Space: O(V + E) for the adjacency, rotation, and dart marks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex of highest degree is YELLOW while rotations are enumerated.
 *   - Vertices are GREEN on the final frame.
 *   - Every frame meta carries the face count and the current best genus.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - K4, all trees, and every outerplanar graph have genus 0.
 *   - K5 and K3,3 have genus 1 (they are not planar).
 *   - Genus is additive over connected components.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Task = { graph?: Record<string, string[]> };

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "D", "E"],
    B: ["A", "C", "D", "E"],
    C: ["A", "B", "D", "E"],
    D: ["A", "B", "C", "E"],
    E: ["A", "B", "C", "D"],
};

const MAX_ROTATIONS = 500_000;

function factorial(value: number): number {
    let result = 1;
    for (let i = 2; i <= value; i += 1) result *= i;
    return result;
}

function nextPermutation(items: string[]): boolean {
    let i = items.length - 2;
    while (i >= 0 && (items[i] as string) >= (items[i + 1] as string)) i -= 1;
    if (i < 0) return false;
    let j = items.length - 1;
    while ((items[j] as string) <= (items[i] as string)) j -= 1;
    [items[i], items[j]] = [items[j] as string, items[i] as string];
    for (let a = i + 1, b = items.length - 1; a < b; a += 1, b -= 1) {
        [items[a], items[b]] = [items[b] as string, items[a] as string];
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const adj = new Map<string, string[]>(labels.map((v) => [v, [] as string[]]));
    for (const [u, targets] of Object.entries(raw)) {
        for (const v of targets) {
            if (!adj.has(u) || !adj.has(v) || u === v) continue;
            if (!(adj.get(u) as string[]).includes(v)) (adj.get(u) as string[]).push(v);
            if (!(adj.get(v) as string[]).includes(u)) (adj.get(v) as string[]).push(u);
        }
    }
    for (const list of adj.values()) list.sort();

    const n = labels.length;
    const edgeCount = [...adj.values()].reduce((sum, list) => sum + list.length, 0) / 2;

    // Connected components, counting isolated vertices.
    const componentOf = new Map<string, number>();
    let components = 0;
    for (const start of labels) {
        if (componentOf.has(start)) continue;
        const queue = [start];
        componentOf.set(start, components);
        while (queue.length > 0) {
            const v = queue.shift() as string;
            for (const u of adj.get(v) ?? []) {
                if (!componentOf.has(u)) {
                    componentOf.set(u, components);
                    queue.push(u);
                }
            }
        }
        components += 1;
    }

    // Euler lower bound, summed over components.
    const compV = new Array<number>(components).fill(0);
    const compE = new Array<number>(components).fill(0);
    for (const v of labels) {
        compV[componentOf.get(v) as number] += 1;
        compE[componentOf.get(v) as number] += (adj.get(v) ?? []).length;
    }
    let lowerBound = 0;
    for (let c = 0; c < components; c += 1) {
        const v = compV[c] as number;
        const e = (compE[c] as number) / 2;
        if (v >= 3) lowerBound += Math.max(0, Math.ceil((e - 3 * v + 6) / 6));
    }

    const nodes = makeGraphNodes(n > 0 ? labels : ["A"]);
    let step = 0;
    let final = false;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = String(node.value);
            const state: EntityState = final
                ? "sorted"
                : (adj.get(id) ?? []).length >= 3
                  ? "comparing"
                  : "visited";
            node.state = state;
        }
        const edges = [];
        const shown = new Set<string>();
        for (const [u, list] of adj) {
            for (const v of list) {
                const key = [u, v].sort().join("|");
                if (shown.has(key)) continue;
                shown.add(key);
                const [a, b] = key.split("|") as [string, string];
                edges.push({
                    id: `edge-${a}-${b}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: "",
                    state: final ? ("path" as const) : ("idle" as const),
                    directed: false,
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Computing the genus of a ${n}-vertex, ${edgeCount}-edge graph over ${components} component(s).`,
        0,
        { vertices: n, edges: edgeCount, components, genus: 0 },
    );

    yield snap(`Euler lower bound: genus must be at least ${lowerBound}.`, 1, {
        lowerBound,
        components,
    });

    let rotations = 1;
    for (const v of labels) {
        const degree = (adj.get(v) ?? []).length;
        rotations *= factorial(Math.max(0, degree - 1));
        if (rotations > MAX_ROTATIONS) break;
    }
    if (rotations > MAX_ROTATIONS) {
        yield snap(
            `This graph has more than ${MAX_ROTATIONS} rotation systems; the exhaustive embedding search is skipped.`,
            0,
            { rotations, lowerBound, genus: "undecided", capped: true },
        );
        return;
    }

    const rotation = new Map<string, string[]>(labels.map((v) => [v, [...(adj.get(v) ?? [])]]));
    const isolated = labels.filter((v) => (adj.get(v) ?? []).length === 0).length;

    const countFaces = (): number => {
        const seen = new Set<string>();
        let faces = isolated;
        for (const [u, ring] of rotation) {
            for (const v of ring) {
                const start = `${u}\u0000${v}`;
                if (seen.has(start)) continue;
                faces += 1;
                let a = u;
                let b = v;
                while (true) {
                    const dart = `${a}\u0000${b}`;
                    if (seen.has(dart)) break;
                    seen.add(dart);
                    const order = rotation.get(b) ?? [];
                    const at = order.indexOf(a);
                    if (at < 0) break;
                    const next = order[(at + 1) % order.length] as string;
                    a = b;
                    b = next;
                }
            }
        }
        return faces;
    };

    let best = Infinity;
    let bestFaces = 0;
    let bestRotation: Record<string, string> = {};
    let evaluated = 0;
    let improvements = 0;

    yield snap(`Enumerating rotation systems, fixing the first neighbor at each vertex.`, 2, {
        rotations,
        lowerBound,
    });

    function* enumerate(vi: number): Generator<VisualFrame, void, unknown> {
        if (vi === labels.length) {
            evaluated += 1;
            const faces = countFaces();
            const genus = (2 * components - n + edgeCount - faces) / 2;
            if (genus < best) {
                best = genus;
                bestFaces = faces;
                bestRotation = Object.fromEntries(
                    labels.map((v) => [v, (rotation.get(v) ?? []).join(",")]),
                );
                if (improvements < 12) {
                    if (improvements === 0) {
                        yield snap(`Walk the darts: the embedding has ${faces} face(s).`, 3, {
                            faces,
                            genus,
                            lowerBound,
                        });
                        yield snap(
                            `genus = (2*${components} - ${n} + ${edgeCount} - ${faces}) / 2 = ${genus}.`,
                            4,
                            { faces, genus, lowerBound },
                        );
                    }
                    yield snap(`New best genus ${genus}.`, 5, {
                        genus,
                        faces,
                        lowerBound,
                        rotation: labels
                            .map((v) => `${v}:${(rotation.get(v) ?? []).join("")}`)
                            .join(" "),
                    });
                }
                improvements += 1;
            }
            return;
        }
        const v = labels[vi] as string;
        const ring = adj.get(v) ?? [];
        if (ring.length <= 1) {
            rotation.set(v, [...ring]);
            yield* enumerate(vi + 1);
            return;
        }
        const rest = ring.slice(1);
        do {
            rotation.set(v, [ring[0] as string, ...rest]);
            yield* enumerate(vi + 1);
        } while (nextPermutation(rest));
    }

    yield* enumerate(0);

    const finalFaces = bestFaces;
    yield snap(`Tried ${evaluated} rotation system(s); the smallest genus is ${best}.`, 6, {
        evaluations: evaluated,
        genus: best,
        lowerBound,
        faces: finalFaces,
    });

    final = true;
    yield snap(
        `Done: genus ${best}, realized by ${labels.map((v) => `${v}:${bestRotation[v]}`).join(" ")}.`,
        7,
        {
            genus: best,
            faces: finalFaces,
            vertices: n,
            edges: edgeCount,
            components,
            lowerBound,
            rotation: labels.map((v) => `${v}:${bestRotation[v]}`).join(" "),
        },
    );
}

const module: AlgorithmModule = {
    id: "graph-genus-rotation",
    name: "Graph Genus (Rotation Systems)",
    category: "graph",
    complexity: { time: "O(prod(deg(v)-1)! * (V+E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and list each vertex's neighbors",
        "compute the Euler lower bound on the genus",
        "for every cyclic order of the edges around each vertex",
        "walk the darts to count the faces of the embedding",
        "compute genus = (2c - V + E - F) / 2",
        "if the genus is smaller than the best, keep this rotation system",
        "repeat until every rotation system has been tried",
        "done: report the minimum genus and a realizing rotation system",
    ],
    education: {
        intuition:
            "Draw the graph on a surface without crossings. Around each vertex the edges have some cyclic order, and that order alone determines the faces: walk along an edge, turn to the next edge at the far endpoint, and repeat until you return. The more faces you find, the fewer handles the surface needs, because V minus E plus F is fixed by the surface's Euler characteristic.",
        invariants: [
            "Every dart belongs to exactly one face walk.",
            "The rotation at each vertex is a cyclic order of all its incident edges.",
            "V - E + F = 2c - 2g holds for every rotation system.",
        ],
        correctness:
            "A rotation system defines an orientable cellular embedding, and the dart walk enumerates its faces exactly. Euler's formula then gives the genus of that embedding. Conversely every orientable embedding has a rotation system, so minimizing over all rotation systems finds the minimum genus. Isolated vertices contribute one face each and are counted separately.",
        complexityRationale:
            "A vertex of degree d has (d-1)! cyclic orders once the first neighbor is fixed, so there are prod(deg(v)-1)! systems. Each one counts faces in O(V + E) dart steps, giving the stated time bound. The adjacency, rotation, and dart marks use O(V + E) space.",
        uses: [
            "Deciding whether a network can be drawn on a plane or torus",
            "Topological graph theory and surface embedding proofs",
            "Visualizing why K5 and K3,3 are nonplanar",
        ],
        references: [
            "Mohar and Thomassen, Graphs on Surfaces, 2001",
            "Ringel, Map Color Theorem, 1974",
            "Gross and Tucker, Topological Graph Theory",
        ],
        workedExample:
            "K5 has V=5, E=10 and genus 1. The Euler lower bound is ceil((10 - 15 + 6)/6) = 1, and a rotation system on the torus achieves F=5 faces because 5 - 10 + 5 = 0 = 2 - 2*1. K3,3 also reaches genus 1, while K4 is planar with genus 0.",
    },
};

export default module;
