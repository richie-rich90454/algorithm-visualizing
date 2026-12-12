/**
 * restriction-site-mapping.ts – Restriction Map from a Partial Digest
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A partial digest of a linear DNA molecule cuts at a random subset of the
 * restriction sites, so the measured fragment lengths are the distances
 * between every pair of cut positions, including the two ends. Reconstructing
 * the map means finding a set of positions containing 0 and the molecule
 * length L whose pairwise distances are exactly the measured multiset. A
 * backtracking search places the largest remaining distance at either end of
 * the current set and undoes the choice when it leads nowhere.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the number of sites in the worst case
 *   Space: O(L + s^2) – distance multiset and the current position set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per accepted cut position, with height equal to the position.
 *   - The candidate being tested is YELLOW (comparing).
 *   - A restored (backtracked) position is RED (error).
 *   - The final solution is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - 0 and L are always in the solution.
 *   - Every measured distance is used exactly as often as it occurs.
 *   - The pairwise distances of the solution reproduce the input multiset.
 *   - The search is deterministic because candidates are tried in a fixed order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_FRAGMENTS = [2, 3, 5, 5, 8, 10];

function makeBars(
    positions: number[],
    state: EntityState,
    current: number | null = null,
): VisualEntity[] {
    return [...positions]
        .sort((a, b) => a - b)
        .map((position, index) => ({
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(position),
            value: position,
            state: position === current ? "comparing" : state,
            x: 0,
            y: 0,
            width: 0,
            height: position,
            metadata: { index, position },
        }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { fragments?: number[] } | null) ?? {};
    const fragments = (task.fragments ?? DEFAULT_FRAGMENTS)
        .filter((value) => Number.isFinite(value) && value > 0)
        .map((value) => Math.round(value));

    const delta = new Map<number, number>();
    for (const fragment of fragments) delta.set(fragment, (delta.get(fragment) ?? 0) + 1);
    const largest = fragments.length > 0 ? Math.max(...fragments) : 0;
    const removeOne = (value: number): void => {
        const count = (delta.get(value) ?? 0) - 1;
        if (count > 0) delta.set(value, count);
        else delta.delete(value);
    };
    const addOne = (value: number): void => {
        delta.set(value, (delta.get(value) ?? 0) + 1);
    };
    removeOne(largest);

    const positions: number[] = largest > 0 ? [0, largest] : [0];
    let solution: number[] | null = null;
    let step = 0;
    let budget = 20000;
    let backtracked = false;

    const snap = (
        description: string,
        line: number,
        current: number | null = null,
        state: EntityState = "active",
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(positions, state, current),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            positions: [...positions].sort((a, b) => a - b),
            remaining: [...delta.entries()]
                .sort((a, b) => b[0] - a[0])
                .flatMap(([value, count]) => new Array<number>(count).fill(value)),
            moleculeLength: largest,
            ...extra,
        },
    });

    yield snap(
        `Molecule length ${largest}; the fragment multiset has ${fragments.length} entries and starts with ends 0 and ${largest}.`,
        0,
        null,
        "highlight",
    );

    if (fragments.length === 0 || largest === 0) {
        yield snap("No positive fragment lengths: the map is just the origin.", 6, null, "sorted", {
            solution: [0],
        });
        return;
    }

    function* search(): Generator<VisualFrame, boolean, unknown> {
        if (budget <= 0) return false;
        budget -= 1;

        if (delta.size === 0) {
            solution = [...positions].sort((a, b) => a - b);
            yield snap(
                `All distances are used: ${solution.join(", ")} is a valid map.`,
                1,
                null,
                "sorted",
                {
                    solution,
                },
            );
            return true;
        }
        yield snap(
            `${delta.size} distinct length(s) remain; continue the search.`,
            1,
            null,
            "active",
        );

        let y = 0;
        for (const value of delta.keys()) y = Math.max(y, value);
        yield snap(`Largest remaining length is y = ${y}.`, 2, null, "comparing", { y });

        const candidates = y === largest - y ? [y] : [y, largest - y];
        for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex += 1) {
            const candidate = candidates[candidateIndex] as number;
            yield snap(
                `Try candidate ${candidate} (option ${candidateIndex + 1} of ${candidates.length}).`,
                3,
                candidate,
                "comparing",
                {
                    candidate,
                },
            );

            const distances = positions.map((position) => Math.abs(candidate - position));
            const feasible = distances.every((distance) => (delta.get(distance) ?? 0) > 0);
            yield snap(
                feasible
                    ? `Every distance from ${candidate} to the current map is available.`
                    : `Candidate ${candidate} needs a distance that is no longer available – reject it.`,
                4,
                candidate,
                feasible ? "comparing" : "error",
                { candidate, feasible },
            );
            if (!feasible) continue;

            for (const distance of distances) removeOne(distance);
            positions.push(candidate);
            yield snap(
                `Place ${candidate}, removing ${distances.length} distance(s) from the multiset.`,
                5,
                candidate,
                "path",
                {
                    candidate,
                },
            );

            const found = yield* search();
            if (found) return true;

            positions.splice(positions.indexOf(candidate), 1);
            for (const distance of distances) addOne(distance);
            backtracked = true;
            yield snap(
                `Recursion below ${candidate} failed: restore the multiset and remove it.`,
                5,
                candidate,
                "error",
                {
                    candidate,
                },
            );
        }

        yield snap(
            "No candidate worked at this level, so backtrack to the caller.",
            6,
            null,
            "error",
            {
                backtracked,
            },
        );
        return false;
    }

    const found = yield* search();
    yield snap(
        found && solution
            ? `Done: restriction map ${(solution as number[]).join(", ")}.`
            : "Done: no restriction map is consistent with the fragment multiset.",
        6,
        null,
        found ? "sorted" : "error",
        { solution: solution ?? [], found },
    );
}

const module: AlgorithmModule = {
    id: "restriction-site-mapping",
    name: "Restriction Site Mapping",
    category: "computational-biology",
    complexity: { time: "O(exponential)", space: "O(L + s²)" },
    defaultInput: { fragments: DEFAULT_FRAGMENTS },
    visualType: "array",
    run,
    pseudocode: [
        "Δ ← fragment lengths; L ← max(Δ); X ← {0, L}; remove L from Δ",
        "if Δ is empty, X is a solution",
        "y ← largest remaining length",
        "for candidate in {y, L − y} with duplicates removed",
        "   if every |candidate − x| for x in X is present in Δ",
        "      remove those distances; add candidate to X; recurse, restoring on failure",
        "done: backtrack when no candidate works, otherwise report the reconstructed map",
    ],
    education: {
        intuition:
            "A partial digest measures not only adjacent fragments but every distance between two cuts. That is very informative: the largest measurement must be the whole molecule, and the next largest must sit at one of the two ends. Guessing a side, checking which distances it explains, and undoing the guess when it leads to a contradiction is enough to recover the map. The guesswork is why the method is exponential in the worst case, but real molecules have few sites and contradictions prune the tree quickly.",
        invariants: [
            "Positions in X are distinct and include 0 and L.",
            "Every distance removed from Δ is exactly a distance between two positions of X.",
            "The multiset Δ always equals the input minus the pairwise distances of X.",
        ],
        correctness:
            "Any valid map contains 0, L and the largest measured distance y somewhere. If y is a cut, all distances from y to existing cuts appear in Δ; otherwise L - y is that cut, because the map is symmetric under reflecting every position p to L - p. The search tries both, removes exactly the explained distances, and recurses. If a branch fails, no completion exists with that choice, so restoring the state loses nothing. Therefore the first complete branch that empties Δ has exactly the input multiset as its pairwise distances, and the exhaustive search returns nothing only when no map exists.",
        complexityRationale:
            "Each level of the recursion chooses among at most two candidates and removes at least one distance, so the depth is bounded by the number of distances. In the worst case the search explores an exponential number of branches. Storing the distance counts costs O(L) entries and the current position set has at most O(sqrt(L)) elements, each distance check scanning it.",
        uses: [
            "Reconstructing restriction maps from gel electrophoresis data",
            "Teaching backtracking with a real experimental problem",
            "Recovering cut positions for cloning and digest design",
            "Validating whether a measured fragment set is physically consistent",
        ],
        references: [
            "S. S. Skiena, W. D. Smith and P. Lemke, Reconstructing sets from interpoint distances, Proceedings of the Sixth Annual Symposium on Computational Geometry (1990)",
            "P. Lemke, S. S. Skiena and W. D. Smith, Reconstructing sets from interpoint distances, Discrete and Computational Geometry (2003)",
            "R. C. Read, The turnpike problem, 1978",
        ],
        workedExample:
            "For the multiset {2, 3, 5, 5, 8, 10} the molecule length is 10 and the first set is {0, 10}. The largest remaining length is 8, and both 8 and 2 are distances to {0, 10} that occur in the multiset. Placing 8 leaves {3, 5, 5}; placing 5 next explains 5, 5 and 3 and yields the map {0, 5, 8, 10}. The alternative 2 also works and gives the mirror map {0, 2, 5, 10}; both are valid because a map and its reflection are indistinguishable from pairwise distances alone.",
    },
};

export default module;
