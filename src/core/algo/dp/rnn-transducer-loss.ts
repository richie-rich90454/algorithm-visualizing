/**
 * rnn-transducer-loss.ts - RNN Transducer Forward Loss
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The RNN Transducer (RNN-T) aligns a target label sequence with acoustic
 * frames using a lattice of states (t, u): t frames consumed and u target
 * labels emitted. From a state two moves are possible:
 *
 *   blank:  (t, u) -> (t + 1, u)   with probability blank[t][u]
 *   label:  (t, u) -> (t, u + 1)   with probability label[t][u]
 *
 * The forward variable alpha[t][u] is the total probability of every path
 * from (0, 0) to (t, u), and the loss is -log(alpha[T][U]). Unlike CTC, the
 * label move does not consume a frame, which is what lets the transducer model
 * repeated labels without a special separator symbol.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * U)
 *   Space: O(T * U)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each lattice state is a cell in a (T+1) by (U+1) grid.
 *   - The state being expanded is active; finished states are sorted.
 *   - Zero-probability states stay idle.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Input = { targets?: number[]; blank?: number[][]; label?: number[][] };

const DEFAULT_TARGETS = [1, 2];
const DEFAULT_BLANK = [
    [0.6, 0.5, 0.4],
    [0.5, 0.4, 0.6],
    [0.4, 0.5, 0.5],
    [0.5, 0.3, 0.4],
];
const DEFAULT_LABEL = [
    [0.3, 0.4, 0],
    [0.4, 0.5, 0],
    [0.5, 0.4, 0],
    [0.4, 0.6, 0],
    [0.3, 0.5, 0],
];

function makeCells(alpha: number[][], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    alpha.forEach((row, t) => {
        row.forEach((value, u) => {
            cells.push({
                id: `cell-${t}-${u}`,
                type: "cell",
                label: value > 0 ? value.toExponential(2) : "0",
                value,
                state: states.get(`${t},${u}`) ?? (value > 0 ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: t, col: u, alpha: value },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const targets = (
        Array.isArray(task.targets) && task.targets.length > 0 ? task.targets : DEFAULT_TARGETS
    )
        .slice(0, 20)
        .map((v) => Math.floor(Number(v)) || 0);
    const U = targets.length;
    const blank = (Array.isArray(task.blank) ? task.blank : DEFAULT_BLANK).slice(0, 30);
    const label = (Array.isArray(task.label) ? task.label : DEFAULT_LABEL).slice(0, 30);
    const T = blank.length;

    const alpha: number[][] = Array.from({ length: T + 1 }, () => new Array<number>(U + 1).fill(0));
    alpha[0]![0] = 1;
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeCells(alpha, new Map([["0,0", "active"]])),
        edges: [],
        description: `Start the ${T} by ${U} lattice with alpha[0][0] = 1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: T + 1, cols: U + 1, targets },
    };

    for (let t = 0; t <= T; t += 1) {
        yield {
            stepNumber: step++,
            entities: makeCells(alpha, new Map()),
            edges: [],
            description: `Expand every state in frame row t = ${t}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { t, rows: T + 1, cols: U + 1 },
        };
        for (let u = 0; u <= U; u += 1) {
            const current = alpha[t]?.[u] ?? 0;
            yield {
                stepNumber: step++,
                entities: makeCells(alpha, new Map([[`${t},${u}`, "active"]])),
                edges: [],
                description: `State (${t}, ${u}) has forward probability ${current.toExponential(3)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { t, u, alpha: current },
            };
            if (current === 0) {
                continue;
            }
            if (t < T) {
                const blankProb = blank[t]?.[u] ?? 0;
                const nextBlank = (alpha[t + 1]?.[u] ?? 0) + current * blankProb;
                alpha[t + 1]![u] = nextBlank;
                yield {
                    stepNumber: step++,
                    entities: makeCells(
                        alpha,
                        new Map([
                            [`${t},${u}`, "comparing"],
                            [`${t + 1},${u}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Blank move: alpha[${t + 1}][${u}] = ${nextBlank.toExponential(3)} using blank probability ${blankProb}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { t, u, blank: blankProb, alpha: nextBlank },
                };
            }
            if (u < U) {
                const labelProb = label[t]?.[u] ?? 0;
                const nextLabel = (alpha[t]?.[u + 1] ?? 0) + current * labelProb;
                alpha[t]![u + 1] = nextLabel;
                yield {
                    stepNumber: step++,
                    entities: makeCells(
                        alpha,
                        new Map([
                            [`${t},${u}`, "comparing"],
                            [`${t},${u + 1}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `Label move for target ${targets[u]}: alpha[${t}][${u + 1}] = ${nextLabel.toExponential(3)} using label probability ${labelProb}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { t, u, label: labelProb, alpha: nextLabel },
                };
            }
        }
    }

    const total = alpha[T]?.[U] ?? 0;
    const loss = total > 0 ? -Math.log(total) : Infinity;
    yield {
        stepNumber: step++,
        entities: makeCells(alpha, new Map([[`${T},${U}`, "sorted"]])),
        edges: [],
        description: `alpha[${T}][${U}] = ${total.toExponential(3)}, so the loss is ${Number.isFinite(loss) ? loss.toFixed(4) : "infinite"}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { probability: total, loss },
    };

    yield {
        stepNumber: step,
        entities: makeCells(alpha, new Map([[`${T},${U}`, "sorted"]])),
        edges: [],
        description: "Return the loss and the completed forward lattice.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { probability: total, loss, rows: T + 1, cols: U + 1 },
    };
}

const module: AlgorithmModule = {
    id: "rnn-transducer-loss",
    name: "RNN Transducer Loss",
    category: "dynamic-programming",
    complexity: { time: "O(T·U)", space: "O(T·U)" },
    defaultInput: { targets: DEFAULT_TARGETS, blank: DEFAULT_BLANK, label: DEFAULT_LABEL },
    visualType: "grid",
    run,
    pseudocode: [
        "alpha[0][0] <- 1; every other alpha <- 0",
        "for t from 0 to T",
        "  for u from 0 to U",
        "    if t < T: alpha[t+1][u] += alpha[t][u] * blank[t][u]",
        "    if u < U: alpha[t][u+1] += alpha[t][u] * label[t][u]",
        "loss <- -log(alpha[T][U])",
        "return loss and the alpha lattice",
    ],
    education: {
        intuition:
            "The transducer must decide, for each acoustic frame, whether to emit nothing (a blank) or to emit the next target label. A label move does not advance time, so several labels can be emitted inside one frame. Summing the probabilities of all paths to each lattice state gives the forward variable, and the probability assigned to the complete target is the value at the top-right corner.",
        invariants: [
            "alpha[t][u] is the sum of the probabilities of all paths with t frames and u labels.",
            "Every path uses exactly t blank moves and u label moves.",
            "Alpha values are nonnegative and never decrease as paths are added.",
            "The final probability is alpha[T][U] for a target of length U.",
        ],
        correctness:
            "Every valid alignment ends in either a blank move from (t-1, u) or a label move from (t, u-1), and those predecessor sets are disjoint. The recurrence adds exactly those two contributions, so by induction on t + u each alpha is the total path probability. The loss is the negative log of that total, which is the negative log-likelihood of the target sequence.",
        complexityRationale:
            "The lattice has (T+1)(U+1) states and each state does constant work for its two outgoing moves, so time is O(T*U). Storing the full lattice for display costs O(T*U) space; a rolling row would reduce it to O(U).",
        uses: [
            "End-to-end speech recognition with RNN Transducer models",
            "Online streaming recognition where labels may repeat",
            "Alignment-free sequence labeling with a blank symbol",
            "Teaching the difference between CTC and transducer lattices",
        ],
        references: [
            "Graves, Sequence Transduction with Recurrent Neural Networks (2012)",
            "Graves et al., Connectionist Temporal Classification (2006)",
            "Saon et al., Sequence Transduction with Recurrent Neural Networks, ICML (2013)",
        ],
        workedExample:
            "With four frames, two targets, and the default probabilities, the lattice sum at (4, 2) is about 0.141, so the loss is about 1.96. The path that emits both labels in the first frame contributes label[0][0] * label[0][1] * blank[0][2] * blank[1][2] * blank[2][2] * blank[3][2], and the recurrence collects it together with every other alignment.",
    },
};

export default module;
