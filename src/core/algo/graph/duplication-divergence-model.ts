/**
 * duplication-divergence-model.ts - Duplication-Divergence Network Growth
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Duplication-divergence models the growth of protein interaction networks.
 * A random vertex u is duplicated: the copy starts with exactly the neighbors
 * of u. Then the two copies diverge. For each shared neighbor w one of the
 * two edges is deleted with probability q, and with probability p the edge
 * between u and its copy is added. Repeating the step produces a network with
 * a heavy-tailed degree distribution without any global optimization.
 *
 * A seeded pseudo-random generator makes every run reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * V) to scan the neighbors of the chosen vertex
 *   Space: O(V + E) for the graph and the emitted frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The duplicated vertex is YELLOW (comparing).
 *   - Its copy is PURPLE (highlight).
 *   - Copied edges are BLUE (active); surviving pairs stay active.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly one vertex is added per step.
 *   - The graph stays simple: no self-loops and no parallel edges.
 *   - The copy's initial neighborhood equals the original neighborhood.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface DdInput {
    steps?: number;
    seed?: number;
    divergence?: number;
    mutation?: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

const labelFor = (index: number): string =>
    index < 26
        ? String.fromCharCode(65 + index)
        : `${String.fromCharCode(65 + (index % 26))}${Math.floor(index / 26)}`;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DdInput | null) ?? {};
    const rawSteps = Number(task.steps ?? 6);
    const steps = Number.isFinite(rawSteps) ? Math.max(0, Math.min(14, Math.floor(rawSteps))) : 6;
    const rawSeed = Number(task.seed ?? 7);
    const seed = Number.isFinite(rawSeed) ? Math.floor(rawSeed) : 7;
    const rawQ = Number(task.divergence ?? 0.35);
    const q = Number.isFinite(rawQ) ? Math.max(0, Math.min(1, rawQ)) : 0.35;
    const rawP = Number(task.mutation ?? 0.2);
    const p = Number.isFinite(rawP) ? Math.max(0, Math.min(1, rawP)) : 0.2;

    const rng = makeRng(seed);
    const vertices: string[] = ["A", "B", "C"];
    const edgeSet = new Set<string>(["A-B", "A-C", "B-C"]);

    let stepNumber = 0;

    const neighborsOf = (vertex: string): string[] =>
        vertices.filter((other) => other !== vertex && edgeSet.has(pairKey(vertex, other)));

    const degreeOf = (vertex: string): number => neighborsOf(vertex).length;

    const buildNodes = (states: Record<string, EntityState>): VisualFrame["entities"] =>
        makeGraphNodes(vertices).map((node) => {
            const label = String(node.metadata["label"]);
            return { ...node, state: states[label] ?? "unvisited" };
        });

    const buildEdges = (active: Set<string> = new Set()): VisualFrame["edges"] =>
        [...edgeSet].sort().map((pair) => {
            const [a, b] = pair.split("-") as [string, string];
            return {
                id: `edge-${pair}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: (active.has(pair) ? "active" : "idle") as EntityState,
                directed: false,
            };
        });

    const meta = (extra: Record<string, number | string | boolean> = {}) => {
        const degrees = vertices.map((vertex) => degreeOf(vertex));
        return {
            vertices: vertices.length,
            edges: edgeSet.size,
            maxDegree: degrees.length > 0 ? Math.max(...degrees) : 0,
            q,
            p,
            seed,
            ...extra,
        };
    };

    const snap = (
        description: string,
        line: number,
        states: Record<string, EntityState> = {},
        active: Set<string> = new Set(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: stepNumber++,
        entities: buildNodes(states),
        edges: buildEdges(active),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: meta(extra),
    });

    yield snap("Start from a small seed network: a triangle on A, B, and C.", 0);

    for (let s = 0; s < steps; s += 1) {
        const u = vertices[Math.floor(rng() * vertices.length)] ?? (vertices[0] as string);
        const neighbors = neighborsOf(u);
        yield snap(`Step ${s + 1}: duplicate vertex ${u}, chosen uniformly at random.`, 1, {
            [u]: "comparing",
        });

        const copy = labelFor(vertices.length);
        vertices.push(copy);
        const copied = new Set<string>();
        for (const w of neighbors) {
            const pair = pairKey(copy, w);
            edgeSet.add(pair);
            copied.add(pair);
        }
        yield snap(
            `Create ${copy} with the same ${neighbors.length} neighbor(s) as ${u}: ${neighbors.join(", ") || "none"}.`,
            2,
            { [u]: "comparing", [copy]: "highlight" },
            copied,
            { duplicateOf: u, copiedNeighbors: neighbors.join(",") },
        );

        let deleted = 0;
        if (neighbors.length === 0) {
            yield snap(`${u} has no neighbors, so there is nothing to diverge.`, 3, {
                [copy]: "highlight",
            });
            yield snap("Keep the copy as it is.", 4, { [copy]: "highlight" });
        }
        for (const w of neighbors) {
            yield snap(
                `Compare the two edges from ${u} and ${copy} to ${w}.`,
                3,
                {
                    [u]: "comparing",
                    [copy]: "highlight",
                    [w]: "visited",
                },
                new Set([pairKey(u, w), pairKey(copy, w)]),
            );

            if (rng() < q) {
                const dropFromCopy = rng() < 0.5;
                const dropped = dropFromCopy ? pairKey(copy, w) : pairKey(u, w);
                edgeSet.delete(dropped);
                deleted += 1;
                yield snap(
                    `Divergence: delete edge ${dropped} and keep the other one.`,
                    4,
                    {
                        [u]: "comparing",
                        [copy]: "highlight",
                        [w]: "visited",
                    },
                    new Set([dropped]),
                    { droppedEdge: dropped },
                );
            } else {
                yield snap(
                    `No divergence for ${w}: keep both edges.`,
                    4,
                    {
                        [u]: "comparing",
                        [copy]: "highlight",
                        [w]: "visited",
                    },
                    new Set([pairKey(u, w), pairKey(copy, w)]),
                );
            }
        }

        const addedPair = pairKey(u, copy);
        const added = rng() < p && !edgeSet.has(addedPair);
        if (added) {
            edgeSet.add(addedPair);
        }
        yield snap(
            added ? `Mutation: add edge ${addedPair}.` : `Mutation: do not add edge ${addedPair}.`,
            5,
            { [u]: "comparing", [copy]: "highlight" },
            added ? new Set([addedPair]) : new Set(),
            { added, deleted },
        );

        yield snap(
            `Step ${s + 1} complete: ${vertices.length} vertices and ${edgeSet.size} edges.`,
            6,
        );
    }

    yield snap(
        `Done: the grown network has ${vertices.length} vertices and ${edgeSet.size} edges.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Genes duplicate and the copies drift apart. A duplicated vertex inherits all of its twin's interactions, then each shared interaction is lost from one copy with some probability, and occasionally the two copies interact with each other. Repeating this local rule creates hubs and a broad degree distribution, matching what is observed in protein interaction networks.",
        invariants: [
            "Exactly one new vertex enters per step, so V grows by one.",
            "The graph stays simple: the copy starts with distinct neighbors and edges are only added or removed.",
            "The copy's neighborhood right after duplication equals the original vertex's neighborhood.",
        ],
        correctness:
            "The procedure is a direct simulation of the model's transition rule. Duplication copies the exact neighbor set, divergence independently deletes at most one of the two parallel edges per shared neighbor, and mutation optionally joins the two copies. Each step is therefore a valid draw from the model, and the seeded generator makes the sequence reproducible.",
        complexityRationale:
            "Finding the neighbors of u scans the vertex list and the edge set, which costs O(V) with the set representation. Over all steps this is O(steps * V), and storing the graph and the precomputed frames costs O(V + E) per frame.",
        uses: [
            "Explaining the degree distribution of protein interaction networks",
            "Modeling gene and genome duplication followed by functional divergence",
            "Generating heavy-tailed test networks for robustness studies",
            "Comparing evolutionary network models against observed interactomes",
        ],
        references: [
            "A. Vazquez, A. Flammini, A. Maritan, and A. Vespignani, Modeling of protein interaction networks, ComPlexUs 1 (2003)",
            "R. Pastor-Satorras, E. Smith, and R. V. Sole, Evolving protein interaction networks through gene duplication, Journal of Theoretical Biology 222 (2003)",
            "J. Kim, P. L. Krapivsky, B. Kahng, and S. Redner, Infinite-order percolation and giant fluctuations in a protein interaction network, Physical Review E 66 (2002)",
        ],
        workedExample:
            "From triangle A-B-C, duplicate A to get D with edges D-B and D-C. With q = 0.5 divergence may delete A-B and keep D-B, or the reverse. If mutation adds A-D, the two copies become neighbors. The network now has four vertices and three or four edges depending on the draws.",
    },
    id: "duplication-divergence-model",
    name: "Duplication-Divergence Model",
    category: "graph",
    complexity: { time: "O(steps * V)", space: "O(V + E)" },
    defaultInput: { steps: 6, seed: 7, divergence: 0.35, mutation: 0.2 },
    visualType: "graph",
    run,
    pseudocode: [
        "start from a small seed graph",
        "pick a vertex u uniformly at random",
        "create a copy u' with the same neighbors",
        "for each neighbor w of u",
        "keep both edges with probability p, else drop one",
        "optionally add the edge u-u'",
        "repeat for the requested number of steps",
        "done: report the grown network",
    ],
};

export default module;
