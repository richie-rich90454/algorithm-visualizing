/**
 * dynamic-markov-coding.ts - Dynamic Markov Coding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DMC compresses a bit stream with a Markov model that learns its own
 * structure. Each state predicts the next bit from counts of what followed it,
 * and the ideal code length of a bit is -log2 of that prediction. The trick is
 * state cloning: when a state is entered often, a copy is made, the transition
 * that just fired is redirected to the copy, and the counts are split between
 * the original and the clone. Contexts that were merged now diverge, so the
 * model refines itself exactly where the data is repetitive.
 *
 * Probabilities use the Krichevsky-Trofimov estimate p1 = (c1 + 1/2) / (c0 + c1 + 1),
 * which never assigns zero probability to an unseen bit.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n bits, plus O(1) amortized per clone
 *   Space: O(n) for the state graph in the worst case, capped by maxStates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per state shows its two transitions and counts.
 *   - The current state is YELLOW (comparing); a fresh clone is PINK (highlight).
 *   - meta carries the states, the code length, and the clone count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface State {
    next: [number, number];
    counts: [number, number];
}

interface Task {
    bits: string;
    threshold: number;
    maxStates: number;
}

const DEFAULT_BITS = "00100100100010010010";

function normalize(input: unknown): Task {
    const task =
        (input as { bits?: unknown; threshold?: unknown; maxStates?: unknown } | null) ?? {};
    const raw =
        typeof task.bits === "string"
            ? task.bits
            : Array.isArray(task.bits)
              ? task.bits.join("")
              : DEFAULT_BITS;
    const bits = raw.replace(/[^01]/g, "").slice(0, 64);
    return {
        bits: bits.length > 0 ? bits : DEFAULT_BITS,
        threshold: Number.isFinite(task.threshold)
            ? Math.max(2, Math.floor(Number(task.threshold)))
            : 4,
        maxStates: Number.isFinite(task.maxStates)
            ? Math.max(2, Math.min(64, Math.floor(Number(task.maxStates))))
            : 24,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { bits, threshold, maxStates } = normalize(input);
    const states: State[] = [{ next: [0, 0], counts: [0, 0] }];
    const visits: number[] = [0];
    let current = 0;
    let codeLength = 0;
    let clones = 0;
    let fresh = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = states.map((state, index) => {
            let visual: EntityState = "idle";
            if (index === fresh) visual = "highlight";
            else if (index === current) visual = "comparing";
            return {
                id: `state-${index}`,
                type: "cell" as const,
                label: `S${index} ${state.counts[0]}/${state.counts[1]}`,
                value: state.counts[0] + state.counts[1],
                state: visual,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 0,
                    col: index,
                    next0: state.next[0],
                    next1: state.next[1],
                    count0: state.counts[0],
                    count1: state.counts[1],
                    visits: visits[index] ?? 0,
                },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                threshold,
                maxStates,
                current,
                codeLength: Number(codeLength.toFixed(6)),
                clones,
                stateCount: states.length,
                graph: states.map(
                    (s, i) => `S${i}:0>${s.next[0]},1>${s.next[1]}:c${s.counts[0]}/${s.counts[1]}`,
                ),
                ...extra,
            },
        };
    };

    yield frame("Start from a single state whose 0 and 1 transitions both loop back to itself.", 0);
    yield frame(`Root state 0; code length 0 and ${bits.length} bit(s) to encode.`, 1, {
        bits,
    });

    for (let index = 0; index < bits.length; index += 1) {
        const bit = bits[index] === "1" ? 1 : 0;
        fresh = -1;
        const state = states[current] as State;
        yield frame(`Encode bit ${index} = ${bit} from state ${current}.`, 2, { index, bit });
        const p1 = (state.counts[1] + 0.5) / (state.counts[0] + state.counts[1] + 1);
        yield frame(
            `Bit ${index} = ${bit}: state ${current} predicts p1 = (${state.counts[1]} + 0.5) / (${state.counts[0]} + ${state.counts[1]} + 1) = ${p1.toFixed(4)}.`,
            3,
            { index, bit, p1 },
        );

        const p = bit === 1 ? p1 : 1 - p1;
        const cost = -Math.log2(p);
        codeLength += cost;
        yield frame(
            `Cost -log2(${p.toFixed(4)}) = ${cost.toFixed(4)}; code length is now ${codeLength.toFixed(4)}.`,
            4,
            { index, bit, p, cost },
        );

        state.counts[bit] += 1;
        yield frame(`Increment count${bit} of state ${current} to ${state.counts[bit]}.`, 5, {
            index,
            bit,
        });

        const target = state.next[bit];
        visits[target] = (visits[target] ?? 0) + 1;
        current = target;
        yield frame(
            `Follow the ${bit} transition to state ${target}, now visited ${visits[target]} time(s).`,
            5,
            { index, target },
        );

        yield frame(
            `Is the visit count ${visits[target]} at least the threshold ${threshold}? ${visits[target] >= threshold ? "yes" : "no"}.`,
            5,
            { index, target },
        );

        if (visits[target] >= threshold && states.length < maxStates) {
            const original = states[target] as State;
            const clone: State = {
                next: [original.next[0], original.next[1]],
                counts: [Math.floor(original.counts[0] / 2), Math.floor(original.counts[1] / 2)],
            };
            original.counts = [
                original.counts[0] - clone.counts[0],
                original.counts[1] - clone.counts[1],
            ];
            states.push(clone);
            visits.push(0);
            state.next[bit] = states.length - 1;
            visits[target] = 0;
            clones += 1;
            fresh = states.length - 1;
            current = states.length - 1;
            yield frame(
                `Clone state ${target} into ${fresh}, split its counts, and redirect the ${bit} transition to the clone.`,
                5,
                { index, target, clone: fresh },
            );
        }
    }

    fresh = -1;
    yield frame(
        `Done: ${codeLength.toFixed(4)} bits for ${bits.length} symbols (${(codeLength / bits.length).toFixed(4)} per symbol) across ${states.length} states and ${clones} clone(s).`,
        6,
        { codeLength: Number(codeLength.toFixed(6)), stateCount: states.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A fixed Markov model cannot tell two contexts apart once they share a state. DMC lets the model grow: whenever a state becomes popular, split it into two copies so one copy can specialize on the predecessor that is arriving most often. The model starts as a single state with no structure and ends as a graph shaped by the data itself, and the ideal code length measures how well that graph predicts.",
        invariants: [
            "Every prediction is strictly between zero and one because of the half-count smoothing.",
            "Cloning preserves the total count of the split state.",
            "Each processed bit increments exactly one state's count, so the counts sum to the number of bits.",
            "The state count never exceeds maxStates.",
        ],
        correctness:
            "The code length is the negative log likelihood of the bit string under the model that existed at each step, so it is a valid ideal code length for any sequential probability assignment. A clone copies the transitions and splits the counts, which keeps the total counts and therefore the model's marginal behavior unchanged; redirecting only the transition that fired lets the clone learn the statistics of that particular predecessor. As the number of visits grows the estimate converges to the conditional frequency of each state, so the average code length approaches the entropy rate of the source that generated the bits.",
        complexityRationale:
            "Each bit performs constant work: one probability, one count update, one transition, and at most one clone. The clone copies a constant-size record and appends one state, so it is O(1). Over n bits this is O(n) time, and the graph holds at most maxStates states plus the O(n) bit string, so O(n) space.",
        uses: [
            "Teaching how adaptive context models discover structure",
            "A compact compressor for small alphabets",
            "Comparing universal coding against fixed-order Markov models",
        ],
        references: [
            "G. Cormack, R. Horspool, 'Data Compression Using Dynamic Markov modeling', The Computer Journal, 1987",
            "D. Bell, J. Cleary, I. Witten, Text Compression, Prentice Hall, 1990",
            "T. Cover, J. Thomas, Elements of Information Theory, Chapter 13",
        ],
        workedExample:
            "On 0010010010 the model first sees 0 then 1 with no context. After the pattern repeats, the state reached after 00 is visited often enough to be cloned, so the transition after a second 0 gets its own state and predicts the following 1 more sharply. The code length per symbol falls below one bit, while a memoryless model stuck at p = 1/2 would spend exactly one bit per symbol.",
    },
    id: "dynamic-markov-coding",
    name: "Dynamic Markov Coding",
    category: "information-theory",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bits: DEFAULT_BITS, threshold: 4, maxStates: 24 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with one state whose transitions both lead to itself",
        "set the code length to zero and the current state to the root",
        "for each bit b of the input",
        "p1 = (count1 + 0.5) / (count0 + count1 + 1) in the current state",
        "code length += -log2 p1 if b = 1, else -log2 (1 - p1)",
        "count[b] += 1 in the current state; follow the b transition and count the visit to its target; if the target has been visited often enough; clone the target, redirect this transition to the clone, and halve both count pairs",
        "done: report the code length and the state count",
    ],
};

export default module;
