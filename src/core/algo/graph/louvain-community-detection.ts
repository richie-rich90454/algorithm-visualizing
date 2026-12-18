/**
 * louvain-community-detection.ts – Louvain Community Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Modularity Q scores a partition: dense inside links minus the share
 * expected by chance. Louvain climbs it greedily in two repeating phases.
 * Phase 1 moves each vertex into the neighboring community with the best
 * modularity gain. Phase 2 aggregates each community into a super-vertex
 * and repeats. On the barbell, phase 1 already separates {A,B,C} from
 * {D,E,F} at high modularity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V log V) typical – few passes with local gain checks
 *   Space: O(V + E) for communities, degrees, and adjacency
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A vertex switching community is YELLOW (comparing).
 *   - Its new community mates show GREEN (sorted).
 *   - Final communities each get their own color.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Greedy and fast, but the resolution limit can merge small groups.
 *   - The industry default first try for large-network communities.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const raw: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["C", "E", "F"],
        E: ["D", "F"],
        F: ["D", "E"],
    };

    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])];
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [];
    for (const [u, targets] of Object.entries(raw)) {
        for (const v of targets) {
            if (u === v || !adjacency[u] || !adjacency[v]) continue;
            if (!adjacency[u].includes(v)) adjacency[u].push(v);
            if (!adjacency[v].includes(u)) adjacency[v].push(u);
        }
    }
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const setE = (a: string, b: string, s: EntityState): void => {
        const e = edges.find((x) => x.sourceId === `node-${a}` && x.targetId === `node-${b}`);
        if (e) e.state = s;
    };
    const clr = (): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
    };
    let step = 0;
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
        yield snap("Empty graph – nothing to explore.", 0);
        return;
    }
    const m = Object.values(adjacency).reduce((x, vs) => x + vs.length, 0) / 2;
    const deg = new Map(labels.map((v) => [v, (adjacency[v] ?? []).length]));
    const comm = new Map(labels.map((v) => [v, v]));
    const q = (): number => {
        if (m === 0) return 0;
        let s = 0;
        for (const u of labels)
            for (const v of adjacency[u] ?? []) if (comm.get(u) === comm.get(v)) s += 1;
        let pen = 0;
        const tot = new Map<string, number>();
        for (const v of labels)
            tot.set(
                comm.get(v) as string,
                (tot.get(comm.get(v) as string) ?? 0) + (deg.get(v) as number),
            );
        for (const t of tot.values()) pen += (t * t) / (4 * m * m);
        return s / (2 * m) - pen;
    };
    yield snap(`Louvain phase 1: ${labels.length} singleton communities, Q=${q().toFixed(3)}.`, 0, {
        modularity: Math.round(q() * 1000) / 1000,
    });
    step += 1;
    let moved = true;
    let guard = 0;
    let displayCap = false;
    while (moved && guard < 4) {
        moved = false;
        guard += 1;
        for (const v of labels) {
            const home = comm.get(v) as string;
            const options = [...new Set((adjacency[v] ?? []).map((nb) => comm.get(nb) as string))];
            let bestC = home;
            let bestQ = q();
            for (const c of options) {
                if (c === home) continue;
                comm.set(v, c);
                const nq = q();
                if (nq > bestQ + 1e-9) {
                    bestQ = nq;
                    bestC = c;
                }
                comm.set(v, home);
            }
            if (bestC !== home) {
                comm.set(v, bestC);
                moved = true;
                clr();
                setN(v, "comparing");
                for (const u of labels) if (comm.get(u) === bestC && u !== v) setN(u, "sorted");
                yield snap(`${v} joins community ${bestC}: Q=${bestQ.toFixed(3)}.`, 1, {
                    community: bestC,
                });
                step += 1;
                if (step > 12) {
                    displayCap = true;
                    break;
                }
            }
        }
        if (displayCap) break;
    }
    yield snap(
        displayCap
            ? "Display cap reached; phase 1 stopped before convergence."
            : moved
              ? "Round cap reached; phase 1 stopped before convergence."
              : "No community move improves modularity – phase 1 converged.",
        2,
        {
            modularity: Math.round(q() * 1000) / 1000,
            converged: !moved && !displayCap,
            capped: moved || displayCap,
        },
    );
    step += 1;
    const groups = new Map<string, string[]>();
    for (const v of labels) {
        const c = comm.get(v) as string;
        if (!groups.has(c)) groups.set(c, []);
        (groups.get(c) as string[]).push(v);
    }
    clr();
    const palette: EntityState[] = ["sorted", "visited", "highlight"];
    let gi = 0;
    for (const members of groups.values()) {
        for (const x of members) setN(x, palette[gi % palette.length] as EntityState);
        gi += 1;
    }
    yield snap(
        `Phase 2 aggregate: ${[...groups.values()].map((x) => `{${x.sort().join(",")}}`).join(" ")} at Q=${q().toFixed(3)}.`,
        3,
        { communities: groups.size },
    );
    step += 1;
    yield snap("Done: aggregated communities at their modularity.", 4, {
        communities: groups.size,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Louvain finds communities by greedily maximizing modularity, which rewards dense internal links beyond chance expectation. Phase one moves each vertex to the neighboring community giving the largest modularity gain until no move helps. Phase two aggregates communities into super-vertices and repeats.",
        invariants: [
            "Modularity never decreases after an accepted move.",
            "Phase one ends when no single vertex move improves modularity.",
            "Aggregation preserves modularity so phase two optimizes the same objective.",
        ],
        correctness:
            "Each accepted move increases modularity, and phase one terminates because modularity is bounded above. Aggregation is modularity-preserving, so repeating the two phases is a valid coordinate ascent on modularity. The final partition is a local maximum, which is the guarantee Louvain provides.",
        complexityRationale:
            "Few passes over V and E are typical, giving about O(V log V) time in practice, with O(V + E) space for communities, degrees, and adjacency.",
        uses: [
            "Community detection in large social and information networks",
            "Segmenting graphs in biological and citation data",
            "A fast modularity-optimization baseline",
        ],
        references: [
            "Blondel et al., Fast Unfolding of Communities in Large Networks (2008)",
            "Newman and Girvan, Finding and Evaluating Community Structure in Networks (2004)",
        ],
        workedExample:
            "On the barbell graph, phase one evaluates moves and finds that grouping A, B, C raises modularity, as does grouping D, E, F, while moving across the bridge lowers it. The algorithm stops with those two communities at high modularity.",
    },
    id: "louvain-community-detection",
    name: "Louvain Community Detection",
    category: "graph",
    complexity: { time: "O(V log V)", space: "O(V + E)" },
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
        "start with every vertex in its own singleton community",
        "move each vertex to the neighboring community of best modularity gain",
        "repeat moves until no gain remains (phase 1 done)",
        "aggregate communities into super-vertices for phase 2",
        "done: communities such as {A,B,C} and {D,E,F} at high modularity",
    ],
};

export default module;
