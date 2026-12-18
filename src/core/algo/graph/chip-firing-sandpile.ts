/**
 * chip-firing-sandpile.ts – Abelian Sandpile Stabilization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Place chips on the vertices of a graph and pick a sink. A non-sink vertex
 * with at least as many chips as its degree is unstable and may "topple":
 * it sends one chip to every neighbor, losing its degree in the process. The
 * sink absorbs chips forever. Toppling until nothing is unstable reaches a
 * unique stable configuration no matter the order of topplings – the abelian
 * property – which this module demonstrates by toppling the smallest unstable
 * label each round.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(topplings * average degree)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The toppling vertex flashes RED (swapped).
 *   - Every node's metadata carries its current chip count.
 *   - The final frame reports the stable configuration and toppling total.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The final stable configuration is independent of the toppling order.
 *   - Total chip count only decreases by chips absorbed at the sink.
 *   - Termination is guaranteed when every vertex reaches the sink.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface SandpileInput {
    graph?: Record<string, string[]>;
    chips?: Record<string, number>;
    sink?: string;
}

const DEFAULT_INPUT: SandpileInput = {
    graph: {
        A: ["B", "C"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["B", "C"],
    },
    chips: { A: 4, B: 1, C: 0, D: 0 },
    sink: "D",
};

function normalize(input: unknown): { adjacency: Record<string, string[]>; task: SandpileInput } {
    const task = (input as SandpileInput | null) ?? {};
    const source = task.graph ?? DEFAULT_INPUT.graph ?? {};
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return { adjacency, task };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { adjacency, task } = normalize(input);
    const labels = Object.keys(adjacency);
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let step = 0;

    const chips = new Map<string, number>(
        labels.map((label) => [label, task.chips?.[label] ?? DEFAULT_INPUT.chips?.[label] ?? 0]),
    );
    const sink =
        task.sink && labels.includes(task.sink)
            ? task.sink
            : labels.length > 0
              ? labels[labels.length - 1]
              : "A";

    const paint = (victim: string | null): void => {
        for (const node of nodes) {
            node.state =
                victim === null ? "sorted" : node.label === victim ? "swapped" : "unvisited";
            node.metadata = { label: node.label, chips: chips.get(node.label) ?? 0 };
        }
        for (const edge of edges) edge.state = "idle";
        const sinkNode = byId.get(`node-${sink}`);
        if (sinkNode) sinkNode.state = "highlight";
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });

    if (labels.length === 0) {
        yield snap("Empty graph – nothing to stabilize.", 0, { topplings: 0 });
        return;
    }

    paint(null);
    yield snap(`Sink is ${sink}; topple any vertex with chips ≥ degree.`, 0, {
        sink,
        chips: labels.map((v) => `${v}:${chips.get(v)}`).join(","),
    });
    step += 1;

    const limit = 20000;
    let topplings = 0;
    let stable = false;
    let hitLimit = false;
    for (;;) {
        const victim = labels.find(
            (v) =>
                v !== sink &&
                adjacency[v].length > 0 &&
                (chips.get(v) as number) >= adjacency[v].length,
        );
        if (victim === undefined) {
            stable = true;
            break;
        }
        const degree = adjacency[victim].length;
        paint(victim);
        yield snap(`Unstable ${victim}: ${chips.get(victim)} chip(s) ≥ degree ${degree}.`, 1, {
            topplings,
        });
        step += 1;
        chips.set(victim, (chips.get(victim) as number) - degree);
        for (const u of adjacency[victim]) chips.set(u, (chips.get(u) as number) + 1);
        topplings += 1;
        if (topplings <= 200) {
            paint(victim);
            yield snap(`Topple ${victim}: send one chip to each of ${degree} neighbor(s).`, 2, {
                topplings,
                chips: labels.map((v) => `${v}:${chips.get(v)}`).join(","),
            });
            step += 1;
        }
        if (topplings >= limit) {
            hitLimit = true;
            break;
        }
    }

    paint(null);
    yield snap(
        stable
            ? "No unstable vertex remains – stabilization complete."
            : "Toppling guard reached – stopping.",
        3,
        { topplings, stable },
    );
    step += 1;
    paint(null);
    yield snap(
        stable
            ? `Stable after ${topplings} toppling(s): ${labels.map((v) => `${v}:${chips.get(v)}`).join(", ")}.`
            : `Stopped at the ${limit}-toppling guard without stabilizing.`,
        4,
        {
            topplings,
            stable,
            hitLimit,
            sink,
            chips: labels.map((v) => `${v}:${chips.get(v)}`).join(","),
        },
    );
}

const module: AlgorithmModule = {
    id: "chip-firing-sandpile",
    name: "Abelian Sandpile",
    category: "graph",
    complexity: { time: "O(topplings · degree)", space: "O(V + E)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "graph",
    run,
    pseudocode: [
        "place the initial chips and choose a sink that never topples",
        "find a non-sink vertex with chips ≥ its degree",
        "topple it: subtract its degree and give one chip to each neighbor",
        "repeat until no vertex is unstable",
        "done: the unique stable configuration and toppling count",
    ],
    education: {
        intuition:
            "Toppling is local conservation: a vertex redistributes exactly what it holds beyond stability. Because topplings commute – doing one before another gives the same final state – the process behaves like addition in an abelian group, so the stable result is a well-defined invariant of the initial chips and the sink.",
        invariants: [
            "Every non-sink vertex ends with fewer chips than its degree.",
            "Chips are only created at the sink's boundary, never in the interior.",
            "Any two legal toppling sequences reach the same stable configuration.",
        ],
        correctness:
            "The abelian property states that if a configuration is stabilized by two legal sequences, the final configurations and the number of times each vertex topples agree. Termination follows because each toppling moves chips toward the sink in a connected graph, and the sink absorbs them. The algorithm performs legal topplings until none are possible, so it must end at that unique stable configuration.",
        complexityRationale:
            "Each toppling costs time proportional to the degree of the toppled vertex, and the total number of topplings can be quadratic in the initial chip count, giving O(topplings · degree) time. The chip map, adjacency, and frame entities use O(V + E) space.",
        uses: [
            "Self-organized criticality models in physics",
            "Divisor theory and rank computations on algebraic curves",
            "Load balancing and diffusion processes on networks",
        ],
        references: [
            "Bak, Tang, and Wiesenfeld, Self-organized criticality (1987)",
            "Dhar, Self-organized critical state of sandpile automaton models (1990)",
            "Björner, Lovász, and Shor, Chip-firing games on graphs (1991)",
        ],
        workedExample:
            "On a path A–B–C with sink C and chips A=3, B=0, C=0, vertex A has degree 1 and keeps toppling while B builds up. B eventually reaches degree 2 and fires as well. After seven topplings the unique stable configuration is A=0, B=1, C=2, and any legal firing order reaches exactly that state.",
    },
};

export default module;
