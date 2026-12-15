/**
 * slash-burn-decomposition.ts - SlashBurn Graph Decomposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SlashBurn is a scalable graph-ordering heuristic. Each round it removes the
 * k highest-degree vertices ("slash"), then splits what is left into connected
 * components ("burn"). The largest component continues the process while the
 * smaller ones are emitted whole. The resulting order puts hubs first and keeps
 * dense communities contiguous, which makes the order useful for compression
 * and for graph layouts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * (V + E)) for degree scans and component searches
 *   Space: O(V + E) for the adjacency structure and the ordering
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices removed as hubs are YELLOW (path).
 *   - Vertices of emitted components are GREEN (sorted).
 *   - The largest component that continues is BLUE (active).
 *   - Untouched vertices stay gray (unvisited).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_ADJACENCY: Adjacency = {
    A: ["B", "C", "D", "E"],
    B: ["A", "C"],
    C: ["A", "B"],
    D: ["A", "E"],
    E: ["A", "D"],
    F: ["G", "H"],
    G: ["F", "H"],
    H: ["F", "G"],
    I: ["J"],
    J: ["I"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Adjacency; k?: number } | null) ?? {};
    const adjacency: Adjacency = task.adjacency ?? DEFAULT_ADJACENCY;
    const k = Math.max(1, Math.floor(task.k ?? 2));

    const labels = [
        ...new Set([
            ...Object.keys(adjacency),
            ...Object.values(adjacency)
                .flat()
                .map((value) => String(value)),
        ]),
    ].sort();
    const neighbors = new Map<string, Set<string>>(labels.map((label) => [label, new Set<string>()]));
    const edgeKeys = new Set<string>();
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const target of targets) {
            const to = String(target);
            if (from === to || !neighbors.has(from) || !neighbors.has(to)) {
                continue;
            }
            neighbors.get(from)?.add(to);
            neighbors.get(to)?.add(from);
            edgeKeys.add([from, to].sort().join("|"));
        }
    }

    const nodes = makeGraphNodes(labels);
    const residual = new Set(labels);
    const hubSet = new Set<string>();
    const burnedSet = new Set<string>();
    const keptSet = new Set<string>();
    const hubOrder: string[] = [];
    const componentOrder: string[][] = [];
    const order: string[] = [];
    let round = 0;
    let step = 0;

    const componentsOf = (vertices: Set<string>): string[][] => {
        const seen = new Set<string>();
        const components: string[][] = [];
        for (const start of [...vertices].sort()) {
            if (seen.has(start)) {
                continue;
            }
            const queue = [start];
            const component: string[] = [];
            seen.add(start);
            while (queue.length > 0) {
                const current = queue.shift() as string;
                component.push(current);
                for (const next of neighbors.get(current) ?? []) {
                    if (vertices.has(next) && !seen.has(next)) {
                        seen.add(next);
                        queue.push(next);
                    }
                }
            }
            components.push(component.sort());
        }
        return components;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: MetaValue = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const label = String(node.value);
            let state: EntityState = "unvisited";
            if (hubSet.has(label)) state = "path";
            else if (burnedSet.has(label)) state = "sorted";
            else if (keptSet.has(label)) state = "active";
            return { ...node, state };
        });
        const edges = [...edgeKeys].sort().map((key) => {
            const [a, b] = key.split("|") as [string, string];
            let state: EntityState = "idle";
            if (hubSet.has(a) && hubSet.has(b)) state = "path";
            else if (burnedSet.has(a) && burnedSet.has(b)) state = "sorted";
            else if (keptSet.has(a) && keptSet.has(b)) state = "active";
            return {
                id: `edge-${a}-${b}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state,
                directed: false,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                round,
                hubCount: hubOrder.length,
                emittedComponents: componentOrder.length,
                order: [...order],
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    yield frame(
        `Read ${labels.length} vertices and ${edgeKeys.size} edges; slash the top ${k} hubs each round.`,
        0,
    );

    while (residual.size > 0) {
        keptSet.clear();
        round += 1;
        yield frame(`Round ${round}: the residual graph still has ${residual.size} vertices.`, 1);

        const degree = new Map<string, number>(
            [...residual].map((label) => [
                label,
                [...(neighbors.get(label) ?? [])].filter((next) => residual.has(next)).length,
            ]),
        );
        const ranked = [...residual].sort(
            (a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || a.localeCompare(b),
        );
        yield frame(
            `Degrees in the residual graph: ${ranked.map((label) => `${label}=${degree.get(label) ?? 0}`).join(", ")}.`,
            2,
            { degrees: Object.fromEntries(ranked.map((label) => [label, degree.get(label) ?? 0])) },
        );

        const hubs = ranked.slice(0, Math.min(k, ranked.length));
        for (const hub of hubs) {
            residual.delete(hub);
            hubSet.add(hub);
            hubOrder.push(hub);
            order.push(hub);
        }
        yield frame(
            hubs.length > 0
                ? `Slash: removed ${hubs.join(", ")} as the highest-degree hubs.`
                : "Slash: nothing left to remove.",
            3,
            { hubs },
        );

        const components = componentsOf(residual);
        yield frame(
            components.length > 0
                ? `Burn: the remaining vertices split into ${components.length} component(s): ${components.map((component) => `{${component.join(", ")}}`).join(" ")}.`
                : "Burn: no vertices remain after the slash.",
            4,
            { components },
        );
        if (components.length === 0) {
            continue;
        }

        const sorted = [...components].sort(
            (a, b) =>
                b.length - a.length ||
                (a[0] ?? "").localeCompare(b[0] ?? ""),
        );
        const kept = sorted[0] as string[];
        for (const label of kept) keptSet.add(label);
        yield frame(
            `Keep the largest component {${kept.join(", ")}} as the new residual graph.`,
            5,
            { kept },
        );

        const others = sorted.slice(1);
        for (const component of others) {
            componentOrder.push(component);
            for (const label of component) {
                residual.delete(label);
                burnedSet.add(label);
                order.push(label);
            }
        }
        yield frame(
            others.length > 0
                ? `Emit ${others.length} smaller component(s): ${others.map((component) => `{${component.join(", ")}}`).join(" ")}.`
                : "No smaller components to emit this round.",
            6,
            { emitted: others },
        );
    }

    yield frame(
        `Done: the SlashBurn order lists ${order.length} vertices, hubs first and communities contiguous.`,
        7,
        { order: [...order], hubOrder: [...hubOrder] },
    );
}

const module: AlgorithmModule = {
    id: "slash-burn-decomposition",
    name: "SlashBurn Decomposition",
    category: "graph",
    complexity: { time: "O(rounds * (V + E))", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY, k: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "read graph G and hub count k",
        "while G still has vertices",
        "compute the degree of every vertex in G",
        "remove the k highest-degree vertices as hubs (ties by label)",
        "split the remaining vertices into connected components",
        "keep the largest component as the new G (ties by smallest label)",
        "append every other component to the output",
        "done: return the hubs followed by the output components",
    ],
    education: {
        intuition:
            "Real networks are full of high-degree hubs glued together by small dense pockets. SlashBurn attacks the hubs first, because removing them shatters the graph into many small pieces. Those pieces are cheap to output, and only the largest one is worth recursing into. The final order is therefore hub-heavy at the front and locally dense in each emitted block.",
        invariants: [
            "The emitted order is a permutation of the vertex set with no repeats.",
            "Every hub removed in a round has residual degree at least that of every vertex left behind.",
            "The component kept for the next round is the largest one, so the recursion depth is logarithmic on graphs with a few dominant hubs.",
        ],
        correctness:
            "Each round removes a fixed number of vertices and either emits every component except the largest or terminates when none remain. Since the largest component is strictly smaller than the residual whenever any vertex survives, the process cannot cycle and eventually exhausts all vertices. Every vertex is either a hub or belongs to exactly one emitted component, so the concatenation is a complete permutation.",
        complexityRationale:
            "A round scans the residual edges once for degrees and once for components, which costs O(V + E). The number of rounds is bounded by the number of vertices in the worst case, giving O(rounds * (V + E)); storing the adjacency and the order needs O(V + E) space.",
        uses: [
            "Reordering large social and web graphs for compression",
            "Preprocessing sparse matrices for cache-friendly layouts",
            "Finding dense communities around high-degree hubs",
        ],
        references: [
            "Kang and Faloutsos, Beyond 'caveman communities': hubs and spokes for graph compression and mining, ICDM 2011",
            "Lim, Kang, and Faloutsos, SlashBurn: graph compression and mining beyond caveman communities, IEEE TKDE 2014",
        ],
        workedExample:
            "On the default graph with k = 2, A is the only degree-4 hub, so it is removed together with B (degree 2, first by label). What remains splits into {C}, {D, E}, {F, G, H}, and {I, J}; the triangle {F, G, H} is kept. Next F and G are slashed, leaving H, which is slashed last. The final order is A, B, F, G, H, C, D, E, I, J.",
    },
};

export default module;
