/**
 * egalitarian-stable-marriage.ts - Egalitarian Stable Marriage
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Among all stable perfect matchings of two equally sized groups with strict
 * preference lists, find one that minimizes the egalitarian cost: the sum of
 * every participant's rank for the partner they receive (rank 0 is first
 * choice). Stability forbids a blocking pair, a man and a woman who both
 * prefer each other to their assigned partners.
 *
 * The visualization enumerates every perfect matching (there are n! of them),
 * checks it for blocking pairs, scores the stable ones, and keeps the cheapest.
 * This exhaustive view makes the stable-matching lattice concrete; production
 * solvers use rotation posets and minimum-weight closure instead.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! * n^2) – every permutation times the blocking-pair scan
 *   Space: O(n) for the current and best matchings
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Men and women are circles; a matching edge is `path`.
 *   - The first blocking pair found turns its two endpoints `comparing` and
 *     its edge `error`.
 *   - The final best matching is drawn with every edge `sorted`.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Participant {
    name: string;
    prefs: string[];
}

function rankOf(prefs: string[], name: string): number {
    const index = prefs.indexOf(name);
    return index < 0 ? prefs.length : index;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { men?: Participant[]; women?: Participant[] } | null) ?? {};
    const men = task.men ?? [
        { name: "M1", prefs: ["W1", "W2", "W3", "W4"] },
        { name: "M2", prefs: ["W2", "W1", "W4", "W3"] },
        { name: "M3", prefs: ["W3", "W4", "W1", "W2"] },
        { name: "M4", prefs: ["W4", "W3", "W2", "W1"] },
    ];
    const women = task.women ?? [
        { name: "W1", prefs: ["M2", "M1", "M4", "M3"] },
        { name: "W2", prefs: ["M3", "M2", "M1", "M4"] },
        { name: "W3", prefs: ["M4", "M3", "M2", "M1"] },
        { name: "W4", prefs: ["M1", "M4", "M3", "M2"] },
    ];
    const n = Math.min(men.length, women.length);

    const permutation = Array.from({ length: n }, (_, index) => index);
    let bestCost = Number.POSITIVE_INFINITY;
    let bestMatching = "";
    let bestPermutation: number[] = [];
    let step = 0;
    let permutationIndex = 0;

    const matchingLabel = (perm: number[]): string =>
        perm.map((woman, man) => `${men[man]?.name ?? man}-${women[woman]?.name ?? woman}`).join(",");

    const blockingPair = (perm: number[]): [number, number] | null => {
        const manPartner = new Map<number, number>();
        const womanPartner = new Map<number, number>();
        perm.forEach((woman, man) => {
            manPartner.set(man, woman);
            womanPartner.set(woman, man);
        });
        for (let man = 0; man < n; man += 1) {
            const wife = manPartner.get(man) ?? 0;
            const manPrefs = men[man]?.prefs ?? [];
            for (let woman = 0; woman < n; woman += 1) {
                if (woman === wife) continue;
                const prefersWoman = rankOf(manPrefs, women[woman]?.name ?? "") < rankOf(manPrefs, women[wife]?.name ?? "");
                if (!prefersWoman) continue;
                const husband = womanPartner.get(woman) ?? 0;
                const womanPrefs = women[woman]?.prefs ?? [];
                const prefersMan = rankOf(womanPrefs, men[man]?.name ?? "") < rankOf(womanPrefs, men[husband]?.name ?? "");
                if (prefersMan) return [man, woman];
            }
        }
        return null;
    };

    const costOf = (perm: number[]): number => {
        let cost = 0;
        perm.forEach((woman, man) => {
            cost += rankOf(men[man]?.prefs ?? [], women[woman]?.name ?? "");
            cost += rankOf(women[woman]?.prefs ?? [], men[man]?.name ?? "");
        });
        return cost;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        perm: number[],
        extra: Record<string, MetaValue> = {},
        block: [number, number] | null = null,
        final = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let man = 0; man < n; man += 1) {
            entities.push({
                id: `man-${man}`,
                type: "node",
                label: men[man]?.name ?? `M${man}`,
                value: man,
                state: block && block[0] === man ? "comparing" : final ? "sorted" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "man", index: man },
            });
        }
        for (let woman = 0; woman < n; woman += 1) {
            entities.push({
                id: `woman-${woman}`,
                type: "node",
                label: women[woman]?.name ?? `W${woman}`,
                value: woman,
                state: block && block[1] === woman ? "comparing" : final ? "sorted" : "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "woman", index: woman },
            });
        }
        const edges: VisualEdge[] = perm.map((woman, man) => ({
            id: `match-${man}-${woman}`,
            sourceId: `man-${man}`,
            targetId: `woman-${woman}`,
            label: `${rankOf(men[man]?.prefs ?? [], women[woman]?.name ?? "") + rankOf(women[woman]?.prefs ?? [], men[man]?.name ?? "")}`,
            state: final ? "sorted" : "path",
            directed: false,
        }));
        if (block) {
            edges.push({
                id: `block-${block[0]}-${block[1]}`,
                sourceId: `man-${block[0]}`,
                targetId: `woman-${block[1]}`,
                label: "blocking",
                state: "error",
                directed: false,
            });
        }
        const snapshot = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: {
                permutationIndex,
                matching: matchingLabel(perm),
                bestCost: bestCost === Number.POSITIVE_INFINITY ? -1 : bestCost,
                bestMatching,
                ...extra,
            },
        };
        step += 1;
        return snapshot;
    };

    yield frame(
        `Enumerate stable matchings of ${n} men and ${n} women and minimize the total partner rank.`,
        0,
        permutation,
    );

    const permute = function* (position: number): Generator<VisualFrame, void, unknown> {
        if (position === n) {
            const perm = [...permutation];
            yield frame(
                `Candidate ${permutationIndex}: ${matchingLabel(perm)}.`,
                1,
                perm,
            );
            yield frame(
                `Build the matching edges for candidate ${permutationIndex}.`,
                2,
                perm,
            );

            const block = blockingPair(perm);
            yield frame(
                block
                    ? `Blocking pair ${men[block[0]]?.name}-${women[block[1]]?.name}: both prefer each other.`
                    : `No blocking pair in candidate ${permutationIndex}.`,
                3,
                perm,
                { stable: !block, blocking: block ? `${men[block[0]]?.name}-${women[block[1]]?.name}` : "" },
                block,
            );

            if (block) {
                yield frame(
                    `Reject candidate ${permutationIndex} and move on.`,
                    4,
                    perm,
                    { stable: false },
                    block,
                );
            } else {
                const cost = costOf(perm);
                yield frame(
                    `Stable matching ${permutationIndex} has egalitarian cost ${cost}.`,
                    5,
                    perm,
                    { stable: true, cost },
                );
                const lexLess = (left: number[], right: number[]): boolean => {
                    for (let i = 0; i < left.length; i += 1) {
                        const a = left[i] ?? 0;
                        const b = right[i] ?? 0;
                        if (a !== b) return a < b;
                    }
                    return false;
                };
                const better =
                    cost < bestCost ||
                    (cost === bestCost && lexLess(perm, bestPermutation));
                if (better) {
                    bestCost = cost;
                    bestPermutation = [...perm];
                    bestMatching = matchingLabel(perm);
                    yield frame(
                        `New best: cost ${cost} for ${bestMatching}.`,
                        6,
                        perm,
                        { stable: true, cost, improved: true },
                    );
                } else {
                    yield frame(
                        `Cost ${cost} does not improve the best ${bestCost}.`,
                        6,
                        perm,
                        { stable: true, cost, improved: false },
                    );
                }
            }
            permutationIndex += 1;
            return;
        }
        for (let candidate = position; candidate < n; candidate += 1) {
            const current = permutation[position] ?? 0;
            permutation[position] = permutation[candidate] ?? 0;
            permutation[candidate] = current;
            yield* permute(position + 1);
            permutation[candidate] = permutation[position] ?? 0;
            permutation[position] = current;
        }
    };

    yield* permute(0);

    const finalPerm = bestPermutation.length > 0 ? bestPermutation : permutation;
    yield frame(
        `Done: egalitarian stable matching ${bestMatching} with cost ${bestCost}.`,
        7,
        finalPerm,
        {},
        null,
        true,
    );
}

/** The Egalitarian Stable Marriage module, registered with the engine. */
const module: AlgorithmModule = {
    id: "egalitarian-stable-marriage",
    name: "Egalitarian Stable Marriage",
    category: "flow",
    complexity: { time: "O(n!·n²)", space: "O(n)" },
    defaultInput: {
        men: [
            { name: "M1", prefs: ["W1", "W2", "W3", "W4"] },
            { name: "M2", prefs: ["W2", "W1", "W4", "W3"] },
            { name: "M3", prefs: ["W3", "W4", "W1", "W2"] },
            { name: "M4", prefs: ["W4", "W3", "W2", "W1"] },
        ],
        women: [
            { name: "W1", prefs: ["M2", "M1", "M4", "M3"] },
            { name: "W2", prefs: ["M3", "M2", "M1", "M4"] },
            { name: "W3", prefs: ["M4", "M3", "M2", "M1"] },
            { name: "W4", prefs: ["M1", "M4", "M3", "M2"] },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the men, women, and their preference orders",
        "enumerate a perfect matching as a permutation of women",
        "pair each man with the woman at his position",
        "check every man-woman pair for mutual preference over partners",
        "reject the matching if any blocking pair exists",
        "otherwise add all partner ranks into the egalitarian cost",
        "keep the stable matching with the smallest cost",
        "done: return the egalitarian stable matching",
    ],
    education: {
        intuition:
            "Stability is a local promise: no unmatched man and woman should both prefer each other to their assigned partners. Many matchings keep that promise, and the egalitarian cost measures how happy everyone is overall by summing the ranks. This module lays out every perfect matching so the trade-off between stability and total satisfaction is visible.",
        invariants: [
            "Every considered candidate is a perfect matching: each man and woman appears exactly once.",
            "A candidate is stable iff no man-woman pair both prefers the other to their partner.",
            "The incumbent cost is the minimum over the stable candidates examined so far.",
        ],
        correctness:
            "The blocking-pair test is exactly the definition of stability for complete strict lists, so the filter accepts precisely the stable matchings. Enumerating all n! permutations visits every perfect matching, and the cost of a matching is its rank sum by definition. Taking the minimum over the filtered set therefore returns an egalitarian stable matching, and the lexicographic tie-break makes it unique.",
        complexityRationale:
            "There are n! permutations, and each blocking-pair scan costs O(n^2) rank comparisons, so the exhaustive method is O(n! n^2) time. Only the current permutation, the best permutation, and a few maps of size n are stored, which is O(n) space.",
        uses: [
            "Assigning residents, schools, or tasks when fairness across both sides matters",
            "Comparing egalitarian, man-optimal, and woman-optimal stable matchings",
            "Teaching the stable-matching lattice before rotation-based solvers",
        ],
        references: [
            "Gale and Shapley, College Admissions and the Stability of Marriage, American Mathematical Monthly 1962",
            "Gusfield and Irving, The Stable Marriage Problem: Structure and Algorithms, MIT Press 1989",
            "Irving, Leather, and Gusfield, An Efficient Algorithm for the Optimal Stable Marriage, JACM 1987",
        ],
        workedExample:
            "With two men and two women, candidate M1-W1, M2-W2 might be unstable because M1 prefers W2 and W2 prefers M1. The stable candidates M1-W2, M2-W1 and M1-W1, M2-W2 are then scored by rank sums, and the smaller total wins.",
    },
};

export default module;
