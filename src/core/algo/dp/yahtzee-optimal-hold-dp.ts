/**
 * yahtzee-optimal-hold-dp.ts - Optimal holding in a Yahtzee-style dice game.
 *
 * After each roll you may keep any dice and reroll the rest. Model a state as
 * the count of each face and let V(counts, k) be the best probability of
 * finishing with `target` equal dice when k rolls remain:
 *
 *   V(counts, 0) = 1 if some face count reaches target, else 0
 *   V(counts, k) = max over holds h <= counts of
 *                  sum over reroll outcomes o of P(o) * V(h + o, k - 1)
 *
 * Reroll outcomes are multinomial, so the average is exact. The best hold is
 * recorded for every state, which yields the optimal strategy table.
 *
 * Time O(R · F^d · holds · outcomes), space O(F^d) per layer, where d is the
 * number of dice and F the number of faces.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    dice?: number;
    faces?: number;
    rolls?: number;
    target?: number;
}

function compositions(total: number, parts: number): number[][] {
    if (parts <= 1) return [[total]];
    const out: number[][] = [];
    for (let first = 0; first <= total; first += 1) {
        for (const rest of compositions(total - first, parts - 1)) out.push([first, ...rest]);
    }
    return out;
}

function holdsOf(counts: number[]): number[][] {
    let out: number[][] = [[]];
    counts.forEach((count, i) => {
        const next: number[][] = [];
        for (const prefix of out) {
            for (let take = 0; take <= count; take += 1) {
                const row = [...prefix];
                row[i] = take;
                next.push(row);
            }
        }
        out = next;
    });
    return out.map((row) => counts.map((_, i) => row[i] ?? 0));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const dice = Math.max(1, Math.min(6, Math.floor(Number.isFinite(task.dice) ? Number(task.dice) : 5)));
    const faces = Math.max(2, Math.min(8, Math.floor(Number.isFinite(task.faces) ? Number(task.faces) : 6)));
    const rolls = Math.max(1, Math.min(4, Math.floor(Number.isFinite(task.rolls) ? Number(task.rolls) : 3)));
    const target = Math.max(1, Math.min(dice, Math.floor(Number.isFinite(task.target) ? Number(task.target) : dice)));

    const states = compositions(dice, faces);
    const keyOf = (counts: number[]): string => counts.join(",");
    const factorial = [1];
    for (let i = 1; i <= dice; i += 1) factorial[i] = (factorial[i - 1] ?? 1) * i;
    const outcomes: Array<Array<{ counts: number[]; prob: number }>> = [];
    for (let r = 0; r <= dice; r += 1) {
        const denom = faces ** r;
        outcomes[r] = compositions(r, faces).map((counts) => {
            let ways = factorial[r] ?? 1;
            for (const c of counts) ways /= factorial[c] ?? 1;
            return { counts, prob: r === 0 ? 1 : ways / denom };
        });
    }

    let prev = new Map<string, number>();
    for (const state of states) {
        prev.set(keyOf(state), Math.max(...state) >= target ? 1 : 0);
    }

    let step = 0;
    const cells = (counts: number[], hold: number[] | null): VisualEntity[] =>
        counts.map((count, i) => ({
            id: `face-${i}`,
            type: "cell" as const,
            label: `${i + 1}:${count}`,
            value: count,
            state: ((hold?.[i] ?? 0) > 0 ? "active" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i, face: i + 1, count },
        }));
    const snapshot = (
        line: number,
        description: string,
        counts: number[],
        hold: number[] | null,
        meta: Record<string, number | string>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(counts, hold),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { dice, faces, rolls, target, ...meta },
    });

    yield snapshot(0, `${dice} dice, ${faces} faces, ${rolls} rolls, target ${target} of a kind.`, states[0] ?? [], null, {});

    for (let k = 1; k < rolls; k += 1) {
        const current = new Map<string, number>();
        yield snapshot(1, `Layer ${k}: ${k} rolls remain, reading layer ${k - 1}.`, states[0] ?? [], null, { rollsLeft: k });

        for (let index = 0; index < states.length; index += 1) {
            const state = states[index] ?? [];
            const holds = holdsOf(state);
            const first = index === 0;
            if (first) {
                yield snapshot(2, `Try ${holds.length} hold patterns for the first state.`, state, null, {
                    rollsLeft: k,
                    holds: holds.length,
                });
                yield snapshot(3, "Each reroll outcome is weighted by its multinomial probability.", state, null, {
                    rollsLeft: k,
                    outcomes: outcomes[dice]?.length ?? 0,
                });
            }

            let best = -1;
            let bestHold: number[] = state;
            for (const hold of holds) {
                const reroll = dice - hold.reduce((sum, c) => sum + c, 0);
                let expected = 0;
                for (const outcome of outcomes[reroll] ?? []) {
                    const next = hold.map((held, i) => held + (outcome.counts[i] ?? 0));
                    expected += outcome.prob * (prev.get(keyOf(next)) ?? 0);
                }
                if (expected > best) {
                    best = expected;
                    bestHold = hold;
                }
            }

            current.set(keyOf(state), best);
            yield snapshot(
                4,
                `State [${state.join(",")}]: best expected score ${best.toFixed(4)} holding [${bestHold.join(",")}].`,
                state,
                bestHold,
                { rollsLeft: k, value: best, hold: bestHold.join(",") },
            );
            if (first) {
                yield snapshot(5, `Recorded hold [${bestHold.join(",")}] for replay.`, state, bestHold, {
                    rollsLeft: k,
                    hold: bestHold.join(","),
                });
            }
        }

        prev = current;
    }

    const start = new Array<number>(faces).fill(0);
    let answer = 0;
    for (const outcome of outcomes[dice] ?? []) {
        answer += outcome.prob * (prev.get(keyOf(outcome.counts)) ?? 0);
    }
    yield snapshot(6, `Expected score from a fresh roll is ${answer.toFixed(4)}.`, start, null, { answer });
}

const module: AlgorithmModule = {
    id: "yahtzee-optimal-hold-dp",
    name: "Yahtzee Optimal Hold (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(R·F^d·holds·outcomes)", space: "O(F^d)" },
    defaultInput: { dice: 5, faces: 6, rolls: 3, target: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up every dice-count state and the terminal score rule",
        "process layers from zero rolls left up to the full roll budget",
        "for a state, try every hold pattern allowed by the current dice",
        "reroll the rest and average the next-layer values by their probabilities",
        "keep the hold with the largest expected score for this state",
        "record the best hold so the strategy can be replayed",
        "report the starting state's expected score",
    ],
    education: {
        intuition:
            "A dice position is fully described by how many dice show each face, not by which die shows what. After deciding which dice to keep, the rerolled dice produce a multinomial spread of new count vectors. The best expected score for a position is therefore the maximum over holds of the probability-weighted average of the next layer. Computing layers from zero rolls left upward gives the optimal strategy for every position.",
        invariants: [
            "V(counts, 0) depends only on whether a face count reaches the target.",
            "V(counts, k) is the maximum over legal holds of an exact multinomial average.",
            "Every hold keeps no more dice of a face than the state already shows.",
            "Layer k depends only on layer k - 1, so two layers suffice for storage.",
        ],
        correctness:
            "After the hold, the kept dice are fixed and the rerolled dice are independent and uniform over the faces, so their count vector has the multinomial distribution used by the DP. The expected value of a hold is therefore exact. Every legal strategy is a sequence of holds, and the DP maximizes at each state, so by induction on the remaining rolls it returns the value of an optimal strategy. Recording the maximizing hold reconstructs that strategy.",
        complexityRationale:
            "There are C(d + F - 1, F - 1) states of d dice over F faces. A state has at most (d + 1) holds in the worst case and each hold averages over the outcome count vectors for the rerolled dice. With R layers, the total work is O(R * states * holds * outcomes). Only the previous and current layers are kept, so space is O(states).",
        uses: [
            "Optimal play in Yahtzee and similar dice-allocation games",
            "Teaching expectimax dynamic programming over multiset states",
            "Decision making under uncertainty with small discrete state spaces",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Verhoeff, Optimal strategy in Yahtzee, Utrecht University technical report, 1990",
        ],
        workedExample:
            "With two dice, two faces, one roll left, and a target of two of a kind: from counts [1,1] any hold keeps one die and rerolls one, succeeding with probability 1/2. From [2,0] the target is already met, so the value is 1. The DP picks the hold that maximizes these averages and reports the best start value.",
    },
};

export default module;
