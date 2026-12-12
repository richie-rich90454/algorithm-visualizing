/**
 * adaptive-resonance-theory.ts - ART1 Adaptive Resonance Clustering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * ART1 clusters binary patterns without fixing the number of clusters in
 * advance. For each input it scores every stored prototype by
 * |I AND w| / (alpha + |w|), picks the best one, and checks a vigilance test
 * |I AND w| / |I| >= rho. If the test fails the prototype is reset for this
 * input and the next candidate is tried; if no candidate passes, a new
 * prototype equal to the input is created. An accepted prototype is moved
 * toward the intersection of itself and the input, controlled by the learning
 * rate beta. High vigilance yields many fine clusters, low vigilance yields
 * few coarse ones.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(patterns * prototypes * d) in the worst case for d bits
 *   Space: O(prototypes * d) for the stored templates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The top grid row is the current input pattern.
 *   - Each following row is a prototype; the last column shows its score.
 *   - The selected prototype is highlighted and resets are marked as errors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ArtInput {
    patterns?: number[][];
    vigilance?: number;
    alpha?: number;
    beta?: number;
}

/** Number of positions where both vectors are 1. */
function intersection(a: number[], b: number[]): number {
    let sum = 0;
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        if ((a[i] ?? 0) > 0 && (b[i] ?? 0) > 0) {
            sum += 1;
        }
    }
    return sum;
}

/** Total number of ones. */
function ones(a: number[]): number {
    return a.reduce((acc, value) => acc + (value > 0 ? 1 : 0), 0);
}

/** Build the grid: input row, prototype rows, and a score column. */
function makeGrid(
    input: number[],
    prototypes: number[][],
    scores: number[],
    chosen: number,
    reset: Set<number>,
    width: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const rows = 1 + prototypes.length;
    const cols = width + 1;

    for (let c = 0; c < cols; c += 1) {
        const bit = input[c] ?? 0;
        entities.push({
            id: `cell-0-${c}`,
            type: "cell" as const,
            label: c < width ? String(bit) : "input",
            value: c < width ? bit : 0,
            state: "active" as EntityState,
            x: c,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: c, role: c < width ? "input" : "label" },
        });
    }

    prototypes.forEach((prototype, index) => {
        const row = index + 1;
        const isChosen = index === chosen;
        const isReset = reset.has(index);
        for (let c = 0; c < cols; c += 1) {
            if (c < width) {
                const bit = prototype[c] ?? 0;
                const mismatch = (input[c] ?? 0) > 0 && bit === 0;
                let state: EntityState = "idle";
                if (isReset) {
                    state = "error";
                } else if (isChosen) {
                    state = mismatch ? "comparing" : "highlight";
                } else if (bit > 0) {
                    state = "visited";
                }
                entities.push({
                    id: `cell-${row}-${c}`,
                    type: "cell" as const,
                    label: String(bit),
                    value: bit,
                    state,
                    x: c,
                    y: row,
                    width: 0,
                    height: 0,
                    metadata: { row, col: c, role: "prototype" },
                });
            } else {
                const score = scores[index] ?? 0;
                entities.push({
                    id: `cell-${row}-${c}`,
                    type: "cell" as const,
                    label: isReset ? "reset" : score.toFixed(3),
                    value: isReset ? -1 : score,
                    state: isChosen ? "highlight" : isReset ? "error" : "idle",
                    x: c,
                    y: row,
                    width: 0,
                    height: 0,
                    metadata: { row, col: c, role: "score" },
                });
            }
        }
    });

    return entities;
}

/** The ART1 generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ArtInput | null) ?? {};
    const patterns = Array.isArray(task.patterns) && task.patterns.length > 0
        ? task.patterns
        : [[1, 1, 0, 0, 1, 1], [1, 1, 0, 0, 1, 0], [0, 1, 1, 0, 0, 0], [0, 0, 1, 1, 0, 0]];
    const width = patterns.reduce((max, pattern) => Math.max(max, pattern.length), 0);
    const vigilance = typeof task.vigilance === "number" ? Math.min(1, Math.max(0, task.vigilance)) : 0.6;
    const alpha = typeof task.alpha === "number" && task.alpha > 0 ? task.alpha : 0.1;
    const beta = typeof task.beta === "number" ? Math.min(1, Math.max(0, task.beta)) : 1;

    const padded = patterns.map((pattern) => Array.from({ length: width }, (_value, index) => ((pattern[index] ?? 0) > 0 ? 1 : 0)));
    const prototypes: number[][] = [];
    let step = 0;

    const emit = (
        line: number,
        description: string,
        inputRow: number[],
        chosen: number,
        reset: Set<number>,
        extra: Record<string, number | boolean | number[] | number[][]>,
    ): VisualFrame => {
        const scores = prototypes.map((prototype, index) => (reset.has(index) ? -1 : intersection(inputRow, prototype) / (alpha + ones(prototype))));
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeGrid(inputRow, prototypes, scores, chosen, reset, width),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                inputIndex: -1,
                vigilance,
                alpha,
                beta,
                prototypeCount: prototypes.length,
                chosen,
                scores,
                prototypes: prototypes.map((prototype) => prototype.slice()),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Starting ART1 with no prototypes, vigilance ${vigilance}, alpha ${alpha}, beta ${beta}.`, Array.from({ length: width }, () => 0), -1, new Set(), {});

    for (let p = 0; p < padded.length; p += 1) {
        const pattern = padded[p] ?? [];
        const total = ones(pattern);
        if (total === 0) {
            yield emit(1, `Pattern ${p + 1} is empty and is skipped.`, pattern, -1, new Set(), { inputIndex: p, skipped: true });
            continue;
        }
        yield emit(1, `Present pattern ${p + 1}: ${pattern.join("")}.`, pattern, -1, new Set(), { inputIndex: p });

        const reset = new Set<number>();
        while (true) {
            const scores = prototypes.map((prototype, index) => (reset.has(index) ? -1 : intersection(pattern, prototype) / (alpha + ones(prototype))));
            yield emit(2, `Scored ${prototypes.length} prototypes against the input.`, pattern, -1, reset, { inputIndex: p });

            let best = -1;
            let bestScore = -1;
            for (let index = 0; index < prototypes.length; index += 1) {
                if (reset.has(index)) {
                    continue;
                }
                const score = scores[index] ?? 0;
                if (score > bestScore) {
                    bestScore = score;
                    best = index;
                }
            }

            if (best === -1) {
                prototypes.push(pattern.slice());
                const created = prototypes.length - 1;
                yield emit(5, `No candidate survived; created prototype ${created} from the input.`, pattern, created, reset, {
                    inputIndex: p,
                    created: true,
                    match: 1,
                });
                break;
            }

            yield emit(3, `Selected prototype ${best} with score ${bestScore.toFixed(4)}.`, pattern, best, reset, { inputIndex: p, selected: best });

            const match = intersection(pattern, prototypes[best] ?? []) / total;
            yield emit(4, `Vigilance test: match ${match.toFixed(4)} versus rho ${vigilance}.`, pattern, best, reset, {
                inputIndex: p,
                match,
                passed: match >= vigilance,
            });

            if (match >= vigilance) {
                const template = prototypes[best] ?? [];
                for (let c = 0; c < width; c += 1) {
                    const shared = (pattern[c] ?? 0) > 0 && (template[c] ?? 0) > 0 ? 1 : 0;
                    template[c] = beta * shared + (1 - beta) * (template[c] ?? 0);
                }
                yield emit(6, `Accepted prototype ${best}; moved it toward the input with beta ${beta}.`, pattern, best, reset, {
                    inputIndex: p,
                    match,
                    updated: true,
                });
                break;
            }

            reset.add(best);
        }
    }

    yield emit(7, `Finished with ${prototypes.length} prototypes.`, Array.from({ length: width }, () => 0), -1, new Set(), { done: true });
}

/** The ART1 module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Clustering algorithms that fix k in advance cannot adapt when the data needs more or fewer groups. ART1 grows its own set of prototypes: an input is compared with the best matching template, and it is only allowed to join that template if the template already resembles it closely enough. Otherwise the template is vetoed for this input and another is tried, or a fresh one is created. Vigilance is the dial that decides how similar two patterns must be before they share a cluster.",
        invariants: [
            "Every prototype starts as a copy of some input and can only lose ones when beta is below one, never gain them.",
            "A prototype is updated only after passing the vigilance test for the current input.",
            "A reset prototype is excluded for the rest of the current input but remains available for later inputs.",
        ],
        correctness:
            "The search either finds a prototype whose match ratio is at least rho or exhausts every candidate, in which case the input becomes a new prototype with match one. Because the accepted template moves toward the input's intersection, it stays a subset of the patterns it has absorbed, so the match ratio never increases spuriously. The procedure terminates because each iteration either accepts, creates, or adds one prototype to the reset set, which is finite.",
        complexityRationale:
            "For each input the algorithm may score every prototype, and each score costs O(d) bit operations. With P prototypes and N inputs the worst case is O(N P d), while the templates use O(P d) space.",
        uses: [
            "Online clustering of binary feature vectors",
            "Vector quantization and pattern recognition with an adaptive number of classes",
            "Models of attentive learning in cognitive science",
        ],
        references: [
            "Carpenter and Grossberg, A Massively Parallel Architecture for a Self-Organizing Neural Pattern Recognition Machine, 1987",
            "Carpenter, Grossberg, and Rosen, ART 2-A: An Adaptive Resonance Algorithm for Rapid Category Learning, Neural Networks, 1991",
        ],
        workedExample:
            "With rho = 0.6 and patterns 110011 then 110010, the second input matches the first prototype at 3/4 = 0.75, so it is accepted and the prototype shrinks to 110010. A later input 011000 matches only 1 of its 3 ones, fails vigilance, and starts a second prototype.",
    },
    id: "adaptive-resonance-theory",
    name: "ART1 Adaptive Resonance",
    category: "ml-ai",
    complexity: { time: "O(N * P * d)", space: "O(P * d)" },
    defaultInput: {
        patterns: [[1, 1, 0, 0, 1, 1], [1, 1, 0, 0, 1, 0], [0, 1, 1, 0, 0, 0], [0, 0, 1, 1, 0, 0]],
        vigilance: 0.6,
        alpha: 0.1,
        beta: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an empty set of prototypes",
        "for each input pattern I",
        "compute the matching score of I against every prototype",
        "select the prototype with the highest score, skipping reset ones",
        "test vigilance: accept if the match ratio is at least rho",
        "if no prototype is accepted, create a new prototype equal to I",
        "update the accepted prototype toward the intersection with I",
        "done: report the learned prototypes",
    ],
};

export default module;
