/**
 * quine-mccluskey.ts – Quine-McCluskey Minimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Converts a Boolean function given as minterms into a minimal sum of products.
 * Implicants that differ in exactly one fixed bit are merged into a larger cube
 * (that bit becomes a dash) until no merge is possible; the survivors are the
 * prime implicants. A covering chart then selects the essential primes and a
 * bounded branch-and-bound search picks the cheapest cover of the rest.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n) to build primes, exponential cover search in the worst case
 *   Space: O(3^n) for the implicant sets and the chart
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Merged implicants are PINK (highlight).
 *   - Minterms still needing cover are RED (error).
 *   - Covered minterms turn GREEN (sorted).
 *   - The term under consideration is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The result computes exactly the original function.
 *   - Every selected term is a prime implicant.
 *   - The cover is minimum in the number of product terms.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Render a value as a fixed-width binary string. */
function toBinary(value: number, variables: number): string {
    return value.toString(2).padStart(variables, "0");
}

/** Number of fixed one bits in a cube. */
function onesIn(bits: string): number {
    let count = 0;
    for (const bit of bits) {
        if (bit === "1") {
            count += 1;
        }
    }
    return count;
}

/** Whether cube `a` covers minterm value `b`. */
function covers(a: string, b: string): boolean {
    for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== "-" && a[i] !== b[i]) {
            return false;
        }
    }
    return true;
}

/** Merge two cubes when they differ in exactly one fixed bit. */
function merge(a: string, b: string): string | null {
    let difference = -1;
    for (let i = 0; i < a.length; i += 1) {
        if (a[i] === b[i]) {
            continue;
        }
        if (a[i] === "-" || b[i] === "-" || difference >= 0) {
            return null;
        }
        difference = i;
    }
    if (difference < 0) {
        return null;
    }
    return `${a.slice(0, difference)}-${a.slice(difference + 1)}`;
}

/** Literal count of a cube. */
function literals(bits: string): number {
    return [...bits].filter((bit) => bit !== "-").length;
}

/** Build grid cells for a frame. */
function makeCells(
    labels: string[],
    states: Map<number, EntityState>,
    extra: (index: number) => Record<string, number | string | boolean> = () => ({}),
): VisualEntity[] {
    return labels.map((label, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label,
        value: label,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, ...extra(index) },
    }));
}

/**
 * The Quine-McCluskey generator.
 *
 * @param input `{ minterms: number[], variables: number }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { minterms?: number[]; variables?: number } | null) ?? {};
    const variables =
        typeof task.variables === "number" && task.variables >= 1 && task.variables <= 6
            ? Math.floor(task.variables)
            : 3;
    const limit = 1 << variables;
    const raw = Array.isArray(task.minterms) ? task.minterms : [0, 1, 2, 5, 6, 7];
    const minterms = [
        ...new Set(raw.filter((value) => Number.isInteger(value) && value >= 0 && value < limit)),
    ].sort((a, b) => a - b);

    let step = 0;
    const frame = (
        labels: string[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | Array<string | number>> = {},
        cellExtra: (index: number) => Record<string, number | string | boolean> = () => ({}),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(labels, states, cellExtra),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { variables, minterms, ...extra },
    });

    yield frame(
        minterms.map((m) => `m${m}`),
        new Map(minterms.map((_, index) => [index, "highlight" as EntityState])),
        `Start: ${minterms.length} minterm(s) over ${variables} variable(s).`,
        0,
    );

    // Phase 1: merge cubes until only prime implicants remain.
    let current: string[] = minterms.map((m) => toBinary(m, variables));
    const primes: string[] = [];

    while (current.length > 0) {
        const groups = new Map<number, number[]>();
        current.forEach((bits, index) => {
            const key = onesIn(bits);
            const list = groups.get(key) ?? [];
            list.push(index);
            groups.set(key, list);
        });

        const groupLabels = [...groups.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([key, list]) => `${key}: ${list.map((index) => current[index]).join(" ")}`);

        yield frame(
            groupLabels,
            new Map(groupLabels.map((_, index) => [index, "comparing" as EntityState])),
            `Group the ${current.length} implicant(s) by their number of one bits.`,
            1,
            { implicants: current },
        );

        const used = new Set<number>();
        const next = new Set<string>();
        for (const [key, list] of groups) {
            const neighbors = groups.get(key + 1) ?? [];
            for (const i of list) {
                for (const j of neighbors) {
                    const merged = merge(current[i] as string, current[j] as string);
                    if (merged) {
                        used.add(i);
                        used.add(j);
                        next.add(merged);
                    }
                }
            }
        }

        const nextList = [...next].sort();
        yield frame(
            nextList.length > 0 ? nextList : current.filter((_, index) => !used.has(index)),
            new Map(
                (nextList.length > 0
                    ? nextList
                    : current.filter((_, index) => !used.has(index))
                ).map((_, index) => [index, "highlight" as EntityState]),
            ),
            nextList.length > 0
                ? `Merge neighbors: ${nextList.length} larger implicant(s).`
                : "Nothing merges: the remaining terms are prime.",
            2,
            { merged: nextList },
        );

        for (let index = 0; index < current.length; index += 1) {
            if (!used.has(index)) {
                const bits = current[index] as string;
                if (!primes.includes(bits)) {
                    primes.push(bits);
                }
            }
        }

        current = nextList;
    }

    primes.sort((a, b) => onesIn(b) - onesIn(a) || literals(a) - literals(b) || a.localeCompare(b));

    yield frame(
        primes,
        new Map(primes.map((_, index) => [index, "sorted" as EntityState])),
        `Prime implicants: ${primes.length}.`,
        3,
        { primes },
    );

    // Phase 2: covering chart.
    const coversOf = minterms.map((m) => {
        const binary = toBinary(m, variables);
        return primes
            .map((prime, index) => (covers(prime, binary) ? index : -1))
            .filter((index) => index >= 0);
    });

    yield frame(
        minterms.map(
            (m, index) => `m${m}: ${coversOf[index].map((p) => primes[p]).join(",") || "none"}`,
        ),
        new Map(
            minterms.map(
                (_, index) =>
                    [index, coversOf[index].length === 1 ? "error" : "comparing"] as [
                        number,
                        EntityState,
                    ],
            ),
        ),
        "Build the chart: each minterm lists the primes that cover it.",
        4,
        { covers: coversOf.map((list) => list.join(",")) },
    );

    const selected = new Set<number>();
    for (let index = 0; index < minterms.length; index += 1) {
        const list = coversOf[index];
        if (list.length === 1) {
            selected.add(list[0] as number);
        }
    }

    yield frame(
        minterms.map((m, index) => `m${m}`),
        new Map(
            minterms.map((_, index) => {
                const list = coversOf[index];
                const covered = list.some((p) => selected.has(p));
                return [index, (covered ? "sorted" : "error") as EntityState];
            }),
        ),
        `Essential primes: ${[...selected].map((p) => primes[p]).join(", ") || "none"}.`,
        5,
        { essential: [...selected].map((p) => primes[p]) },
    );

    // Exact cover of what is left, minimizing the number of terms.
    let best: number[] = [];
    let bestLiterals = Infinity;
    const chosen: number[] = [];

    const search = (uncovered: number[]): void => {
        if (uncovered.length === 0) {
            const cost = chosen.reduce((sum, p) => sum + literals(primes[p] as string), 0);
            if (
                best.length === 0 ||
                chosen.length < best.length ||
                (chosen.length === best.length && cost < bestLiterals)
            ) {
                best = [...chosen];
                bestLiterals = cost;
            }
            return;
        }
        if (best.length > 0 && chosen.length + 1 >= best.length) {
            return;
        }

        let pivot = uncovered[0] as number;
        let fewest = coversOf[pivot].length;
        for (const m of uncovered) {
            const length = coversOf[m].filter(
                (p) => !selected.has(p) && !chosen.includes(p),
            ).length;
            if (length < fewest) {
                fewest = length;
                pivot = m;
            }
        }

        for (const prime of coversOf[pivot]) {
            if (selected.has(prime) || chosen.includes(prime)) {
                continue;
            }
            chosen.push(prime);
            const rest = uncovered.filter((m) => !coversOf[m].includes(prime));
            search(rest);
            chosen.pop();
        }
    };

    const initiallyUncovered = minterms
        .map((_, index) => index)
        .filter((index) => !coversOf[index].some((p) => selected.has(p)));

    if (initiallyUncovered.length > 0) {
        search(initiallyUncovered);
        yield frame(
            minterms.map((m, index) => `m${m}`),
            new Map(
                minterms.map((_, index) => [
                    index,
                    (coversOf[index].some((p) => selected.has(p) || best.includes(p))
                        ? "sorted"
                        : "error") as EntityState,
                ]),
            ),
            `Branch and bound completes the cover with ${best.map((p) => primes[p]).join(", ") || "nothing"}.`,
            6,
            { extra: best.map((p) => primes[p]) },
        );
    } else {
        yield frame(
            minterms.map((m) => `m${m}`),
            new Map(minterms.map((_, index) => [index, "sorted" as EntityState])),
            "Every minterm is already covered by an essential prime.",
            6,
            { extra: [] },
        );
    }

    const finalTerms = [...selected, ...best].sort((a, b) => a - b).map((p) => primes[p] as string);
    const expression = finalTerms.length > 0 ? finalTerms.join(" + ") : "0";

    yield frame(
        finalTerms,
        new Map(finalTerms.map((_, index) => [index, "sorted" as EntityState])),
        `Done: ${expression}.`,
        7,
        { expression, terms: finalTerms },
    );
}

/** The Quine-McCluskey module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two cubes that differ in one bit can be merged: the merged cube covers both and drops that bit. Repeating the merge leaves only prime implicants, cubes that no larger cube contains. Selecting a cheap subset of primes that covers every minterm gives a small two-level circuit.",
        invariants: [
            "Every cube in the working set covers only minterms of the function.",
            "Every discarded cube is contained in a merged cube.",
            "The selected primes cover every minterm.",
        ],
        correctness:
            "Merging preserves the covered set exactly, so each surviving cube is an implicant and each minterm stays covered. Unmarked cubes are prime because no partner could merge with them. The final selected set covers every minterm by construction, so the sum of products evaluates to one exactly on the function's minterms.",
        complexityRationale:
            "There are at most 3^n cubes over n variables (each bit 0, 1, or dash), so prime generation is O(3^n). The cover problem is a set cover and is NP-hard, so the branch-and-bound search is exponential in the worst case; the chart and cube sets need O(3^n) space.",
        uses: [
            "Two-level logic minimization for PLAs and small combinational circuits",
            "Explaining Karnaugh maps at the algebra level",
            "Boolean function simplification inside CAD tools",
        ],
        references: [
            "Quine, The problem of simplifying truth functions, American Mathematical Monthly, 1952",
            "McCluskey, Minimization of Boolean functions, Bell System Technical Journal, 1956",
            "Petrick, A direct determination of the irredundant forms of a Boolean function, 1956",
        ],
        workedExample:
            "For minterms {0, 1, 2, 5, 6, 7}, merging gives primes 00-, 0-0, -01, -10, 1-1, 11-. Minterm 5 is covered only by -01 and 1-1, and 6 only by -10 and 11-. Choosing 00-, -10, and 1-1 covers all six with three terms, which is minimal.",
    },
    id: "quine-mccluskey",
    name: "Quine-McCluskey Minimization",
    category: "searching",
    complexity: { time: "O(3^n) primes + exponential cover", space: "O(3^n)" },
    defaultInput: { minterms: [0, 1, 2, 5, 6, 7], variables: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: list the minterms as binary implicants; no prime implicant yet",
        "group implicants by the number of 1 bits",
        "combine terms from adjacent groups that differ in exactly one bit; mark both used",
        "repeat until no pair combines; the unmarked terms are prime implicants",
        "build the chart: each minterm lists the prime implicants that cover it",
        "select every prime implicant that is the only cover of some minterm",
        "while some minterm is uncovered: branch on a covering implicant, keep the cheapest complete cover",
        "done: OR the selected implicants into a minimal sum of products",
    ],
};

export default module;
