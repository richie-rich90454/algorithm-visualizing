/**
 * sorting-with-lies.ts - Sorting with Lies
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A comparison sort assumes every answer from the comparator is true. This
 * module relaxes that: an adversary may lie on at most k of the raw
 * comparisons, and the algorithm still has to produce a sorted array.
 *
 * The defense is repetition. Each needed comparison is decided by a majority
 * vote over 2k+1 raw answers. Even if all k lies land in the same vote, at
 * least k+1 answers are truthful, so the majority verdict is always the true
 * one. Insertion sort then runs on top of this reliable comparator.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k n^2) - insertion sort needs O(n^2) comparisons, each costing
 *          2k+1 votes
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The key being placed is PINK (highlight).
 *   - The element it is compared against is YELLOW (comparing).
 *   - Shifted elements flash RED (swapped).
 *   - The growing sorted prefix is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { array?: number[]; lies?: number } | null) ?? {};
    const arr = Array.isArray(cfg.array) ? [...(cfg.array as number[])] : [7, 2, 9, 4, 1];
    const maxLies = Math.max(0, Math.min(2, Math.floor(cfg.lies ?? 1)));
    const votesPerComparison = 2 * maxLies + 1;

    let step = 0;
    let rawComparisons = 0;
    let liesUsed = 0;
    let shifts = 0;

    // The adversary is deterministic: it lies on the 5th and 13th raw answers.
    const lieAt = new Set<number>([5, 13]);

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            rawComparisons,
            liesUsed,
            shifts,
            lieBudget: maxLies,
            ...extra,
        },
    });

    yield frame(new Map(), `Insertion sort that tolerates up to ${maxLies} lying comparisons.`, 0);
    step += 1;

    const decide = (left: number, right: number): boolean => {
        let yesVotes = 0;
        let noVotes = 0;
        for (let round = 0; round < votesPerComparison; round += 1) {
            rawComparisons += 1;
            const truth = left < right;
            const shouldLie = liesUsed < maxLies && lieAt.has(rawComparisons);
            const answer = shouldLie ? !truth : truth;
            if (answer) {
                yesVotes += 1;
            } else {
                noVotes += 1;
            }
            if (shouldLie) {
                liesUsed += 1;
            }
        }
        return yesVotes > noVotes;
    };

    for (let i = 1; i < arr.length; i += 1) {
        const key = arr[i] as number;
        yield frame(
            new Map([[i, "highlight"]]),
            `Take ${key} as the key and place it in the sorted prefix.`,
            1,
        );
        step += 1;

        let j = i - 1;
        while (j >= 0) {
            const before = rawComparisons;
            const beforeLies = liesUsed;
            const keyIsSmaller = decide(key, arr[j] as number);
            const truthfulVotes = votesPerComparison - (liesUsed - beforeLies);
            yield frame(
                new Map<number, EntityState>([
                    [i, "highlight"],
                    [j, "comparing"],
                ]),
                `Vote on ${key} < ${arr[j]}: ${truthfulVotes} truthful against ${liesUsed - beforeLies} lying, so ${keyIsSmaller ? "shift" : "stop"}.`,
                2,
                { index: i, against: j, votes: rawComparisons - before },
            );
            step += 1;

            if (!keyIsSmaller) {
                yield frame(
                    new Map([[j, "comparing"]]),
                    `Majority says ${key} is not smaller than ${arr[j]}; stop shifting.`,
                    3,
                );
                step += 1;
                break;
            }

            arr[j + 1] = arr[j] as number;
            shifts += 1;
            yield frame(
                new Map<number, EntityState>([
                    [j, "swapped"],
                    [j + 1, "swapped"],
                ]),
                `Shift ${arr[j]} right to open a slot for ${key}.`,
                3,
            );
            step += 1;
            j -= 1;
        }

        arr[j + 1] = key;
        const prefix = new Map<number, EntityState>();
        for (let p = 0; p <= i; p += 1) {
            prefix.set(p, "sorted");
        }
        yield frame(prefix, `Write ${key} into slot ${j + 1}; the prefix is sorted.`, 4, {
            slot: j + 1,
        });
        step += 1;
    }

    const done = new Map<number, EntityState>(
        arr.map((_, index) => [index, "sorted"] as [number, EntityState]),
    );
    yield frame(
        done,
        `Sorted with ${rawComparisons} raw answers, of which ${liesUsed} lied (budget ${maxLies}).`,
        5,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a comparator can lie a few times, ask it the same question several times and believe the majority. With at most k lies in the whole run, 2k+1 answers guarantee at least k+1 truthful replies per question, which is a strict majority. A normal insertion sort on top of this voting comparator then behaves as if comparisons were always correct.",
        invariants: [
            "Every majority verdict is the true comparison, because at most k of the 2k+1 votes can lie.",
            "The prefix before index i is sorted by true order after each insertion.",
            "The number of lies spent never exceeds k.",
        ],
        correctness:
            "Fix a comparison between x and y. The true answer appears in at least k+1 of the 2k+1 votes, since the adversary spends at most k lies in total across the run. A strict majority is therefore always correct. Given a correct comparator, insertion sort is the standard proof that the prefix stays sorted and the whole array is sorted at the end.",
        complexityRationale:
            "Insertion sort performs at most n(n-1)/2 comparisons, and each one costs 2k+1 raw votes, so the total is O(k n^2). Only the key, indices, and vote counters are stored, giving O(1) auxiliary space.",
        uses: [
            "Sorting with unreliable or expensive comparators",
            "Fault-tolerant data pipelines and replicated decision making",
            "Teaching the Rényi-Ulam adversarial model",
        ],
        references: [
            "Rényi, On a problem in information theory, 1961",
            "Ulam, Adventures of a Mathematician, 1976",
            "Ravikumar, Ganesan, and Lakshmanan, Sorting with lies, 1992 (algorithmic treatments)",
        ],
        workedExample:
            "With k=1, each comparison is asked three times. The key 2 is compared with 7 and the answers are true, false, true: the majority says 2 < 7, so 7 shifts right. Even if the single false answer was the adversary's only lie, the majority was still right.",
    },
    id: "sorting-with-lies",
    name: "Sorting with Lies",
    category: "sorting",
    complexity: { time: "O(k n²)", space: "O(1)" },
    defaultInput: { array: [7, 2, 9, 4, 1], lies: 1 },
    visualType: "array",
    run,
    pseudocode: [
        "treat the first element as a sorted prefix",
        "take the next element as the key",
        "compare the key with a prefix element by majority of 2k+1 votes",
        "when the majority says the key is smaller, shift the element right and repeat",
        "otherwise write the key into the gap and grow the prefix",
        "done: the array is sorted despite up to k lying votes",
    ],
};

export default module;
