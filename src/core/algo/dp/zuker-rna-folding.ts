/**
 * zuker-rna-folding.ts - Zuker Minimum Free Energy RNA Folding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Nussinov maximizes the number of base pairs, but real RNA folds into the
 * structure with the lowest free energy. Zuker's algorithm keeps three interval
 * tables and minimizes a loop-based energy model:
 *
 *   V[i][j]  = best energy when i pairs with j inside a loop
 *   M0[i][j] = best energy of a multiloop segment with zero or more branches
 *   M1[i][j] = best energy of a multiloop segment with at least one branch
 *   W[j]     = best energy for the prefix ending at j
 *
 * A pair either closes a hairpin, stacks on (i+1, j-1), encloses a bulge or
 * internal loop around an inner pair (i', j'), or closes a multiloop:
 *
 *   V[i][j] = min( hairpin(j-i-1),
 *                  V[i+1][j-1] + stack(i, j),
 *                  V[i'][j'] + loop(i'-i-1, j-j'-1),
 *                  M1[i+1][j-1] + multiloop closing )
 *
 * The external loop then chooses where each top-level helix starts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) with unrestricted internal loops
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0..n-1 are the V table, indexed by the pair endpoints.
 *   - Row n is the external-loop table W.
 *   - The interval being solved is YELLOW (comparing).
 *   - An inner pair that feeds the recurrence is PINK (highlight).
 *   - The final external cell is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Energies are integers, so ties are resolved deterministically.
 *   - Minimum hairpin length is three unpaired bases.
 *   - With all loop costs zero the model reduces to finding any pairing.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    sequence?: string;
}

const INF = 1e9;
const MIN_HAIRPIN = 3;
const MULTI_CLOSING = 6;
const MULTI_BRANCH = 2;
const MULTI_UNPAIRED = 1;

/** True when two bases form a canonical or wobble pair. */
function canPair(a: string, b: string): boolean {
    const complement: Record<string, string> = { A: "U", U: "A", G: "C", C: "G" };
    if (complement[a] === b) {
        return true;
    }
    return (a === "G" && b === "U") || (a === "U" && b === "G");
}

/** Stacking energy of a helix step. */
function stackEnergy(a: string, b: string): number {
    if ((a === "G" && b === "C") || (a === "C" && b === "G")) {
        return -3;
    }
    return -2;
}

/** Hairpin loop energy grows with the number of unpaired bases. */
function hairpinEnergy(unpaired: number): number {
    return 4 + unpaired;
}

/** Bulge (one side empty) and internal-loop energies. */
function loopEnergy(left: number, right: number): number {
    if (left === 0 || right === 0) {
        return 5 + left + right;
    }
    return 4 + left + right;
}

/** Format an energy, hiding the infinity sentinel. */
function label(value: number): string {
    return value >= INF ? "-" : String(value);
}

/** Build the V matrix plus the W row. */
function makeEntities(
    v: number[][],
    w: number[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const n = v.length;
    const entities: VisualEntity[] = [];
    for (let row = 0; row < n; row += 1) {
        const line = v[row];
        if (!line) {
            continue;
        }
        for (let col = 0; col < n; col += 1) {
            const value = line[col] ?? INF;
            const id = `v-${row}-${col}`;
            entities.push({
                id,
                type: "cell",
                label: label(value),
                value: value >= INF ? "-" : value,
                state: states.get(id) ?? (value >= INF ? "unvisited" : "visited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind: "V" },
            });
        }
    }
    for (let col = 0; col < n; col += 1) {
        const value = w[col] ?? INF;
        const id = `w-${col}`;
        entities.push({
            id,
            type: "cell",
            label: label(value),
            value: value >= INF ? "-" : value,
            state: states.get(id) ?? (value >= INF ? "unvisited" : "visited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: n, col, kind: "W" },
        });
    }
    return entities;
}

/**
 * The Zuker folding generator.
 *
 * @param input `{ sequence }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const sequence = (task.sequence ?? "GGGAAACCC").toUpperCase();
    const n = sequence.length;

    let step = 0;
    const v: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(INF));
    const m0: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(INF));
    const m1: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(INF));
    const w: number[] = new Array<number>(n).fill(INF);

    const frame = (
        codeLine: number,
        description: string,
        marks: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(v, w, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { n, ...meta },
    });

    if (n === 0) {
        yield frame(5, "Empty strand - the minimum free energy is zero.");
        yield frame(8, "Answer: minimum free energy 0 for the empty strand.", new Map(), {
            energy: 0,
        });
        return;
    }

    const m0At = (i: number, j: number): number => (i > j ? 0 : (m0[i]?.[j] ?? INF));

    yield frame(
        5,
        `Zuker folding of "${sequence}": V, M0, M1 start at infinity and W starts empty.`,
    );

    for (let len = 1; len <= n; len += 1) {
        yield frame(
            7,
            `Intervals of length ${len}: every inner interval is already final.`,
            new Map(),
            { length: len },
        );

        for (let i = 0; i + len - 1 < n; i += 1) {
            const j = i + len - 1;

            if (j - i - 1 >= MIN_HAIRPIN && canPair(sequence[i] as string, sequence[j] as string)) {
                let best = hairpinEnergy(j - i - 1);
                yield frame(
                    4,
                    `Pair (${i}, ${j}) "${sequence[i]}-${sequence[j]}": hairpin with ${j - i - 1} unpaired bases costs ${best}.`,
                    new Map([[`v-${i}-${j}`, "comparing"]]),
                    { i, j, candidate: best },
                );

                if (
                    i + 1 <= j - 1 &&
                    canPair(sequence[i + 1] as string, sequence[j - 1] as string)
                ) {
                    const inner = v[i + 1]?.[j - 1] ?? INF;
                    if (inner < INF) {
                        const candidate =
                            inner + stackEnergy(sequence[i] as string, sequence[j] as string);
                        best = Math.min(best, candidate);
                        yield frame(
                            2,
                            `Stack (${i}, ${j}) on (${i + 1}, ${j - 1}): ${inner} + ${stackEnergy(sequence[i] as string, sequence[j] as string)} = ${candidate}.`,
                            new Map([
                                [`v-${i}-${j}`, "comparing"],
                                [`v-${i + 1}-${j - 1}`, "highlight"],
                            ]),
                            { i, j, candidate },
                        );
                    }
                }

                const maxLoop = n;
                let first = true;
                for (let ip = i + 1; ip <= j - 1; ip += 1) {
                    for (let jp = ip + 1; jp <= j - 1; jp += 1) {
                        const left = ip - i - 1;
                        const right = j - jp - 1;
                        if (left + right === 0 || left + right > maxLoop) {
                            continue;
                        }
                        const inner = v[ip]?.[jp] ?? INF;
                        if (inner >= INF) {
                            continue;
                        }
                        const candidate = inner + loopEnergy(left, right);
                        if (candidate < best || first) {
                            best = Math.min(best, candidate);
                            yield frame(
                                1,
                                `Inner pair (${ip}, ${jp}) with ${left} and ${right} unpaired bases: ${inner} + ${loopEnergy(left, right)} = ${candidate}.`,
                                new Map([
                                    [`v-${i}-${j}`, "comparing"],
                                    [`v-${ip}-${jp}`, "highlight"],
                                ]),
                                { i, j, ip, jp, candidate },
                            );
                            first = false;
                        }
                    }
                }

                if (j - 1 >= i + 1) {
                    const inside = m1[i + 1]?.[j - 1] ?? INF;
                    if (inside < INF) {
                        const candidate = inside + MULTI_CLOSING;
                        best = Math.min(best, candidate);
                        yield frame(
                            0,
                            `Multiloop closed by (${i}, ${j}): M1 ${inside} + closing ${MULTI_CLOSING} = ${candidate}.`,
                            new Map([[`v-${i}-${j}`, "comparing"]]),
                            { i, j, candidate },
                        );
                    }
                }

                v[i]![j] = best;
                yield frame(
                    3,
                    `V[${i}][${j}] = ${best} for the interval "${sequence.slice(i, j + 1)}".`,
                    new Map([[`v-${i}-${j}`, "comparing"]]),
                    { i, j, energy: best },
                );
            }

            let bestM0 = m0At(i + 1, j) + MULTI_UNPAIRED;
            let bestM1 = (i + 1 <= j ? (m1[i + 1]?.[j] ?? INF) : INF) + MULTI_UNPAIRED;
            let branch = -1;
            for (let k = i; k <= j; k += 1) {
                const value = v[i]?.[k] ?? INF;
                if (value >= INF) {
                    continue;
                }
                const candidate = value + MULTI_BRANCH + m0At(k + 1, j);
                if (candidate < bestM0) {
                    bestM0 = candidate;
                }
                if (candidate < bestM1) {
                    bestM1 = candidate;
                    branch = k;
                }
            }
            m0[i]![j] = bestM0;
            m1[i]![j] = bestM1;
            yield frame(
                6,
                `Multiloop tables for (${i}, ${j}): M0 = ${label(bestM0)}, M1 = ${label(bestM1)}${branch >= 0 ? ` via branch ${branch}` : ""}.`,
                new Map([[`v-${i}-${j}`, "highlight"]]),
                { i, j, m0: bestM0 >= INF ? "inf" : bestM0, m1: bestM1 >= INF ? "inf" : bestM1 },
            );
        }
    }

    for (let j = 0; j < n; j += 1) {
        let best = j > 0 ? (w[j - 1] ?? INF) : 0;
        let from = -1;
        for (let i = 0; i <= j; i += 1) {
            const value = v[i]?.[j] ?? INF;
            if (value >= INF) {
                continue;
            }
            const candidate = (i > 0 ? (w[i - 1] ?? INF) : 0) + value;
            if (candidate < best) {
                best = candidate;
                from = i;
            }
        }
        w[j] = best;
        yield frame(
            7,
            `W[${j}] = ${best}${from >= 0 ? ` by closing helix ${from}..${j}` : " by leaving base j unpaired"}.`,
            new Map([[`w-${j}`, from >= 0 ? "comparing" : "highlight"]]),
            { j, energy: best },
        );
    }

    const answer = w[n - 1] ?? 0;
    yield frame(
        8,
        `Answer: minimum free energy ${answer} for "${sequence}".`,
        new Map([[`w-${n - 1}`, "sorted"]]),
        { energy: answer },
    );
}

const module: AlgorithmModule = {
    id: "zuker-rna-folding",
    name: "Zuker RNA Folding",
    category: "dynamic-programming",
    complexity: { time: "O(n^4)", space: "O(n^2)" },
    defaultInput: { sequence: "GGGAAACCC" },
    visualType: "grid",
    run,
    pseudocode: [
        "for a multiloop: V[i][j] <- min(V[i][j], M1[i+1][j-1] + closing penalty), where M1 is at least one branch",
        "for every inner pair (i', j'): add the bulge or internal loop cost to V[i'][j']",
        "stack the next pair: V[i][j] <- min(V[i][j], V[i+1][j-1] + stack energy)",
        "V[i][j] is the best energy when i pairs with j; W[j] is the best energy for the prefix ending at j",
        "if s[i] pairs with s[j] and the loop is long enough: try a hairpin closing the interval",
        "set up V[i][j] <- infinity, M0[i][j] <- infinity, M1[i][j] <- infinity, and W[j] <- infinity",
        "update M0 and M1 for this interval: a branch costs V[i][k] + branch penalty and unpaired bases cost one each",
        "W[j] <- min(W[j-1], min over i of W[i-1] + V[i][j]) after all intervals ending at j are final",
        "answer <- W[n-1], the minimum free energy of the whole strand",
    ],
    education: {
        intuition:
            "An RNA strand folds when complementary bases pair, and the physical structure is the one with the lowest free energy. Energy is local to loops: a hairpin pays for its unpaired bases, a stack of two pairs is favorable, a bulge or internal loop pays for the unpaired bases between two pairs, and a multiloop pays a closing cost plus a cost per branch and per unpaired base. Zuker's algorithm fills interval tables from short to long, so when it closes a pair every structure inside is already optimal. The external table then stitches top-level helices together.",
        invariants: [
            "V[i][j] is the minimum energy of a structure on i..j in which i pairs with j.",
            "M0[i][j] is the minimum multiloop-segment energy with zero or more branches; M1 requires at least one branch.",
            "W[j] is the minimum energy of a structure on the prefix 0..j with no unpaired-base penalty in the external loop.",
            "Every interval is solved after all strictly shorter intervals, so each recurrence reads final values.",
        ],
        correctness:
            "Consider an optimal structure on i..j with i paired to j. The loop closed by (i, j) either contains no pair (a hairpin), exactly one pair, or two or more pairs. One pair with no unpaired bases between is a stack; one pair with unpaired bases is a bulge or internal loop; two or more pairs form a multiloop. Each case is exactly one term of the recurrence, and the interior of every enclosed pair is solved optimally by induction. The multiloop tables count each enclosed branch once and each unpaired base once. The external recurrence then either leaves the last base unpaired or closes a top-level helix whose interior is optimal. Induction on interval length proves every table entry optimal, so W[n-1] is the global minimum.",
        complexityRationale:
            "There are O(n^2) intervals. The internal-loop term scans every inner pair, O(n^2) per interval, for O(n^4) time; stacking and the multiloop term are cheaper. The V, M0, and M1 tables each hold O(n^2) entries and W holds O(n), so space is O(n^2), while each rendered frame copies the visible table.",
        uses: [
            "RNA secondary structure prediction",
            "Non-coding RNA discovery and annotation",
            "Designing RNA sequences with a target fold",
            "A template for weighted context-free parsing",
        ],
        references: [
            "Zuker, M. and Stiegler, P., 'Optimal computer folding of large RNA sequences using thermodynamics and auxiliary information', Nucleic Acids Research 9(1), 1981",
            "Zuker, M., 'Calculating nucleic acid secondary structure', Current Opinion in Structural Biology 10(3), 2000",
            "Eddy, S. R., 'How do RNA folding algorithms work?', Nature Biotechnology 22, 2004",
        ],
        workedExample:
            "On GGGAAACCC the innermost pair G2-C6 closes a hairpin of three unpaired A bases with energy 7. Pair G1-C7 then stacks on it for a lower energy, and pair G0-C8 stacks again. The same interval also considers an internal loop around G2-C6, which leaves one unpaired base on each side, and a multiloop that pays a closing cost plus a branch cost. The minimum wins, and W stitches the best top-level helix into the prefix table.",
    },
};

export default module;
