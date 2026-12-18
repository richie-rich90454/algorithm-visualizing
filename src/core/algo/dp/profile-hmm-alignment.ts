/**
 * profile-hmm-alignment.ts - Viterbi Alignment to a Profile HMM
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A profile HMM models a family of sequences as a chain of match columns,
 * each allowing an insert state and a delete state. Aligning a sequence to
 * the profile means finding the highest-scoring path through the states:
 *
 *   M[k][i] = match(k, i) + max(M[k-1][i-1], I[k-1][i-1], D[k-1][i-1])
 *   I[k][i] = max(M[k][i-1] - open, I[k][i-1] - extend)
 *   D[k][i] = max(M[k-1][i] - open, D[k-1][i] - extend)
 *
 * The score of a match cell is +2 when the sequence character equals the
 * profile consensus at that column and -1 otherwise.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * n) for a profile of m columns and a sequence of n symbols
 *   Space: O(m * n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are the states I0, then M, I, D for each profile column.
 *   - Columns are prefixes of the target sequence.
 *   - The state being filled is YELLOW (active); filled states are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A match consumes one profile column and one sequence symbol.
 *   - An insert consumes a sequence symbol only; a delete consumes a column.
 *   - The best score is the maximum over the three states at (m, n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NEG = -1_000_000_000;
const GAP_OPEN = 2;
const GAP_EXTEND = 1;

function bestOf(...values: number[]): number {
    return values.reduce((best, value) => (value > best ? value : best), NEG);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { consensus?: string; sequence?: string } | null) ?? {};
    const consensus = (task.consensus ?? "ACGT").toUpperCase().slice(0, 6);
    const sequence = (task.sequence ?? "ACGTAC").toUpperCase().slice(0, 9);
    const m = consensus.length;
    const n = sequence.length;

    const M: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(NEG));
    const I: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(NEG));
    const D: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(NEG));

    const computed = new Set<string>();
    let highlight = "";
    let step = 0;

    const rowOf = (kind: "M" | "I" | "D", k: number): number => {
        if (k === 0) return 0;
        const base = 1 + 3 * (k - 1);
        return kind === "M" ? base : kind === "I" ? base + 1 : base + 2;
    };
    const cellId = (kind: "M" | "I" | "D", k: number, i: number): string =>
        `cell-${rowOf(kind, k)}-${i}`;

    const cells = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        const push = (kind: "M" | "I" | "D", k: number, i: number, value: number): void => {
            const id = cellId(kind, k, i);
            const state: EntityState =
                id === highlight ? "active" : computed.has(id) ? "sorted" : "idle";
            out.push({
                id,
                type: "cell" as const,
                label: value <= NEG / 2 ? "·" : String(value),
                value: value <= NEG / 2 ? "·" : value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: rowOf(kind, k), col: i, state: kind, k, i },
            });
        };
        for (let i = 0; i <= n; i += 1) push("I", 0, i, I[0]?.[i] ?? NEG);
        for (let k = 1; k <= m; k += 1) {
            for (let i = 0; i <= n; i += 1) {
                push("M", k, i, M[k]?.[i] ?? NEG);
                push("I", k, i, I[k]?.[i] ?? NEG);
                push("D", k, i, D[k]?.[i] ?? NEG);
            }
        }
        return out;
    };

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            columns: m,
            sequenceLength: n,
            consensus,
            sequence,
            ...extra,
        },
    });

    yield frame(0, `Align ${sequence} to the ${m}-column profile ${consensus}.`);

    I[0]![0] = 0;
    for (let i = 1; i <= n; i += 1) I[0]![i] = (I[0]?.[i - 1] ?? 0) - GAP_EXTEND;
    computed.add(cellId("I", 0, 0));
    for (let i = 1; i <= n; i += 1) computed.add(cellId("I", 0, i));
    for (let k = 1; k <= m; k += 1) {
        D[k]![0] = bestOf(
            (M[k - 1]?.[0] ?? NEG) - GAP_OPEN,
            (I[k - 1]?.[0] ?? NEG) - GAP_OPEN,
            (D[k - 1]?.[0] ?? NEG) - GAP_EXTEND,
        );
        computed.add(cellId("M", k, 0));
        computed.add(cellId("I", k, 0));
        computed.add(cellId("D", k, 0));
    }
    yield frame(
        1,
        "Fill the borders: leading deletes and leading inserts carry the gap penalties.",
    );

    const matchScore = (k: number, i: number): number =>
        consensus[k - 1] === sequence[i - 1] ? 2 : -1;

    for (let k = 1; k <= m; k += 1) {
        highlight = "";
        yield frame(2, `Process profile column ${k} (consensus ${consensus[k - 1]}).`, { k });
        for (let i = 1; i <= n; i += 1) {
            highlight = "";
            yield frame(
                3,
                `Align sequence prefix ${sequence.slice(0, i)} ending at position ${i}.`,
                {
                    k,
                    i,
                },
            );

            const score = matchScore(k, i);
            M[k]![i] =
                score +
                bestOf(
                    M[k - 1]?.[i - 1] ?? NEG,
                    I[k - 1]?.[i - 1] ?? NEG,
                    D[k - 1]?.[i - 1] ?? NEG,
                );
            highlight = cellId("M", k, i);
            computed.add(highlight);
            yield frame(4, `M[${k}][${i}] = ${score} + best predecessor = ${M[k]?.[i]}.`, {
                k,
                i,
                score,
                value: M[k]?.[i] ?? NEG,
            });

            I[k]![i] = bestOf(
                (M[k]?.[i - 1] ?? NEG) - GAP_OPEN,
                (I[k]?.[i - 1] ?? NEG) - GAP_EXTEND,
            );
            highlight = cellId("I", k, i);
            computed.add(highlight);
            yield frame(5, `I[${k}][${i}] = ${I[k]?.[i]} after an insert at column ${k}.`, {
                k,
                i,
                value: I[k]?.[i] ?? NEG,
            });

            D[k]![i] = bestOf(
                (M[k - 1]?.[i] ?? NEG) - GAP_OPEN,
                (D[k - 1]?.[i] ?? NEG) - GAP_EXTEND,
            );
            highlight = cellId("D", k, i);
            computed.add(highlight);
            yield frame(6, `D[${k}][${i}] = ${D[k]?.[i]} after deleting column ${k}.`, {
                k,
                i,
                value: D[k]?.[i] ?? NEG,
            });
        }
    }

    const answer = bestOf(M[m]?.[n] ?? NEG, I[m]?.[n] ?? NEG, D[m]?.[n] ?? NEG);
    highlight = "";
    yield frame(7, `Best alignment score is ${answer} at the end of the profile and sequence.`, {
        best: answer,
        finalRow: m,
        finalColumn: n,
    });
}

const module: AlgorithmModule = {
    id: "profile-hmm-alignment",
    name: "Profile HMM Alignment",
    category: "dynamic-programming",
    complexity: { time: "O(m * n)", space: "O(m * n)" },
    defaultInput: { consensus: "ACGT", sequence: "ACGTAC" },
    visualType: "grid",
    run,
    pseudocode: [
        "read the profile consensus and the target sequence",
        "initialize the first row and column with gap penalties",
        "for each profile column k from 1 to m",
        "for each sequence position i from 1 to n",
        "M[k][i] <- match(k,i) + max(M,I,D at k-1,i-1)",
        "I[k][i] <- max(M[k][i-1] - open, I[k][i-1] - extend)",
        "D[k][i] <- max(M[k-1][i] - open, D[k-1][i] - extend)",
        "best <- max(M,I,D at m,n)",
    ],
    education: {
        intuition:
            "The profile is a small state machine that walks along the family's conserved columns. At each column the sequence can match the column, insert an extra symbol, or delete the column. Every choice consumes part of the sequence or part of the profile, so the subproblems form a grid and the best score can be built cell by cell.",
        invariants: [
            "M[k][i], I[k][i], and D[k][i] are the best scores ending in that state.",
            "A match cell consumes both a column and a symbol.",
            "Impossible states stay at the negative sentinel and are drawn as dots.",
        ],
        correctness:
            "Any alignment path ends in exactly one of the three states at (k,i). Removing its last state leaves an optimal path to a predecessor, and the recurrence tries every legal predecessor. Since the base row and column cover all paths that start with inserts or deletes, induction on k+i proves every cell. The final maximum therefore covers every complete alignment.",
        complexityRationale:
            "The table has (m+1)(n+1) positions and each is computed from a constant number of neighbors, so the time is O(m*n). All three state tables must be kept, giving O(m*n) space.",
        uses: [
            "Protein family modeling with profile hidden Markov models",
            "Sensitive remote-homology search in sequence databases",
            "Gene finding and domain annotation",
            "A compact example of Viterbi decoding on a structured state space",
        ],
        references: [
            "Durbin, R., Eddy, S., Krogh, A., and Mitchison, G., Biological Sequence Analysis, Cambridge University Press, 1998",
            "Eddy, S. R., 'Profile hidden Markov models', Bioinformatics, 1998",
            "Krogh, A., Brown, M., Mian, I. S., Sjolander, K., and Haussler, D., 'Hidden Markov models in computational biology', Journal of Molecular Biology, 1994",
        ],
        workedExample:
            "Aligning ACGT to ACGT with match +2 and no gaps gives M scores 2, 4, 6, 8, so the final best is 8. Aligning ACGTAC to the same profile matches the first four symbols for 8, then inserts the trailing AC at a cost of -2 and -1, leaving a best of 5.",
    },
};

export default module;
