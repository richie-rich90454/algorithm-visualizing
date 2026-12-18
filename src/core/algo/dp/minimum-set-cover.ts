/**
 * minimum-set-cover.ts – Minimum Set Cover (subset DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a universe of m elements and a family of sets, finds the fewest sets
 * whose union is the whole universe. dp[mask] is the minimum number of sets
 * needed to cover exactly the elements in mask. Each set either extends a
 * reachable mask or is ignored, so relaxing every set from every reachable
 * mask explores all covers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^m · s) – every mask tries every set
 *   Space: O(2^m) – one cost per subset
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The mask being expanded is YELLOW (comparing).
 *   - A newly improved mask is GREEN (sorted).
 *   - Unreachable masks stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Costs only decrease, never increase.
 *   - An unreachable full mask means no cover exists.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(dp: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    const columns = 8;
    return dp.map((cost, mask) => {
        const finite = Number.isFinite(cost);
        return {
            id: `cell-${mask}`,
            type: "cell" as const,
            label: finite ? String(cost) : "inf",
            value: finite ? cost : -1,
            state: states.get(mask) ?? (finite ? "visited" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(mask / columns), col: mask % columns, mask },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { universe?: number; sets?: number[][] } | null) ?? {};
    const requestedUniverse = Number(task.universe ?? 5);
    const universe = Number.isFinite(requestedUniverse)
        ? Math.min(Math.max(Math.floor(requestedUniverse), 0), 12)
        : 5;
    const rawSets: number[][] = (
        Array.isArray(task.sets)
            ? task.sets
            : [
                  [0, 1, 2],
                  [2, 3],
                  [3, 4],
                  [0, 4],
                  [1, 2, 3, 4],
              ]
    ).slice(0, 50);

    const masks: number[] = [];
    const seen = new Set<number>();
    for (const set of rawSets) {
        if (!Array.isArray(set)) continue;
        let bits = 0;
        for (const element of set) {
            if (element >= 0 && element < universe) bits |= 1 << element;
        }
        if (bits !== 0 && !seen.has(bits)) {
            seen.add(bits);
            masks.push(bits);
        }
    }

    const size = 1 << universe;
    const full = size - 1;
    const dp = new Array<number>(size).fill(Infinity);
    dp[0] = 0;
    let step = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | null>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta,
    });

    yield emit(
        new Map(),
        `Universe of ${universe} elements, ${masks.length} usable sets: ${masks
            .map((mask) => `{${mask.toString(2).padStart(universe, "0")}}`)
            .join(", ")}.`,
        0,
        { universe, sets: masks.length },
    );

    yield emit(new Map([[0, "sorted"]]), "dp[0] = 0: the empty cover costs nothing.", 1, {
        mask: 0,
        cost: 0,
    });

    for (let mask = 0; mask < size; mask += 1) {
        const cost = dp[mask] ?? Infinity;
        if (!Number.isFinite(cost)) continue;

        yield emit(new Map([[mask, "comparing"]]), `Expand mask ${mask} at cost ${cost}.`, 2, {
            mask,
            cost,
        });

        for (const set of masks) {
            yield emit(
                new Map([[mask, "comparing"]]),
                `Try set ${set.toString(2).padStart(universe, "0")} on mask ${mask}.`,
                3,
                { mask, set },
            );
            const next = mask | set;
            const candidate = cost + 1;
            if (candidate < (dp[next] ?? Infinity)) {
                dp[next] = candidate;
                yield emit(
                    new Map([
                        [mask, "comparing"],
                        [next, "sorted"],
                    ]),
                    `Mask ${next} improves to ${candidate} set(s).`,
                    4,
                    { mask: next, cost: candidate },
                );
            }
        }

        yield emit(new Map([[mask, "visited"]]), `Mask ${mask} is fully relaxed.`, 5, {
            mask,
            cost,
        });
    }

    const answer = dp[full] ?? Infinity;
    yield emit(
        new Map([[full, Number.isFinite(answer) ? "sorted" : "error"]]),
        Number.isFinite(answer)
            ? `Minimum cover uses ${answer} set(s).`
            : "No cover of the universe exists.",
        6,
        { answer: Number.isFinite(answer) ? answer : null },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Set cover is a shortest-path problem on the 2^m subsets of the universe. A set is an edge that adds its elements to the current covered mask at cost one. Relaxing every set from every reachable mask is Dijkstra-like dynamic programming with unit weights, so the first final cost for the full mask is optimal.",
        invariants: [
            "dp[mask] never increases during the run.",
            "dp[mask] is the best known number of sets covering exactly mask.",
            "Only masks with finite cost are expanded.",
        ],
        correctness:
            "Any cover can be ordered arbitrarily, and each prefix of it corresponds to a mask reachable by adding one set at a time, so its cost is considered. Conversely, every relaxation adds a real set, so each finite entry corresponds to an actual cover. Taking the minimum at the full mask therefore returns the optimum, or infinity when the universe cannot be covered.",
        complexityRationale:
            "There are 2^m masks and each reachable one tries all s sets, so time is O(2^m s). One cost per mask is stored, giving O(2^m) space.",
        uses: [
            "Selecting the fewest resources to cover requirements",
            "Test-case minimization in compilers",
            "Feature or sensor placement planning",
        ],
        references: [
            "Karp, Reducibility Among Combinatorial Problems, 1972",
            "Vazirani, Approximation Algorithms, Chapter 2",
        ],
        workedExample:
            "With universe {0,1,2,3,4} and sets {0,1,2}, {3,4}, the two sets cover everything, and no single set does, so the minimum is 2.",
    },
    id: "minimum-set-cover",
    name: "Minimum Set Cover",
    category: "dynamic-programming",
    complexity: { time: "O(2^m · s)", space: "O(2^m)" },
    defaultInput: {
        universe: 5,
        sets: [
            [0, 1, 2],
            [2, 3],
            [3, 4],
            [0, 4],
            [1, 2, 3, 4],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: read universe size m and the available sets",
        "dp[0] <- 0; dp[mask] <- infinity for every other mask",
        "for mask <- 0 to 2^m - 1 with dp[mask] finite:",
        "  for each set S:",
        "    next <- mask OR S; dp[next] <- min(dp[next], dp[mask] + 1)",
        "  finish mask once all sets are tried",
        "answer <- dp[full universe], or -1 when it stays infinite",
    ],
};

export default module;
