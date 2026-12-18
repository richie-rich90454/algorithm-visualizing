/**
 * sir-epidemic.ts – SIR Epidemic on a Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The SIR model divides a population into Susceptible, Infectious, and
 * Recovered vertices. An infectious vertex passes the disease to each
 * susceptible neighbor; after a fixed infectious period it recovers and can
 * never be infected again. On a graph the contact structure decides how far
 * an outbreak spreads, which is why SIR is the standard toy model for
 * epidemics, rumors, and cascades.
 *
 * The simulation here is deterministic: vertices are processed in sorted
 * order and every infection lasts the same number of ticks, so the same graph
 * always produces the same frames.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V + E) * T) for T infectious ticks
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Susceptible vertices are GRAY (unvisited).
 *   - Infectious vertices are RED (error) and blink YELLOW while spreading.
 *   - Recovered vertices are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - States only move forward: susceptible to infectious to recovered.
 *   - The outbreak can only cross an edge, so disconnected components are
 *     independent.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Health = "S" | "I" | "R";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, string[]>;
            start?: string;
            infectiousPeriod?: number;
        } | null) ?? {};
    const raw: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "D"],
        C: ["A", "D"],
        D: ["B", "C", "E"],
        E: ["D"],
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
    const period = Math.max(1, Math.min(5, Math.floor(task.infectiousPeriod ?? 2)));

    const health = new Map<string, Health>(vertices.map((v) => [v, "S"]));
    const timer = new Map<string, number>(vertices.map((v) => [v, 0]));

    const stateFor = (v: string): EntityState => {
        const h = health.get(v);
        return h === "I" ? "error" : h === "R" ? "sorted" : "unvisited";
    };
    const paint = (): void => {
        for (const v of vertices) {
            const n = byId.get(`node-${v}`);
            if (n) n.state = stateFor(v);
        }
    };
    const clearEdges = (): void => {
        for (const e of edges) e.state = "idle";
    };
    const counts = (): { s: number; i: number; r: number } => {
        let s = 0;
        let i = 0;
        let r = 0;
        for (const v of vertices) {
            const h = health.get(v);
            if (h === "S") s += 1;
            else if (h === "I") i += 1;
            else r += 1;
        }
        return { s, i, r };
    };

    let step = 0;
    const snap = (description: string, codeLineNumber: number): VisualFrame => {
        const c = counts();
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: { tick: step, susceptible: c.s, infectious: c.i, recovered: c.r },
        };
    };

    paint();
    yield snap("Every vertex starts susceptible.", 0);
    step += 1;

    health.set(start, "I");
    timer.set(start, period);
    paint();
    yield snap(`Infect ${start} with an infectious period of ${period} tick(s).`, 1);
    step += 1;

    let tick = 0;
    while (counts().i > 0 && tick < 20) {
        yield snap(`Tick ${tick + 1}: infectious vertices attempt to spread.`, 2);
        step += 1;

        const infectious = vertices.filter((v) => health.get(v) === "I").sort();
        const newly: string[] = [];
        clearEdges();
        for (const u of infectious) {
            for (const v of [...(adjacency[u] ?? [])].sort()) {
                if (health.get(v) === "S") {
                    newly.push(v);
                    const e = edges.find(
                        (x) => x.sourceId === `node-${u}` && x.targetId === `node-${v}`,
                    );
                    if (e) e.state = "active";
                }
            }
        }
        const uniqueNew = [...new Set(newly)];
        yield snap(
            uniqueNew.length > 0
                ? `Contact traced: ${uniqueNew.join(", ")} exposed by ${infectious.join(", ")}.`
                : "No susceptible neighbor was reached this tick.",
            3,
        );
        step += 1;

        for (const v of uniqueNew) {
            health.set(v, "I");
            timer.set(v, period);
        }
        if (uniqueNew.length > 0) {
            paint();
            yield snap(`Newly infectious: ${uniqueNew.join(", ")} (full timer each).`, 4);
            step += 1;
        } else {
            yield snap("No new infections, so no timers are reset.", 4);
            step += 1;
        }

        const recovered: string[] = [];
        for (const u of infectious) {
            const left = (timer.get(u) ?? 1) - 1;
            timer.set(u, left);
            if (left <= 0) recovered.push(u);
        }
        yield snap(
            recovered.length > 0
                ? `Timer expired for ${recovered.join(", ")}.`
                : "Timers decremented; every infectious vertex is still contagious.",
            5,
        );
        step += 1;

        for (const u of recovered) health.set(u, "R");
        paint();
        yield snap(
            recovered.length > 0
                ? `Recovered: ${recovered.join(", ")}.`
                : "No recoveries this tick.",
            6,
        );
        step += 1;
        tick += 1;
    }

    const c = counts();
    yield snap(
        c.i > 0
            ? `Stopped at the ${tick}-tick cap with ${c.i} still infectious – ${c.s} susceptible, ${c.i} infectious, ${c.r} recovered (not an equilibrium).`
            : `Outbreak over – ${c.s} susceptible, ${c.i} infectious, ${c.r} recovered.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A disease needs three things on a graph: susceptible vertices to infect, infectious vertices to pass it on, and a clock that eventually removes infectious vertices. Each tick, infectious vertices try every incident edge, and vertices that have been infectious long enough become immune.",
        invariants: [
            "A vertex never returns to an earlier state: susceptible becomes infectious becomes recovered.",
            "The number of susceptible plus infectious plus recovered vertices always equals the vertex count.",
            "An infection can only appear at a vertex adjacent to a vertex that was infectious on the previous tick.",
        ],
        correctness:
            "The simulation applies the SIR transition rules simultaneously to every vertex in sorted order. New infections are collected before any state changes, so the result does not depend on iteration order. Repeating the same deterministic rule set on the same graph therefore yields the same trajectory.",
        complexityRationale:
            "Each tick scans the infectious vertices and their incident edges, so one tick costs O(V + E). With T ticks the total is O((V + E) * T), and the state arrays use O(V + E) space.",
        uses: [
            "Modeling the spread of disease through contact networks",
            "Studying rumor and information cascades in social graphs",
            "Evaluating vaccination or isolation strategies on a network",
        ],
        references: [
            "Kermack and McKendrick, A contribution to the mathematical theory of epidemics, 1927",
            "Newman, Networks: An Introduction, Oxford University Press, 2010",
        ],
        workedExample:
            "On a path A-B-C-D-E with the outbreak starting at C and a period of two ticks: C infects B and D on tick one. On tick two, B infects A and D infects E while C recovers. After the timers run out, all five vertices are recovered and none remain infectious.",
    },
    id: "sir-epidemic",
    name: "SIR Epidemic on a Graph",
    category: "graph",
    complexity: { time: "O((V + E) * T)", space: "O(V + E)" },
    defaultInput: {
        graph: { A: ["B", "C"], B: ["A", "D"], C: ["A", "D"], D: ["B", "C", "E"], E: ["D"] },
        start: "A",
        infectiousPeriod: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "mark every vertex susceptible",
        "infect the source and give it an infectious timer",
        "repeat while at least one vertex is infectious",
        "each infectious vertex tries to infect its susceptible neighbors",
        "newly infected vertices start with a full timer",
        "decrement the timer of every vertex that was already infectious",
        "recover vertices whose timer reaches zero",
        "done: report the susceptible, infectious, and recovered counts",
    ],
};

export default module;
