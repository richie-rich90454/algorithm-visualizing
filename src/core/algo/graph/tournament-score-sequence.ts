/**
 * tournament-score-sequence.ts - Landau's Tournament Score Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a tournament every pair of players meets once and exactly one of them
 * wins, so a tournament on n vertices has n(n-1)/2 games. The score of a
 * player is its number of wins. Landau's theorem says that a nondecreasing
 * sequence s1 <= s2 <= ... <= sn is a score sequence of some tournament
 * exactly when the first k scores sum to at least k(k-1)/2 for every k, with
 * equality for k = n. The inequality is necessary because the k weakest
 * players already play k(k-1)/2 games among themselves, and each of those
 * games awards one win inside the group.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for the sort plus O(n) for the prefix checks
 *   Space: O(n) for the sorted scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The player whose score is being added is YELLOW (comparing).
 *   - Scores already checked are GREEN (sorted).
 *   - A violated inequality turns the current player RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The conditions are sufficient as well as necessary, so the test is exact.
 *   - The total score always equals n(n-1)/2 for a genuine tournament.
 *   - A regular tournament exists only when n is odd; then every score is
 *     (n-1)/2 and all inequalities hold with equality at odd prefixes.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build the score nodes, one per sorted score. */
function makeNodes(scores: number[], states: EntityState[]): VisualEntity[] {
    if (scores.length === 0) {
        return [
            {
                id: "node-empty",
                type: "node",
                label: "no players",
                value: 0,
                state: "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { score: 0, index: 0 },
            },
        ];
    }
    return scores.map((score, index) => ({
        id: `node-${index}`,
        type: "node",
        label: String(score),
        value: score,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { score, index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { scores?: number[] } | null) ?? {};
    const raw = Array.isArray(task.scores)
        ? task.scores
        : Array.isArray(input)
          ? input
          : [1, 1, 2, 2];
    const scores = raw
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value))
        .map((value) => Math.trunc(value))
        .sort((a, b) => a - b);

    const n = scores.length;
    const states: EntityState[] = scores.map(() => "idle");
    let step = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(scores, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                total: scores.reduce((sum, value) => sum + value, 0),
                games: (n * (n - 1)) / 2,
                verdict: "pending",
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        n > 0
            ? `Sorted scores: [${scores.join(", ")}]. A tournament on ${n} players has ${(n * (n - 1)) / 2} games.`
            : "No scores were supplied; the empty sequence describes the empty tournament.",
        0,
        { phase: "sorted" },
    );

    const outOfRange = scores.findIndex((score) => score < 0 || score > n - 1);
    if (outOfRange >= 0) {
        states[outOfRange] = "error";
        yield snap(
            `Score ${scores[outOfRange]} at position ${outOfRange + 1} is outside 0..${Math.max(0, n - 1)}; no tournament can have it.`,
            1,
            { phase: "bounds", verdict: "no" },
        );
        return;
    }
    yield snap(`Every score lies between 0 and ${Math.max(0, n - 1)}.`, 1, { phase: "bounds" });

    let prefix = 0;
    yield snap("Start the running total at zero.", 2, {
        phase: "prefix",
        k: 0,
        prefix: 0,
        required: 0,
    });

    for (let k = 1; k <= n; k += 1) {
        yield snap(`Check the k = ${k} weakest players.`, 3, {
            phase: "loop",
            k,
            prefix,
            required: (k * (k - 1)) / 2,
        });

        const index = k - 1;
        const score = scores[index] as number;
        prefix += score;
        states[index] = "comparing";
        yield snap(`Add score ${score}: the prefix sum becomes ${prefix}.`, 4, {
            phase: "add",
            k,
            prefix,
            required: (k * (k - 1)) / 2,
        });

        const required = (k * (k - 1)) / 2;
        if (prefix < required) {
            states[index] = "error";
            yield snap(
                `Prefix sum ${prefix} is below the ${required} games inside these ${k} players; the sequence is not a score sequence.`,
                5,
                { phase: "reject", k, prefix, required, verdict: "no" },
            );
            return;
        }
        yield snap(`Prefix sum ${prefix} meets the required ${required} games.`, 5, {
            phase: "check",
            k,
            prefix,
            required,
        });
        states[index] = "sorted";
    }

    if (prefix === (n * (n - 1)) / 2) {
        yield snap(
            `All prefix inequalities hold and the total is exactly ${(n * (n - 1)) / 2}; a tournament with these scores exists.`,
            6,
            { phase: "accept", k: n, prefix, required: (n * (n - 1)) / 2, verdict: "yes" },
        );
    } else {
        yield snap(
            `The total ${prefix} differs from the ${(n * (n - 1)) / 2} games played; the sequence is not a score sequence.`,
            5,
            { phase: "reject", k: n, prefix, required: (n * (n - 1)) / 2, verdict: "no" },
        );
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Look at the k players with the fewest wins. Their games against each other already produce exactly k(k-1)/2 wins that must be distributed among them, so their combined score cannot be smaller. Sorting the sequence turns this observation into a prefix test, and Landau proved that passing every prefix test is also enough to build an actual tournament.",
        invariants: [
            "The scores stay sorted in nondecreasing order throughout the test.",
            "After checking k players, the prefix sum counts exactly their wins.",
            "Every accepted prefix satisfies sum of the first k scores >= k(k-1)/2.",
        ],
        correctness:
            "Necessity follows by counting the games inside the k lowest-scoring players. Sufficiency is Landau's theorem: if every prefix inequality holds and the total is correct, a tournament realizing the sequence can be constructed by repeatedly letting a maximum-score player beat the required number of other players and removing it. The final equality rules out a total that is too large, which is the only remaining failure mode.",
        complexityRationale:
            "Sorting costs O(n log n). The prefix loop touches each score once and performs constant work per score, so the whole test is O(n log n) time and O(n) space for the sorted copy and the node states.",
        uses: [
            "Validating standings tables in round-robin competitions",
            "Testing degree-like sequences in tournament graph generation",
            "Recognizing score vectors that arise in social choice and voting models",
        ],
        references: [
            "Landau, On Dominance Relations and the Structure of Animal Societies, 1953",
            "Moon, Topics on Tournaments, 1968",
            "Bang and Sharp, Score Sequences of Tournaments, 1979",
        ],
        workedExample:
            "For [1, 1, 2, 2] the prefixes are 1, 2, 4 against requirements 0, 1, 3, 6, all satisfied with total 6. One realization is a directed 4-cycle with one diagonal. For [0, 0, 3, 3] the second prefix is 0, below the required 1, so no tournament has these scores.",
    },
    id: "tournament-score-sequence",
    name: "Tournament Score Sequence (Landau)",
    category: "graph",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { scores: [1, 1, 2, 2] },
    visualType: "graph",
    run,
    pseudocode: [
        "sort the scores s1 <= s2 <= ... <= sn",
        "reject if some score is below 0 or above n-1",
        "prefix <- 0",
        "for k <- 1 to n",
        "prefix <- prefix + sk",
        "reject if prefix < k(k-1)/2",
        "accept: the sequence is a tournament score sequence",
    ],
};

export default module;
