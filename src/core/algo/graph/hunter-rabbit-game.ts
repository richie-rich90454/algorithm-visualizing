/**
 * hunter-rabbit-game.ts - Hunter-Rabbit Pursuit Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rabbit hides on an invisible vertex. Each round the hunter shoots one
 * vertex; if the rabbit is there it is caught, otherwise it must move along an
 * edge. The hunter sees only the set of vertices the rabbit could occupy.
 *
 * A state is a subset S of possible positions. Shooting v removes v and then
 * replaces the rest by their neighborhood. The hunter wins exactly when S can
 * be forced to the empty set. The least fixed point of winning states is
 * computed by retrograde analysis, then a winning line is replayed.
 *
 * On a four-cycle every shot maps the full set back to itself, so the rabbit
 * evades forever. On a path the hunter steadily corners it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * V^2) - fixed point over subsets, each shot scans V vertices
 *   Space: O(2^V) for the winning table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Possible rabbit positions are BLUE (visited).
 *   - The shot vertex flashes YELLOW (comparing).
 *   - Once caught, every node is GREEN (sorted).
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;

const MAX_VERTICES = 12;

function undirectedEdges(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of Object.keys(adjacency).sort()) {
        for (const b of [...(adjacency[a] ?? [])].sort()) {
            if (!adjacency[b] || a === b) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(a < b ? [a, b] : [b, a]);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adj } | null) ?? {};
    const raw: Adj = task.graph ?? {
        A: ["B"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C"],
    };
    const vertices = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const adjacency: Adj = {};
    for (const vertex of vertices) adjacency[vertex] = [];
    for (const [u, list] of Object.entries(raw)) {
        for (const v of list) {
            if (u === v || !adjacency[u] || !adjacency[v]) continue;
            if (!adjacency[u].includes(v)) adjacency[u].push(v);
            if (!adjacency[v].includes(u)) adjacency[v].push(u);
        }
    }
    const position = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const nodes = makeGraphNodes(vertices);
    const visualEdges: VisualEdge[] = undirectedEdges(adjacency).map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const neighborMask = vertices.map((v) => {
        let mask = 0;
        for (const w of adjacency[v] ?? []) {
            const index = position.get(w);
            if (index !== undefined) mask |= 1 << index;
        }
        return mask;
    });
    const full = n === 0 ? 0 : (1 << n) - 1;

    if (n > MAX_VERTICES) {
        yield {
            stepNumber: 0,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description: `Input has ${n} vertices; the exact game analysis is capped at ${MAX_VERTICES}, so the winner is undecided.`,
            codeLineNumber: 0,
            layout: "graph",
            meta: {
                hunterWins: "undecided",
                possible: n,
                shots: 0,
                winningStates: 0,
                capped: true,
            },
        };
        return;
    }

    const moveUnion = (mask: number): number => {
        let out = 0;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            const neighbors = neighborMask[i] ?? 0;
            out |= neighbors === 0 ? 1 << i : neighbors;
        }
        return out;
    };
    const afterShot = (mask: number, shot: number): number => moveUnion(mask & ~(1 << shot));

    const size = 1 << n;
    const winning = new Uint8Array(size);
    if (size > 0) winning[0] = 1;
    let changed = true;
    let sweeps = 0;
    while (changed) {
        changed = false;
        sweeps += 1;
        for (let mask = 1; mask < size; mask += 1) {
            if (winning[mask]) continue;
            for (let shot = 0; shot < n; shot += 1) {
                if (winning[afterShot(mask, shot)]) {
                    winning[mask] = 1;
                    changed = true;
                    break;
                }
            }
        }
    }
    const winningCount = winning.reduce((sum, value) => sum + value, 0);
    const hunterWins = winning[full] === 1;

    const rank = new Int32Array(size).fill(-1);
    if (size > 0) rank[0] = 0;
    for (let layer = 1; ; layer += 1) {
        let added = false;
        for (let mask = 1; mask < size; mask += 1) {
            if (rank[mask] >= 0) continue;
            for (let shot = 0; shot < n; shot += 1) {
                const next = rank[afterShot(mask, shot)] ?? -1;
                if (next >= 0 && next < layer) {
                    rank[mask] = layer;
                    added = true;
                    break;
                }
            }
        }
        if (!added) break;
    }

    let step = 0;
    let possible = full;
    let shot = -1;
    let caught = false;
    let shots = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const index = position.get(String(node.value)) ?? -1;
            const bit = 1 << index;
            node.state = caught
                ? "sorted"
                : index === shot
                  ? "comparing"
                  : possible & bit
                    ? "visited"
                    : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                hunterWins,
                possible: popcount(possible),
                shots,
                winningStates: winningCount,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(`Start with the possible set S = {${vertices.join(", ")}}.`, 0);

    yield snap(
        `Retrograde analysis finished after ${sweeps} sweep(s): ${winningCount} winning subsets.`,
        5,
    );

    yield snap(
        hunterWins
            ? `The full set is winning: some shot leads to a winning subset.`
            : `The full set is losing: every shot leads to a subset the rabbit can survive.`,
        4,
        { initialStateWinning: hunterWins },
    );

    if (hunterWins) {
        yield snap(`Follow a winning shot from the initial state.`, 6);
        for (let guard = 0; possible !== 0 && guard < 4 * size; guard += 1) {
            let chosen = -1;
            let bestRank = Number.POSITIVE_INFINITY;
            for (let candidate = 0; candidate < n; candidate += 1) {
                const nextRank = rank[afterShot(possible, candidate)] ?? -1;
                if (nextRank >= 0 && nextRank < bestRank) {
                    bestRank = nextRank;
                    chosen = candidate;
                }
            }
            if (chosen < 0) break;
            shot = chosen;
            shots += 1;
            yield snap(`Hunter shoots vertex ${vertices[shot]} now.`, 1, { shot: vertices[shot] });

            const remaining = possible & ~(1 << shot);
            if (remaining === 0) {
                possible = 0;
                caught = true;
                yield snap(`The rabbit had to be at ${vertices[shot]} - caught.`, 2, {
                    caught: true,
                });
                break;
            }
            yield snap(`Not caught at ${vertices[shot]}; the rabbit survives this shot.`, 2, {
                caught: false,
            });

            possible = moveUnion(remaining);
            const names = vertices.filter((_, index) => possible & (1 << index));
            yield snap(`The rabbit moves: S becomes {${names.join(", ")}}.`, 3);
        }
    }

    shot = -1;
    yield snap(
        hunterWins
            ? `Done: the hunter wins in ${shots} shot(s).`
            : `Done: the rabbit has an evasion strategy on this graph.`,
        7,
        { caught },
    );
}

function popcount(mask: number): number {
    let count = 0;
    let value = mask;
    while (value) {
        value &= value - 1;
        count += 1;
    }
    return count;
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The hunter cannot see the rabbit, only the set of places it could be. Shooting a vertex deletes it from that set, and then the set expands to the neighbors because the rabbit had to move. If the hunter can drive the set to empty, capture is guaranteed; if some nonempty set can be kept alive forever, the rabbit escapes.",
        invariants: [
            "The possible set always contains every position the rabbit could occupy.",
            "A shot removes exactly one vertex before the rabbit moves.",
            "Winning sets are closed under the rule that some shot reaches an already winning set.",
        ],
        correctness:
            "The empty set is a hunter win. The least fixed point adds a set only when the hunter has a shot whose resulting set is already winning, which is exactly the reachability-game recurrence. By induction on the fixed-point rank every marked set is a forced win. Any unmarked set has, for every shot, an unmarked successor, so the rabbit can always stay inside unmarked sets and evade; thus the initial set's label is exact.",
        complexityRationale:
            "There are 2^V possible sets. Each fixed-point sweep examines V shots per set and each shot expands at most V neighbors, so a sweep is O(2^V * V^2) and the number of sweeps is bounded by the number of sets. The winning table needs O(2^V) space.",
        uses: [
            "Pursuit-evasion and search games on graphs",
            "Reasoning about uncertainty in adversarial planning",
            "A compact teaching example of attractor computation",
        ],
        references: [
            "Haslegrave, The Hunter and the Rabbit, 2015",
            "Britnell and Wildon, Finding a Princess in a Palace, 2013",
        ],
        workedExample:
            "On a four-vertex path, shoot the second vertex: the rabbit must be among the other three and moves into the middle three. Repeat toward the end and the possible set shrinks to one vertex, which is then shot. On a four-cycle the full set maps to itself after every shot, so the hunter never makes progress.",
    },
    id: "hunter-rabbit-game",
    name: "Hunter-Rabbit Game",
    category: "graph",
    complexity: { time: "O(2^V * V^2)", space: "O(2^V)" },
    defaultInput: {
        graph: {
            A: ["B"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the possible set S = all vertices",
        "the hunter shoots a vertex v",
        "remove v from S; if S becomes empty the rabbit is caught",
        "the rabbit moves: S becomes the neighbors of the remaining positions",
        "a state is winning if some shot leads to a winning or empty state",
        "compute the least fixed point of winning states by retrograde analysis",
        "follow a winning shot from the initial state",
        "done: hunter wins, or the rabbit has a strategy to evade forever",
    ],
};

export default module;
