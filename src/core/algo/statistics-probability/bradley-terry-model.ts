/**
 * bradley-terry-model.ts - Bradley-Terry Paired-Comparison Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Bradley-Terry model assigns each player i a positive strength pi_i and
 * says that, in a match between i and j, player i wins with probability
 * pi_i / (pi_i + pi_j). Given how often each pair played and who won, the
 * maximum-likelihood strengths solve a fixed-point system. Zermelo's iteration
 * finds it by repeatedly setting
 *
 *   pi_i <- W_i / sum_{j != i} n_ij / (pi_i + pi_j)
 *
 * where W_i is the total wins of i and n_ij is the number of matches between i
 * and j. Strengths are renormalized to sum to one after each sweep, and the
 * process stops when the largest relative change is tiny.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2) for n players
 *   Space: O(n^2) for the win matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Players are nodes on a circle; matches are edges labeled wins-losses.
 *   - The player being updated is highlighted.
 *   - Node labels show the current strength.
 *
 * References: Bradley and Terry, "Rank Analysis of Incomplete Block Designs",
 * Biometrika, 1952; Hunter, "MM Algorithms for Generalized Bradley-Terry
 * Models", Annals of Statistics, 2004.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface BradleyTerryInput {
    players?: string[];
    wins?: number[][];
    iterations?: number;
    tolerance?: number;
}

/** Circular node positions with one node per player. */
function makeEntities(
    players: string[],
    strengths: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    return players.map((name, index) => {
        const angle = (2 * Math.PI * index) / (players.length || 1) - Math.PI / 2;
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === active) {
            state = "active";
        }
        return {
            id: `player-${index}`,
            type: "node" as const,
            label: `${name}: ${(strengths[index] ?? 0).toFixed(3)}`,
            value: strengths[index] ?? 0,
            state,
            x: 160 + 100 * Math.cos(angle),
            y: 140 + 100 * Math.sin(angle),
            width: 0,
            height: 0,
            metadata: { index, name },
        };
    });
}

/** One edge per played pair, labeled wins-losses. */
function makeEdges(wins: number[][]): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 0; i < wins.length; i += 1) {
        for (let j = i + 1; j < wins.length; j += 1) {
            const forward = wins[i]?.[j] ?? 0;
            const backward = wins[j]?.[i] ?? 0;
            if (forward + backward > 0) {
                edges.push({
                    id: `match-${i}-${j}`,
                    sourceId: `player-${i}`,
                    targetId: `player-${j}`,
                    label: `${forward}-${backward}`,
                    state: "idle",
                    directed: false,
                });
            }
        }
    }
    return edges;
}

/** The Bradley-Terry generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BradleyTerryInput | null) ?? {};
    const players =
        Array.isArray(task.players) && task.players.length > 0
            ? task.players.slice(0, 30).map(String)
            : ["A", "B", "C", "D"];
    const n = players.length;
    const wins: number[][] =
        Array.isArray(task.wins) && task.wins.length === n
            ? task.wins.map((row, i) =>
                  Array.from({ length: n }, (_unused, j) =>
                      i === j ? 0 : Math.max(0, Number(row[j] ?? 0)),
                  ),
              )
            : [
                  [0, 3, 2, 5],
                  [0, 0, 4, 1],
                  [0, 0, 0, 3],
                  [1, 0, 0, 0],
              ];
    const maxIterations = Math.min(
        300,
        Math.max(1, Math.floor(Number(task.iterations ?? 200)) || 200),
    );
    const tolerance = Math.max(1e-14, Number(task.tolerance ?? 1e-8) || 1e-8);

    const matches: number[][] = wins.map((row, i) =>
        row.map((value, j) => (i === j ? 0 : value + (wins[j]?.[i] ?? 0))),
    );
    const totalWins = wins.map((row, i) =>
        row.reduce((sum, value, j) => sum + (i === j ? 0 : value), 0),
    );

    let strengths = new Array(n).fill(1 / n) as number[];
    const base = { n, maxIterations, tolerance, players: players.slice() };

    yield {
        stepNumber: 0,
        entities: makeEntities(players, strengths, -1, false),
        edges: makeEdges(wins),
        description: `Read ${n} players and their pairwise win counts.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { ...base, phase: "read", wins: wins.map((row) => row.slice()) },
    };

    yield {
        stepNumber: 1,
        entities: makeEntities(players, strengths, -1, false),
        edges: makeEdges(wins),
        description: `Initialized every strength to 1 / ${n} = ${(1 / n).toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { ...base, phase: "init", strengths: strengths.slice() },
    };

    let step = 2;
    let iteration = 0;
    let maxChange = Infinity;
    let converged = false;
    for (; iteration < maxIterations; iteration += 1) {
        const previous = strengths.slice();
        for (let i = 0; i < n; i += 1) {
            let denominator = 0;
            for (let j = 0; j < n; j += 1) {
                if (i === j) continue;
                const played = matches[i]?.[j] ?? 0;
                if (played > 0) denominator += played / ((strengths[i] ?? 0) + (strengths[j] ?? 0));
            }
            strengths[i] = denominator > 0 ? (totalWins[i] ?? 0) / denominator : 0;
            yield {
                stepNumber: step,
                entities: makeEntities(players, strengths, i, false),
                edges: makeEdges(wins),
                description: `Player ${players[i]} wins ${totalWins[i]} matches; updated strength to ${(strengths[i] ?? 0).toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: {
                    ...base,
                    phase: "update",
                    iteration,
                    current: i,
                    strengths: strengths.slice(),
                },
            };
            step += 1;
        }

        const sum = strengths.reduce((acc, value) => acc + value, 0);
        strengths = sum > 0 ? strengths.map((value) => value / sum) : strengths;
        maxChange = Math.max(...strengths.map((value, i) => Math.abs(value - (previous[i] ?? 0))));
        yield {
            stepNumber: step,
            entities: makeEntities(players, strengths, -1, false),
            edges: makeEdges(wins),
            description: `Normalized the strengths to sum to one.`,
            codeLineNumber: 3,
            layout: "graph",
            meta: { ...base, phase: "normalize", iteration, strengths: strengths.slice() },
        };
        step += 1;

        converged = maxChange < tolerance;
        yield {
            stepNumber: step,
            entities: makeEntities(players, strengths, -1, false),
            edges: makeEdges(wins),
            description: converged
                ? `Largest relative change ${maxChange.toExponential(2)} is below the tolerance; stopping.`
                : `Largest relative change ${maxChange.toExponential(2)} is above the tolerance; continuing.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: {
                ...base,
                phase: "check",
                iteration,
                strengths: strengths.slice(),
                maxChange,
                converged,
            },
        };
        step += 1;
        if (converged) break;
    }

    const ranking = players
        .map((name, index) => ({ name, strength: strengths[index] ?? 0 }))
        .sort((a, b) => b.strength - a.strength || a.name.localeCompare(b.name));

    yield {
        stepNumber: step,
        entities: makeEntities(players, strengths, -1, true),
        edges: makeEdges(wins),
        description: `Done after ${iteration + 1} sweep(s): ranking ${ranking.map((entry) => entry.name).join(" > ")}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            ...base,
            phase: "done",
            strengths: strengths.slice(),
            ranking,
            maxChange,
            converged,
            wins: wins.map((row) => row.slice()),
        },
    };
}

/** The Bradley-Terry module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Each player carries a hidden strength. When two play, the chance the stronger one wins is its strength divided by the sum of the two strengths. Given many match results, the strengths that best explain the outcomes can be found by a simple fixed-point loop: a player's new strength is its win count divided by how much resistance it met from the opponents it actually played.",
        invariants: [
            "All strengths stay non-negative and are renormalized to sum to one.",
            "The likelihood increases with every Zermelo update until the fixed point.",
            "At the solution each player's wins equal its strength times the sum of expected fractions against every opponent.",
        ],
        correctness:
            "The log-likelihood of the Bradley-Terry model is concave in the log-strengths, and the Zermelo update is a minorization-maximization step, so the likelihood is nondecreasing and converges to the maximum in the interior. The normalizing constant does not change the win probabilities, which are scale invariant. The test verifies the fixed-point (balance) equations and the reversal symmetry of the ranking.",
        complexityRationale:
            "One sweep updates each of n players, and each update sums over n opponents, so a sweep is O(n^2). With a fixed number of sweeps the total is O(iterations n^2), and the win matrix needs O(n^2) storage.",
        uses: [
            "Ranking players in chess, tennis, or online games",
            "Comparing products or services from pairwise preferences",
            "Aggregating human preference votes for models",
        ],
        references: [
            "Bradley and Terry, Rank Analysis of Incomplete Block Designs, Biometrika, 1952",
            "Hunter, MM Algorithms for Generalized Bradley-Terry Models, Annals of Statistics, 2004",
            "Zermelo, Die Berechnung der Turnier-Ergebnisse als ein Maximumproblem, 1929",
        ],
        workedExample:
            "Four players with A winning most of its games start evenly. After a few sweeps A's strength rises while D's falls, the sum staying at one. At the fixed point, A's observed wins equal what the model expects from its strength against everyone it played.",
    },
    id: "bradley-terry-model",
    name: "Bradley-Terry Model",
    category: "statistics-probability",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: { iterations: 200, tolerance: 1e-8 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the players and the pairwise win counts",
        "initialize every strength to 1 / n",
        "for each player update strength = wins / sum over opponents of matches / (strength + opponent strength)",
        "normalize the strengths to sum to one",
        "repeat until the largest relative change is below the tolerance",
        "done: report the strengths and the ranking",
    ],
};

export default module;
