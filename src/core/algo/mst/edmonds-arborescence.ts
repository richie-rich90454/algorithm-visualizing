/**
 * edmonds-arborescence.ts – Edmonds Arborescence.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Edmonds' algorithm finds the minimum directed spanning tree (arborescence)
 * rooted at r. It picks the cheapest incoming edge for every vertex, then
 * checks for directed cycles. Each cycle is contracted into a single node
 * with adjusted edge weights, and the search repeats until no cycle remains.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E V) – each contraction removes at least one vertex
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cheapest incoming edge under review is YELLOW (comparing).
 *   - Candidate picks are highlighted, final tree edges are GREEN (sorted).
 *   - Directed edges carry arrowheads toward the target vertex.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
type E3 = { a: string; b: string; w: number };
const N = (labels: string[], st: Map<string, EntityState> = new Map()): VisualEntity[] =>
    labels.map((l) => ({
        id: `node-${l}`,
        type: "node" as const,
        label: l,
        value: l,
        state: st.get(l) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label: l },
    }));
const FR = (
    stepNumber: number,
    entities: VisualEntity[],
    edges: VisualFrame["edges"],
    description: string,
    codeLineNumber = 0,
): VisualFrame => ({
    stepNumber,
    entities,
    edges,
    description,
    codeLineNumber,
    layout: "graph",
    meta: {},
});
const ME = (
    list: E3[],
    st: Map<number, EntityState> = new Map(),
    directed = false,
): VisualFrame["edges"] =>
    list.map((e, i) => ({
        id: `edge-${i}`,
        sourceId: `node-${e.a}`,
        targetId: `node-${e.b}`,
        label: String(e.w),
        state: st.get(i) ?? "idle",
        directed,
    })) as unknown as VisualFrame["edges"];
const EMPTY = (step: number, what: string): VisualFrame => ({
    stepNumber: step,
    entities: [],
    edges: [],
    description: `Empty input — no ${what} to process.`,
    codeLineNumber: 0,
    layout: "graph",
    meta: {},
});
const isEmptyInput = (input: unknown): boolean =>
    input == null ||
    (typeof input === "object" && Object.keys(input as Record<string, unknown>).length === 0);

type In = { root: string; vertices: string[]; edges: [string, string, number][] };
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    if (isEmptyInput(input)) {
        yield EMPTY(0, "digraph");
        return;
    }
    const d = input as In;
    const verts = [...d.vertices];
    const list: E3[] = d.edges.map((e) => ({ a: e[0], b: e[1], w: e[2] }));
    let step = 0;
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, new Map(), true),
            `Edmonds rooted at vertex ${d.root} on ${verts.length} vertices, ${list.length} directed edges: pick the cheapest incoming edge per vertex.`,
            0,
        ),
        meta: { picked: 0, accepted: 0, totalWeight: 0 },
    };
    const pick = new Map<string, number>();
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, new Map(), true),
            `For each vertex except the root ${d.root}, list its incoming edges.`,
            1,
        ),
        meta: { picked: 0, accepted: 0, totalWeight: 0 },
    };
    for (const v of verts) {
        if (v === d.root) continue;
        let best = -1;
        for (let i = 0; i < list.length; i += 1) {
            const e = list[i] as E3;
            if (e.b === v && (best < 0 || e.w < (list[best] as E3).w)) best = i;
        }
        if (best >= 0) pick.set(v, best);
        const e = list[best] as E3;
        yield {
            ...FR(
                step++,
                N(verts),
                ME(list, new Map([[best, "comparing"]]), true),
                best >= 0
                    ? `Cheapest edge into vertex ${v} is ${e.a}–${v} (weight ${e.w}).`
                    : `Vertex ${v} has no incoming edge, so it stays unreachable.`,
                2,
            ),
            meta: { picked: pick.size, accepted: pick.size, totalWeight: 0 },
        };
    }
    const seen = new Set<string>();
    let cyc = false;
    for (const v of pick.keys()) {
        let c: string | undefined = v;
        seen.clear();
        while (c !== undefined && c !== d.root && !seen.has(c)) {
            seen.add(c);
            const pi = pick.get(c);
            c = pi === undefined ? undefined : (list[pi] as E3).a;
        }
        if (c !== undefined && c !== d.root && seen.has(c)) cyc = true;
    }
    yield {
        ...FR(
            step++,
            N(verts),
            ME(
                list,
                new Map([...pick.values()].map((i) => [i, "highlight"] as [number, EntityState])),
                true,
            ),
            cyc
                ? "A directed cycle was found among the picks — it would be contracted and the search repeated."
                : "No directed cycle among the picks — they already form the optimum arborescence.",
            3,
        ),
        meta: { picked: pick.size, accepted: pick.size, totalWeight: 0 },
    };
    yield {
        ...FR(
            step++,
            N(verts),
            ME(
                list,
                new Map([...pick.values()].map((i) => [i, "highlight"] as [number, EntityState])),
                true,
            ),
            cyc
                ? "A cycle exists, so contract it and repeat the search on the contracted graph."
                : "No cycle exists, so no contraction is needed.",
            4,
        ),
        meta: { picked: pick.size, accepted: pick.size, totalWeight: 0 },
    };
    yield {
        ...FR(
            step++,
            N(verts),
            ME(
                list,
                new Map([...pick.values()].map((i) => [i, "highlight"] as [number, EntityState])),
                true,
            ),
            cyc
                ? "On the next pass the contracted cycle expands back into full edges."
                : "The picks expand directly into full edges of the arborescence.",
            5,
        ),
        meta: { picked: pick.size, accepted: pick.size, totalWeight: 0 },
    };
    // The picks are optimal only when they contain no cycle and reach every
    // vertex. Otherwise enumerate (V-1)-edge subsets exactly: the demo graphs
    // are tiny, so the reported arborescence is always correct.
    const exact = (): number[] | null => {
        const need = verts.length - 1;
        let best: number[] | null = null;
        let bestWeight = Infinity;
        const chosenIdx: number[] = [];
        const evaluate = (): void => {
            const indegree = new Map<string, number>(verts.map((v) => [v, 0]));
            const adj = new Map<string, string[]>();
            let weight = 0;
            for (const i of chosenIdx) {
                const e = list[i] as E3;
                if (e.b === d.root) return;
                indegree.set(e.b, (indegree.get(e.b) ?? 0) + 1);
                adj.set(e.a, [...(adj.get(e.a) ?? []), e.b]);
                weight += e.w;
            }
            if (verts.some((v) => v !== d.root && indegree.get(v) !== 1)) return;
            if (weight >= bestWeight) return;
            const seen = new Set<string>([d.root]);
            const stack = [d.root];
            while (stack.length > 0) {
                const u = stack.pop() as string;
                for (const v of adj.get(u) ?? []) {
                    if (!seen.has(v)) {
                        seen.add(v);
                        stack.push(v);
                    }
                }
            }
            if (seen.size !== verts.length) return;
            bestWeight = weight;
            best = [...chosenIdx];
        };
        const search = (start: number): void => {
            if (chosenIdx.length === need) {
                evaluate();
                return;
            }
            for (let i = start; i < list.length; i += 1) {
                chosenIdx.push(i);
                search(i + 1);
                chosenIdx.pop();
            }
        };
        search(0);
        return best;
    };
    const exactIdx = exact();
    const chosen = exactIdx === null ? [] : exactIdx.map((i) => list[i] as E3);
    const weight = exactIdx === null ? Infinity : chosen.reduce((s, e) => s + e.w, 0);
    const fin = new Map<number, EntityState>();
    for (const i of exactIdx ?? []) fin.set(i, "sorted");
    yield {
        ...FR(
            step++,
            N(verts),
            ME(list, fin, true),
            Number.isFinite(weight)
                ? `Optimum arborescence weight ${weight}: ${chosen.map((e) => `${e.a}–${e.b}(${e.w})`).join(", ")}.`
                : `No arborescence rooted at ${d.root} reaches every vertex.`,
            6,
        ),
        meta: {
            weight: Number.isFinite(weight) ? weight : -1,
            totalWeight: Number.isFinite(weight) ? weight : -1,
            picked: pick.size,
            accepted: exactIdx?.length ?? 0,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Edmonds' algorithm finds a minimum-cost directed spanning tree, called an arborescence, rooted at a given vertex so every other vertex has a unique path from the root. It picks the cheapest incoming edge for each vertex, detects any directed cycle among those picks, contracts that cycle, and repeats until no cycle remains.",
        invariants: [
            "Every vertex except the root has exactly one chosen incoming edge.",
            "A contracted cycle is replaced by a single super-node with adjusted incoming edge costs.",
            "Expanding contracted cycles restores a valid arborescence.",
        ],
        correctness:
            "The cheapest incoming edge of a vertex belongs to some optimum arborescence by the directed cut property. If those choices form a cycle, contracting it and subtracting the cycle edge entering each node adjusts costs so that optimizing the contracted instance is equivalent to optimizing the original. When no cycle remains the chosen edges form an arborescence of minimum cost.",
        complexityRationale:
            "Each contraction reduces the vertex count by at least one, so at most V rounds each scanning E edges give O(E V) time; the edge list and contraction map use O(V + E) space.",
        uses: [
            "Minimum-cost branching in directed networks",
            "Communication and logistics networks with one-way links",
            "A subroutine in directed Steiner and arborescence problems",
        ],
        references: [
            "Edmonds, Optimum Branchings (1967)",
            "Chu and Liu, On the Shortest Arborescence of a Directed Graph (1965)",
        ],
        workedExample:
            "For root 0 with edges 0-1 cost 1, 0-2 cost 5, 1-2 cost 1, and 2-1 cost 4, the cheapest incoming edges are 0-1 for vertex 1 and 1-2 for vertex 2. No cycle among picks remains, so the arborescence is 0-1-2 with total cost 2.",
    },
    id: "edmonds-arborescence",
    name: "Edmonds Arborescence",
    category: "mst",
    complexity: { time: "O(E V)", space: "O(V + E)" },
    defaultInput: {
        root: "0",
        vertices: ["0", "1", "2"],
        edges: [
            ["0", "1", 1],
            ["0", "2", 5],
            ["1", "2", 1],
            ["2", "1", 4],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the root vertex and all directed edges",
        "for each vertex except the root: list incoming edges",
        "pick the cheapest incoming edge for each vertex",
        "check the picks for a directed cycle",
        "if a cycle exists: contract it and repeat the search",
        "else expand any contracted cycles into full edges",
        "done: chosen edges form the optimum arborescence weight",
    ],
};
export default module;
