/**
 * zero-forcing-number.ts – Zero Forcing Number by Exact Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Color a set of vertices black and the rest white. A black vertex with exactly
 * one white neighbor forces that neighbor black. Repeat until no move is left.
 * A set whose closure is the whole graph is a zero forcing set, and the zero
 * forcing number Z(G) is the smallest such set. This module computes Z(G) by
 * trying candidate sets in increasing size.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * (V + E)) worst case
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Black vertices are green, the forcing vertex yellow, the forced one cyan.
 *   - Rejected candidates are replayed before the winning set.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame, VisualEntity } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GraphTask {
    adjacency?: Record<string, string[]>;
}

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

interface ClosureResult {
    black: Set<string>;
    moves: Array<[string, string]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GraphTask | null) ?? {};
    const raw = task.adjacency ?? DEFAULT_ADJACENCY;
    const vertices = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const adjacency = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const seen = new Set<string>();
    const edgeList: VisualEdge[] = [];
    for (const [a, list] of Object.entries(raw)) {
        for (const b of list) {
            if (!adjacency.has(a) || !adjacency.has(b) || a === b) continue;
            if (!adjacency.get(a)?.includes(b)) adjacency.get(a)?.push(b);
            if (!adjacency.get(b)?.includes(a)) adjacency.get(b)?.push(a);
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edgeList.push({
                id: `edge-${key}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }
    for (const v of vertices) adjacency.get(v)?.sort();

    const nodes: VisualEntity[] = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    let step = 0;

    const closure = (initial: string[]): ClosureResult => {
        const black = new Set(initial);
        const moves: Array<[string, string]> = [];
        let changed = true;
        while (changed) {
            changed = false;
            for (const v of vertices) {
                if (!black.has(v)) continue;
                const white = (adjacency.get(v) ?? []).filter((u) => !black.has(u));
                if (white.length === 1) {
                    const forced = white[0] as string;
                    black.add(forced);
                    moves.push([v, forced]);
                    changed = true;
                    break;
                }
            }
        }
        return { black, moves };
    };

    const replay: Array<{ set: string[]; full: boolean; moves: Array<[string, string]> }> = [];
    let best: string[] | null = null;
    // shortcut: candidate enumeration is 2^n, so cap how many sets are closed.
    const MAX_CANDIDATES = 20000;
    let examined = 0;
    let exhausted = false;
    search: for (let size = 0; size <= vertices.length; size += 1) {
        const combo: number[] = Array.from({ length: size }, (_, i) => i);
        for (;;) {
            if (examined >= MAX_CANDIDATES) {
                exhausted = true;
                break search;
            }
            examined += 1;
            const chosen = combo.map((i) => vertices[i] as string);
            const { black, moves } = closure(chosen);
            const full = black.size === vertices.length;
            if (full) {
                best = chosen;
                replay.push({ set: chosen, full: true, moves });
                break search;
            }
            if (replay.length < 4) {
                replay.push({ set: chosen, full: false, moves });
            }
            let p = size - 1;
            while (p >= 0 && (combo[p] as number) === vertices.length - size + p) p -= 1;
            if (p < 0) break;
            (combo[p] as number) += 1;
            for (let q = p + 1; q < size; q += 1) combo[q] = (combo[q - 1] as number) + 1;
        }
    }

    const snap = (
        description: string,
        line: number,
        black: Set<string>,
        states: Record<string, EntityState>,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => {
            const id = String(n.value);
            return {
                ...n,
                state: states[id] ?? (black.has(id) ? "sorted" : "unvisited"),
            };
        }),
        edges: edgeList.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            bestSize: best?.length ?? -1,
            bestSet: best ? [...best] : [],
            ...meta,
        },
    });

    yield snap(
        "Zero forcing: grow a black set by forcing the unique white neighbor of a black vertex.",
        0,
        new Set(),
        {},
        { candidateSize: 0, blackCount: 0 },
    );
    step += 1;

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    let firstMoveShown = false;
    let stoppedShown = false;

    for (let index = 0; index < replay.length; index += 1) {
        const attempt = replay[index] as {
            set: string[];
            full: boolean;
            moves: Array<[string, string]>;
        };
        const black = new Set(attempt.set);
        const shown = attempt.moves.slice(0, 8);
        for (const [forcer, forced] of shown) {
            if (!firstMoveShown) {
                yield snap(
                    `Black ${forcer} has exactly one white neighbor, ${forced} – a forcing move is available.`,
                    1,
                    black,
                    { [forcer]: "comparing", [forced]: "active" },
                    { candidateSize: attempt.set.length, blackCount: black.size },
                );
                step += 1;
                firstMoveShown = true;
            }
            black.add(forced);
            yield snap(
                `Force ${forced} black from ${forcer}.`,
                2,
                black,
                { [forcer]: "comparing", [forced]: "active" },
                { candidateSize: attempt.set.length, blackCount: black.size },
            );
            step += 1;
        }

        if (!stoppedShown && attempt.moves.length <= shown.length) {
            yield snap(
                "No forcing move remains, so the closure of this candidate is final.",
                3,
                black,
                {},
                { candidateSize: attempt.set.length, blackCount: black.size },
            );
            step += 1;
            stoppedShown = true;
        }

        if (attempt.full) {
            for (const v of black) {
                const node = nodeById.get(`node-${v}`);
                if (node) node.state = "sorted";
            }
            yield snap(
                `Every vertex is black – {${attempt.set.join(", ")}} is a zero forcing set.`,
                4,
                black,
                {},
                { candidateSize: attempt.set.length, blackCount: black.size, accepted: true },
            );
            step += 1;
        } else if (index < replay.length - 1) {
            yield snap(
                `Closed at ${black.size} of ${vertices.length} vertices – reject this candidate and grow the size.`,
                5,
                black,
                {},
                { candidateSize: attempt.set.length, blackCount: black.size, accepted: false },
            );
            step += 1;
        }
    }

    yield snap(
        best !== null
            ? `Zero forcing number Z(G) = ${best.length}, witnessed by {${best.join(", ")}}.`
            : exhausted
              ? `Search capped after ${examined} candidate set(s) without finding a zero forcing set.`
              : `Zero forcing number Z(G) = 0, witnessed by the empty set.`,
        6,
        new Set(best ?? []),
        {},
        {
            candidateSize: best?.length ?? 0,
            blackCount: best?.length ?? 0,
            exhausted,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A black vertex with a single white neighbor has no choice: that neighbor must become black. Closing a starting set under this rule can flood the graph. The zero forcing number is the smallest seed that floods everything.",
        invariants: [
            "The black set only grows.",
            "Each forcing move is justified by exactly one white neighbor.",
            "The closure is independent of the order in which legal moves are applied.",
        ],
        correctness:
            "The closure is well defined: forcing a vertex never creates a new white neighbor, and the final closure is the same for any order of legal moves. Enumerating candidate seeds in increasing cardinality and accepting the first whose closure is the whole vertex set therefore returns a minimum zero forcing set, because every smaller set was tested and failed.",
        complexityRationale:
            "There are 2^V subsets in the worst case and each closure scans at most V vertices and their edges, giving O(2^V (V+E)) time. The adjacency and the black set use O(V+E) space.",
        uses: [
            "Bounding the minimum rank of a symmetric matrix with a given pattern",
            "Analyzing the controllability of quantum systems",
            "Power-grid monitoring and PMU placement",
        ],
        references: [
            "AIM Minimum Rank–Special Graphs Work Group, Zero forcing sets and the minimum rank of graphs, 2008",
            "Barioli, Fallat, Hogben and others, Zero forcing parameters and minimum rank problems",
        ],
        workedExample:
            "On an odd cycle, one black vertex forces around the cycle until a single white vertex remains next to two black vertices, so one seed is not enough; two well-placed seeds finish the job, giving Z(C_n) = 2.",
    },

    id: "zero-forcing-number",
    name: "Zero Forcing Number",
    category: "graph",
    complexity: { time: "O(2^V * (V + E))", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a candidate black set and all other vertices white",
        "find a black vertex with exactly one white neighbor",
        "force that white neighbor to become black",
        "stop when no forcing move is possible",
        "if every vertex is black, the candidate is a zero forcing set",
        "otherwise reject it and try a larger candidate",
        "return the smallest zero forcing set found",
    ],
};

export default module;
