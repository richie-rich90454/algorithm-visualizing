/**
 * rotor-router-walk.ts – Rotor-Router Walk
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rotor-router walk replaces the coin flips of a random walk with a tiny
 * piece of state at every vertex: a rotor that points at one neighbor. When
 * the chip arrives, it leaves along the neighbor the rotor points at, and the
 * rotor advances to the next neighbor in a fixed cyclic order. The result is a
 * completely deterministic walk whose long-run behavior still mimics a random
 * walk, which makes it useful for load balancing, derandomization, and
 * chip-firing arguments.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T steps – each step touches one vertex's rotor
 *   Space: O(V + E) for the adjacency and rotor positions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex holding the chip is YELLOW (comparing).
 *   - The edge the rotor selects is BLUE (active).
 *   - Vertices the chip has entered are ORANGE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No randomness: the same graph, start, and step count always replay the
 *     same sequence.
 *   - Each vertex cycles through its neighbors in a fixed order, so rotors
 *     are fair in the long run.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            start?: string;
            steps?: number;
        } | null) ?? {};
    const raw: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C"],
    };
    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const vertices = labels.length > 0 ? labels : ["A"];
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) adjacency[vertex] = [];
    for (const [u, targets] of Object.entries(raw)) {
        for (const v of targets) {
            if (u === v || !adjacency[u] || !adjacency[v]) continue;
            if (!adjacency[u].includes(v)) adjacency[u].push(v);
            if (!adjacency[v].includes(u)) adjacency[v].push(u);
        }
    }
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const start = task.start && adjacency[task.start] ? task.start : (vertices[0] as string);
    const steps = Math.max(1, Math.min(12, Math.floor(task.steps ?? 6)));

    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const clearEdges = (): void => {
        for (const e of edges) e.state = "idle";
    };
    const markEdge = (a: string, b: string): void => {
        const e = edges.find((x) => x.sourceId === `node-${a}` && x.targetId === `node-${b}`);
        if (e) e.state = "active";
    };

    const rotor = new Map<string, number>(vertices.map((v) => [v, 0]));
    const visits = new Map<string, number>(vertices.map((v) => [v, 0]));
    visits.set(start, 1);

    let step = 0;
    const snap = (description: string, codeLineNumber: number, position: string): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta: {
            step: step,
            position,
            rotors: Object.fromEntries([...rotor].map(([v, i]) => [v, i])),
            visits: Object.fromEntries([...visits].map(([v, c]) => [v, c])),
        },
    });

    for (const v of vertices) setN(v, "unvisited");
    setN(start, "highlight");
    yield snap(`Rotor at every vertex points at its first neighbor; chip on ${start}.`, 0, start);
    step += 1;

    let position = start;
    yield snap(`Chip placed on ${start}; beginning the deterministic walk.`, 1, position);
    step += 1;

    for (let s = 0; s < steps; s += 1) {
        const neighbors = adjacency[position] ?? [];
        if (neighbors.length === 0) {
            yield snap(`No outgoing edge from ${position}; the walk stops.`, 2, position);
            step += 1;
            break;
        }
        yield snap(`Step ${s + 1}: the rotor at ${position} selects the next edge.`, 2, position);
        step += 1;

        clearEdges();
        setN(position, "comparing");
        const index = (rotor.get(position) ?? 0) % neighbors.length;
        const next = neighbors[index] as string;
        markEdge(position, next);
        yield snap(
            `Rotor at ${position} points to ${next} (slot ${index + 1} of ${neighbors.length}).`,
            3,
            position,
        );
        step += 1;

        rotor.set(position, index + 1);
        visits.set(next, (visits.get(next) ?? 0) + 1);
        setN(position, "visited");
        setN(next, "comparing");
        position = next;
        yield snap(
            `Advanced the rotor and moved the chip to ${next}; visit count updated.`,
            4,
            position,
        );
        step += 1;
    }

    clearEdges();
    for (const v of vertices) setN(v, (visits.get(v) ?? 0) > 0 ? "sorted" : "unvisited");
    const visitText = vertices.map((v) => `${v}:${visits.get(v) ?? 0}`).join(", ");
    yield snap(`Walk complete at ${position}. Visit counts – ${visitText}.`, 5, position);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A rotor-router walk is a random walk with the randomness replaced by a rotating pointer at each vertex. The pointer remembers which neighbor was used last, so visits are spread around the neighborhood in a fixed cycle instead of by chance.",
        invariants: [
            "The chip is always on exactly one vertex, so the total number of visits grows by one per step.",
            "Each vertex's rotor cycles through its neighbors in the same order forever, so after one full cycle every neighbor has been used once.",
        ],
        correctness:
            "By induction on the step count, the rotor at the chip's vertex always determines the next edge, and advancing the rotor afterward preserves the cyclic order. Because the rule depends only on the current rotor values and chip position, replaying the same input reproduces the same frames.",
        complexityRationale:
            "Each step reads one rotor, follows one adjacency entry, and increments one counter, so T steps cost O(T) time. Storing the adjacency and one rotor per vertex costs O(V + E) space.",
        uses: [
            "Derandomizing random-walk algorithms and Markov chain simulations",
            "Load balancing and fair routing in networks",
            "Proving results about chip-firing and sandpile processes",
        ],
        references: [
            "Holroyd, Propp, and Wilson, Chip-firing and rotor-routing on directed graphs, 2008",
            "Cooper and Spencer, Simulating a random walk with constant error, Combinatorics, Probability and Computing, 2006",
        ],
        workedExample:
            "On a triangle A-B-C with rotors initially pointing at the first neighbor, start at A. The rotor at A sends the chip to B and advances. At B the rotor sends it to A, then at A the rotor sends it to C. The chip visits each vertex in a fixed, repeatable order instead of a random one.",
    },
    id: "rotor-router-walk",
    name: "Rotor-Router Walk",
    category: "graph",
    complexity: { time: "O(T)", space: "O(V + E)" },
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B", "D"], D: ["C"] },
        start: "A",
        steps: 6,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "point each vertex's rotor at its first neighbor",
        "place the chip on the start vertex",
        "repeat for the requested number of steps",
        "send the chip along the rotor edge and advance that rotor",
        "move the chip and count the visit at the new vertex",
        "done: the walk is deterministic and the visit counts are final",
    ],
};

export default module;
