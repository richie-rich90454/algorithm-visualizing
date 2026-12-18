/**
 * hamiltonian-cycle-backtracking.ts – Hamiltonian Cycle (Backtracking)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Hamiltonian cycle visits every vertex exactly once and returns to the
 * start. Backtracking builds the path step by step: extend it with an
 * unvisited neighbor of the last vertex, and when no neighbor is free,
 * backtrack to try another branch. If the path ever covers all vertices and
 * the last one links back to the start, the cycle closes. The square
 * A→B→C→D→A closes with no backtracking needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V!) worst case – exponential backtracking search
 *   Space: O(V) for the current path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Path vertices are YELLOW (comparing); tried edges BLUE (active).
 *   - Backtracked vertices revert to gray; the closed cycle is GREEN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - NP-complete: no known polynomial algorithm.
 *   - Pruning (dead-end detection) is what separates fast from slow solvers.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; start?: string } | null) ?? {};
    const raw: Record<string, string[]> = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "A"],
    };

    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])];
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) adjacency[label] = [];
    for (const [u, neighbors] of Object.entries(raw)) {
        for (const v of neighbors) {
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
    const start =
        task.start && adjacency[task.start] !== undefined ? task.start : (labels[0] as string);
    const path = [start];
    const nextIndex = [0];
    setN(start, "comparing");
    yield snap(`Backtracking Hamiltonian cycle from ${start}: extend or backtrack.`, 0, {});
    step += 1;
    let done = false;
    let truncated = false;
    let guard = 0;
    const MAX_STEPS = 2000;
    while (!done && path.length > 0) {
        if (guard >= MAX_STEPS) {
            truncated = true;
            break;
        }
        guard += 1;
        const last = path[path.length - 1] as string;
        if (path.length === labels.length) {
            if ((adjacency[last] ?? []).includes(start)) {
                setE(last, start, "path");
                for (const p of path) setN(p, "path");
                yield snap(
                    `Cycle closed: ${[...path, start].join("→")} visits every vertex once.`,
                    2,
                    { length: path.length + 1 },
                );
                step += 1;
                done = true;
            } else {
                const drop = path.pop() as string;
                nextIndex.pop();
                setN(drop, "unvisited");
                const prev = path[path.length - 1];
                if (prev !== undefined) setE(prev, drop, "idle");
                yield snap(
                    `Full path at ${drop} cannot close: backtrack to ${path.join("→") || "∅"}.`,
                    2,
                    { placed: path.length },
                );
                step += 1;
            }
            continue;
        }
        const neighbors = adjacency[last] ?? [];
        const i = nextIndex[nextIndex.length - 1] ?? 0;
        nextIndex[nextIndex.length - 1] = i + 1;
        if (i < neighbors.length) {
            const next = neighbors[i] as string;
            if (path.includes(next)) continue;
            path.push(next);
            nextIndex.push(0);
            setE(last, next, "active");
            setN(next, "comparing");
            yield snap(`Place ${next}: path ${path.join("→")}.`, 1, { placed: path.length });
            step += 1;
        } else {
            const drop = path.pop() as string;
            nextIndex.pop();
            if (path.length === 0) break;
            setN(drop, "unvisited");
            const prev = path[path.length - 1] as string;
            setE(prev, drop, "idle");
            yield snap(`Dead end at ${drop}: backtrack to ${path.join("→")}.`, 2, {
                placed: path.length,
            });
            step += 1;
        }
    }
    yield snap(
        done
            ? "Cycle closed – stopping the search."
            : truncated
              ? "Step budget reached – stopping."
              : "Search space exhausted – stopping.",
        3,
        {},
    );
    step += 1;
    if (!done) {
        clr();
        yield snap(
            truncated
                ? "No cycle found within the step budget."
                : "No Hamiltonian cycle exists from this start.",
            4,
            {},
        );
    } else {
        yield snap("Done: Hamiltonian cycle found.", 4, {});
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Hamiltonian cycle visits every vertex exactly once and returns to the start. Backtracking builds a path one vertex at a time, extending it with an unvisited neighbor and retreating when a dead end is reached. If the path covers all vertices and its last vertex links back to the start, a cycle is found.",
        invariants: [
            "The current path has no repeated vertex.",
            "Every path edge exists in the original graph.",
            "Backtracking only abandons branches that cannot complete a cycle.",
        ],
        correctness:
            "Each extension follows a real edge and avoids repeats, so any complete path is a Hamiltonian path. Closing it requires an edge from last vertex back to the start, giving a Hamiltonian cycle. Exhaustive backtracking tries every possible prefix, so if none closes, no Hamiltonian cycle exists.",
        complexityRationale:
            "The search tree can have up to O(V!) permutations, giving factorial worst-case time, while the current path uses O(V) space.",
        uses: [
            "Solving small instances of the traveling salesman decision problem",
            "Route planning with visit-once constraints",
            "A canonical example of exponential backtracking",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, backtracking",
            "Garey and Johnson, Computers and Intractability, Hamiltonian cycle",
        ],
        workedExample:
            "The square graph A-B-C-D-A starts at A. Extending A-B-C-D covers all vertices and D links back to A, so the cycle A-B-C-D-A closes with no backtracking. On a graph without that closing edge the search would retreat and try other branches.",
    },
    id: "hamiltonian-cycle-backtracking",
    name: "Hamiltonian Cycle (Backtracking)",
    category: "graph",
    complexity: { time: "O(V!)", space: "O(V)" },
    defaultInput: {
        graph: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
        start: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "path ← [start]",
        "extend the path with an unvisited neighbor of its last vertex",
        "dead end: backtrack; full path plus an edge home: close the cycle",
        "repeat until a cycle closes or all options are exhausted",
        "done: a Hamiltonian cycle, or proof that none exists",
    ],
};

export default module;
