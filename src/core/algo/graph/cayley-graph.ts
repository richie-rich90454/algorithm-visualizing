/**
 * cayley-graph.ts - Cayley Graph of a Cyclic Group
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a group and a generating set S, the Cayley graph has one vertex per
 * group element and an edge from g to g·s for every generator s. Here the
 * group is the cyclic group Z_n under addition, so the graph is a circulant:
 * vertex i is joined to i + s and i - s for each s in S.
 *
 * The graph records the group's structure. It is always |S|-regular, and left
 * multiplication is a graph automorphism, so it is vertex-transitive. The
 * generators reach every element exactly when the graph is connected, and the
 * distance from the identity is the length of the shortest word in S that
 * spells the element.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * |S|) to build the edges and run BFS
 *   Space: O(n + E) for the graph and the distance table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The BFS frontier is YELLOW (comparing).
 *   - Already reached elements are GREEN (visited).
 *   - Edges of the BFS tree are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Degree is |S| at every vertex.
 *   - Connected exactly when gcd(n, S) = 1.
 *   - Diameter is the largest word length needed to reach an element.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface CayleyInput {
    n?: number;
    generators?: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CayleyInput | null) ?? {};
    const rawN = Number(task.n ?? 8);
    const n = Number.isFinite(rawN) ? Math.max(3, Math.min(12, Math.floor(rawN))) : 8;
    const rawGens = Array.isArray(task.generators)
        ? task.generators.filter(
              (value): value is number => typeof value === "number" && Number.isFinite(value),
          )
        : [1, 2];
    const normalized = new Set<number>();
    for (const value of rawGens.length > 0 ? rawGens : [1, 2]) {
        const residue = ((Math.floor(value) % n) + n) % n;
        if (residue !== 0) {
            normalized.add(residue);
            normalized.add((n - residue) % n);
        }
    }
    if (normalized.size === 0) {
        normalized.add(1);
        normalized.add(n - 1);
    }
    const generators = [...normalized].sort((a, b) => a - b);
    const labels = Array.from({ length: n }, (_, i) => String(i));
    const edgeSet = new Set<string>();

    let stepNumber = 0;

    const buildNodes = (states: Record<string, EntityState>): VisualFrame["entities"] =>
        makeGraphNodes(labels).map((node) => {
            const label = String(node.metadata["label"]);
            return { ...node, state: states[label] ?? "unvisited" };
        });

    const buildEdges = (active: Set<string> = new Set()): VisualFrame["edges"] =>
        [...edgeSet]
            .sort((a, b) => {
                const [a0, a1] = a.split("-").map(Number) as [number, number];
                const [b0, b1] = b.split("-").map(Number) as [number, number];
                return a0 - b0 || a1 - b1;
            })
            .map((pair) => {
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

    const dist = new Map<number, number>();
    const meta = (extra: Record<string, number | string | boolean> = {}) => ({
        n,
        generators: generators.join(","),
        degree: generators.length,
        vertices: n,
        edges: edgeSet.size,
        reached: dist.size,
        connected: dist.size === n,
        vertexTransitive: true,
        ...extra,
    });

    const snap = (
        description: string,
        line: number,
        states: Record<string, EntityState>,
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

    yield snap(`Start with the ${n} elements 0..${n - 1} of the cyclic group Z${n}.`, 0, {});

    for (const s of generators) {
        const added = new Set<string>();
        for (let g = 0; g < n; g += 1) {
            const target = (g + s) % n;
            if (target === g) {
                continue;
            }
            const pair = g < target ? `${g}-${target}` : `${target}-${g}`;
            if (!edgeSet.has(pair)) {
                edgeSet.add(pair);
                added.add(pair);
            }
        }
        yield snap(
            `Join every element g to g + ${s} (and back), adding ${added.size} edge(s).`,
            1,
            {},
            added,
            { generator: s },
        );
    }

    dist.set(0, 0);
    let frontier: number[] = [0];
    let level = 0;
    const bfsEdges = new Set<string>();
    while (frontier.length > 0) {
        const states: Record<string, EntityState> = {};
        for (const [vertex, distance] of dist) {
            states[String(vertex)] = distance < level ? "visited" : "comparing";
        }
        yield snap(
            `BFS level ${level}: frontier {${frontier.join(", ")}} at distance ${level} from 0.`,
            2,
            states,
            bfsEdges,
            { level, frontier: frontier.join(",") },
        );
        const next: number[] = [];
        for (const u of frontier) {
            for (const s of generators) {
                const v = (u + s) % n;
                if (!dist.has(v)) {
                    dist.set(v, level + 1);
                    next.push(v);
                    bfsEdges.add(u < v ? `${u}-${v}` : `${v}-${u}`);
                }
            }
        }
        frontier = next;
        level += 1;
    }

    const distanceTable = labels.map((label) => dist.get(Number(label)));
    yield snap(
        dist.size === n
            ? `The generators reach all ${n} elements, so the Cayley graph is connected.`
            : `Only ${dist.size} of ${n} elements are reachable, so the graph is disconnected.`,
        2,
        Object.fromEntries(labels.map((label) => [label, "visited" as EntityState])),
        bfsEdges,
        { distance: distanceTable.map((value) => value ?? -1).join(",") },
    );

    const diameter = dist.size === n ? Math.max(...[...dist.values()]) : -1;
    yield snap(
        `Distance from the identity: [${distanceTable.map((value) => value ?? "inf").join(", ")}].`,
        3,
        Object.fromEntries(labels.map((label) => [label, "sorted" as EntityState])),
        bfsEdges,
        { distance: distanceTable.map((value) => value ?? -1).join(",") },
    );
    yield snap(
        diameter >= 0
            ? `The diameter is the largest distance, ${diameter}.`
            : "The graph is disconnected, so the diameter is infinite.",
        4,
        {},
        bfsEdges,
        { diameter },
    );
    yield snap(
        `Every vertex has ${generators.length} incident edges, the size of the symmetric generating set.`,
        5,
        {},
    );
    yield snap(
        `Done: the ${generators.length}-regular Cayley graph of Z${n} on ${edgeSet.size} edges.`,
        6,
        {},
        bfsEdges,
        {
            diameter,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Cayley graph turns a group into a picture. Elements are vertices, and multiplying by a generator moves along an edge. Because the rule is the same at every element, the picture looks identical from every vertex. Distances measure how many generator steps are needed to spell an element, so the graph encodes the group's word metric.",
        invariants: [
            "Every vertex has degree |S| when S is symmetric and excludes the identity.",
            "Translation x -> x + t is an automorphism for every group element t.",
            "The graph is connected exactly when S generates the group.",
        ],
        correctness:
            "The construction adds an edge for every g and s, so the neighbor set of g is exactly {g + s : s in S}. Since addition is associative and invertible, the map x -> x + t preserves edges: g + s maps to (g + t) + s. Hence the graph is vertex-transitive and regular. BFS from 0 computes the shortest word length for each element, and it reaches every element precisely when the generated subgroup is the whole group.",
        complexityRationale:
            "There are n vertices and n * |S| directed generator steps, each adding at most one undirected edge, so construction is O(n * |S|). BFS visits every edge once, and the distance table and adjacency use O(n + E) space.",
        uses: [
            "Modeling interconnection networks for parallel computers",
            "Constructing expander graphs from groups",
            "Visualizing the word metric of a finitely generated group",
            "Analyzing circulant graphs and their spectra",
        ],
        references: [
            "A. Cayley, On the theory of groups, Proceedings of the London Mathematical Society 9 (1878)",
            "S. B. Akers and B. Krishnamurthy, A group-theoretic model for symmetric interconnection networks, IEEE Transactions on Computers 38 (1989)",
            "N. Biggs, Algebraic Graph Theory, Cambridge University Press, 1993",
        ],
        workedExample:
            "For Z8 with S = {1, 2, 6, 7}, vertex 0 is joined to 1, 2, 6, and 7. BFS gives distances 0, 1, 1, 2, 2, 3, 3, 2: element 4 needs three steps such as 1 + 1 + 2. The graph is 4-regular, connected because gcd(8, 1, 2) = 1, and has diameter 3.",
    },
    id: "cayley-graph",
    name: "Cayley Graph",
    category: "graph",
    complexity: { time: "O(n * |S|)", space: "O(n + E)" },
    defaultInput: { n: 8, generators: [1, 2] },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the elements of the group as vertices",
        "for each generator s, join g to g·s",
        "run BFS from the identity over the generators",
        "the distance of an element is its BFS depth",
        "the diameter is the largest distance",
        "every vertex has degree |S| by translation",
        "done: report the Cayley graph",
    ],
};

export default module;
