/**
 * submodular-maximization.ts - Greedy Maximization of a Coverage Function
 *
 * A coverage function is monotone submodular: adding a set never covers fewer
 * new elements, and each extra set covers no more than it would have covered
 * alone. Maximizing such a function with at most k sets is NP-hard, but the
 * greedy rule - repeatedly take the set with the largest marginal gain - is
 * provably within a factor (1 - 1/e) of the optimum.
 *
 * Time:  O(k · n · m) for n sets and m elements
 * Space: O(m + n)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { elements?: number; sets?: number[][]; k?: number } | null) ?? {};
    const sets: number[][] = task.sets ?? [
        [0, 1, 2],
        [2, 3, 4],
        [1, 4, 5, 6],
        [0, 6, 7],
        [3, 5, 7],
    ];
    const elementCount = task.elements ?? Math.max(...sets.flat(), 0) + 1;
    const k = Math.max(0, Math.min(task.k ?? 3, sets.length));

    const covered = new Set<number>();
    const chosen: number[] = [];
    const gains: number[] = sets.map(() => 0);
    let step = 0;

    const makeEntities = (activeSet: number, activeElement: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let element = 0; element < elementCount; element += 1) {
            let state: EntityState = covered.has(element) ? "sorted" : "idle";
            if (element === activeElement) state = "comparing";
            entities.push({
                id: `element-${element}`,
                type: "cell" as const,
                label: `e${element}`,
                value: element,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: element, role: "element", covered: covered.has(element) },
            });
        }
        sets.forEach((set, index) => {
            let state: EntityState = chosen.includes(index) ? "sorted" : "idle";
            if (index === activeSet) state = "active";
            entities.push({
                id: `set-${index}`,
                type: "cell" as const,
                label: `S${index} +${gains[index]}`,
                value: gains[index] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 1 + index,
                    col: 0,
                    role: "set",
                    gain: gains[index] ?? 0,
                    chosen: chosen.includes(index),
                    members: set.join(","),
                },
            });
        });
        return entities;
    };

    const push = (
        description: string,
        line: number,
        activeSet = -1,
        activeElement = -1,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(activeSet, activeElement),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                k,
                chosen: [...chosen],
                covered: [...covered].sort((a, b) => a - b),
                gains: [...gains],
                totalCovered: covered.size,
                rows: 1 + sets.length,
                cols: Math.max(1, elementCount),
            },
        };
        step += 1;
        return frame;
    };

    yield push(
        `Coverage instance with ${sets.length} sets and ${elementCount} elements; pick at most ${k}.`,
        0,
    );

    for (let iteration = 1; iteration <= k; iteration += 1) {
        yield push(`Iteration ${iteration} of ${k}.`, 1);

        sets.forEach((set, index) => {
            gains[index] = chosen.includes(index)
                ? -1
                : set.filter((element) => !covered.has(element)).length;
        });
        yield push(
            `Marginal gains: ${gains.map((gain, index) => `S${index}=${gain}`).join(", ")}.`,
            2,
        );

        let best = -1;
        gains.forEach((gain, index) => {
            if (gain > 0 && (best < 0 || gain > (gains[best] ?? 0))) {
                best = index;
            }
        });
        if (best < 0) {
            yield push("No unchosen set adds new elements; stopping early.", 3);
            break;
        }
        yield push(`Choose S${best} with marginal gain ${gains[best]}.`, 3, best);

        chosen.push(best);
        for (const element of sets[best] ?? []) {
            covered.add(element);
        }
        yield push(
            `Covered ${covered.size} element(s) after choosing S${best}.`,
            4,
            best,
            (sets[best] ?? [])[0] ?? -1,
        );
    }

    yield push(`Done: ${covered.size} element(s) covered by ${chosen.length} set(s).`, 5);
}

const module: AlgorithmModule = {
    id: "submodular-maximization",
    name: "Submodular Maximization",
    category: "flow",
    complexity: { time: "O(k · n · m)", space: "O(m + n)" },
    defaultInput: {
        elements: 8,
        sets: [
            [0, 1, 2],
            [2, 3, 4],
            [1, 4, 5, 6],
            [0, 6, 7],
            [3, 5, 7],
        ],
        k: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "covered ← empty; chosen ← empty",
        "repeat k times:",
        "for each unchosen set S: gain(S) ← |S − covered|",
        "pick S* with the largest gain (ties: smallest index)",
        "covered ← covered ∪ S*; chosen ← chosen ∪ {S*}",
        "done: report chosen sets and total covered elements",
    ],
    education: {
        intuition:
            "Coverage grows fastest where there is the most uncovered ground. Greedy always spends its next set on the elements nobody has covered yet, and because coverage is submodular each set is worth at most what it was worth before, so the gains shrink and the choice stays well behaved.",
        invariants: [
            "covered is exactly the union of the elements of the chosen sets.",
            "gain(S) equals the number of elements of S outside covered.",
            "The chosen set has the maximum gain among all unchosen sets, breaking ties by index.",
        ],
        correctness:
            "Let OPT be the best k-set solution. Standard exchange shows that the greedy gain at step i is at least (OPT − greedy_i)/k, because the optimum's remaining sets together cover OPT minus what greedy already covered, so one of them has gain at least the average. Unrolling the recurrence gives greedy ≥ (1 − (1 − 1/k)^k)·OPT ≥ (1 − 1/e)·OPT.",
        complexityRationale:
            "Each of the k rounds recomputes every set's marginal gain by scanning its members, costing at most n·m work per round. The covered set and the gain array are the only state, so space is linear.",
        uses: [
            "Influence maximization in social networks",
            "Sensor placement and experimental design",
            "Document summarization and feature selection",
        ],
        references: [
            "Nemhauser, Wolsey, and Fisher, An Analysis of Approximations for Maximizing Submodular Set Functions, 1978",
            "Krause and Golovin, Submodular Function Maximization, 2014",
        ],
        workedExample:
            "On the default instance the first gains are 3, 3, 4, 3, 3, so S2 is chosen and covers {1,4,5,6}. The next gains are 2, 2, 2, 2, so S0 wins on the tie-break and covers {0,2}. The last round picks S4 with gain 2, covering everything: 8 elements from 3 sets.",
    },
};

export default module;
