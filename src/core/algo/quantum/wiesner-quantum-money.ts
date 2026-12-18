/**
 * wiesner-quantum-money.ts - Wiesner's Quantum Money
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The bank picks a serial number and, for each bit, a random basis. It encodes
 * bit b in the rectilinear basis as |b> and in the diagonal basis as |+> or |-.
 * The holder sees the qubits but not the bases, so measuring them disturbs the
 * states. To verify, the bank measures every returned qubit in the original
 * basis and accepts only when all outcomes equal the serial bits. A forger who
 * measures in a wrong basis gets the right answer half the time per disturbed
 * qubit, so the acceptance probability falls exponentially with the length.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) measurements for an n-bit bill
 *   Space: O(n) for the serial number, bases, and outcomes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Columns are qubits; rows are serial bits, bank bases, forger bases,
 *     forger outcomes, and bank verification results.
 *   - A mismatched verification cell turns red.
 *   - meta reports genuine and forged acceptance plus the theoretical forgery
 *     probability for this bill.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Basis = "Z" | "X";

/** Small deterministic PRNG so every frame is reproducible from the seed. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function makeCells(
    serial: number[],
    bases: Basis[],
    guesses: Basis[],
    outcomes: number[],
    verified: number[],
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const push = (
        col: number,
        row: number,
        label: string,
        value: number | string,
        state: EntityState,
        role: string,
    ): void => {
        cells.push({
            id: `cell-${row}-${col}`,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, role },
        });
    };
    serial.forEach((bit, col) => {
        push(col, 0, String(bit), bit, "idle", "serial");
        push(col, 1, bases[col] ?? "Z", bases[col] ?? "Z", "visited", "bank-basis");
        push(
            col,
            2,
            guesses[col] ?? "-",
            guesses[col] ?? "-",
            guesses[col] === bases[col] ? "sorted" : "comparing",
            "guess-basis",
        );
        push(
            col,
            3,
            outcomes[col] === undefined ? "-" : String(outcomes[col]),
            outcomes[col] ?? -1,
            "idle",
            "forger-outcome",
        );
        push(
            col,
            4,
            verified[col] === undefined ? "-" : verified[col] === serial[col] ? "ok" : "bad",
            verified[col] ?? -1,
            verified[col] === undefined
                ? "idle"
                : verified[col] === serial[col]
                  ? "sorted"
                  : "error",
            "verify",
        );
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            bits?: number;
            seed?: number;
            counterfeit?: boolean;
            measureBasis?: string;
        } | null) ?? {};
    const bits =
        typeof task.bits === "number" && Number.isFinite(task.bits)
            ? Math.max(2, Math.min(12, Math.floor(task.bits)))
            : 8;
    const seed =
        typeof task.seed === "number" && Number.isFinite(task.seed)
            ? Math.floor(task.seed) >>> 0
            : 12345;
    const counterfeit = task.counterfeit !== false;
    const strategy =
        task.measureBasis === "X" || task.measureBasis === "random" ? task.measureBasis : "Z";
    const rng = mulberry32(seed);

    const serial = Array.from({ length: bits }, () => (rng() < 0.5 ? 0 : 1));
    const bases: Basis[] = Array.from({ length: bits }, () => (rng() < 0.5 ? "Z" : "X"));
    const guesses: Basis[] = bases.map((_, index) => {
        if (strategy === "random") return rng() < 0.5 ? "Z" : "X";
        return strategy;
    });
    const outcomes: number[] = bases.map((basis, index) => {
        if (!counterfeit) return serial[index]!;
        return guesses[index] === basis ? serial[index]! : rng() < 0.5 ? 0 : 1;
    });
    const verified: number[] = bases.map((basis, index) => {
        if (!counterfeit) return serial[index]!;
        return guesses[index] === basis ? outcomes[index]! : rng() < 0.5 ? 0 : 1;
    });
    const forgedAccepted = counterfeit && verified.every((value, index) => value === serial[index]);
    const genuineAccepted = true;
    const theoretical = counterfeit
        ? bases.reduce(
              (probability, basis, index) =>
                  guesses[index] !== basis ? probability * 0.5 : probability,
              1,
          )
        : 0;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        shownGuesses: Basis[],
        shownOutcomes: number[],
        shownVerified: number[],
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(serial, bases, shownGuesses, shownOutcomes, shownVerified),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: 5,
            cols: bits,
            bits,
            seed,
            serial: [...serial],
            bases: [...bases],
            guesses: [...shownGuesses],
            outcomes: [...shownOutcomes],
            verified: [...shownVerified],
            genuineAccepted,
            forgedAccepted,
            theoretical,
            counterfeit,
            ...extra,
        },
    });

    yield snap(
        `Bank picks serial ${serial.join("")} and a random basis for each of its ${bits} bit(s).`,
        0,
        [],
        [],
        [],
    );
    yield snap(
        `Prepare qubit j in basis ${bases.join("")} with the matching serial bit.`,
        1,
        [],
        [],
        [],
    );
    yield snap(
        counterfeit
            ? `Hand the ${bits} qubit(s) and the serial number to the holder; the bases stay secret.`
            : `Hand the ${bits} genuine qubit(s) and the serial number to the holder.`,
        2,
        [],
        [],
        [],
    );

    if (counterfeit) {
        yield snap(
            `Forger measures every qubit in basis ${strategy}, without knowing the bank's bases.`,
            3,
            guesses,
            outcomes,
            [],
        );
        yield snap(
            `Forger re-prepares each qubit in the measured basis from the outcome.`,
            4,
            guesses,
            outcomes,
            [],
        );
    } else {
        yield snap(`No forgery is attempted; the qubits are returned unchanged.`, 4, [], [], []);
    }

    yield snap(
        `Bank measures each returned qubit in its original basis ${bases.join("")}.`,
        5,
        counterfeit ? guesses : [],
        outcomes,
        verified,
    );
    const mismatches = verified.filter((value, index) => value !== serial[index]).length;
    yield snap(
        mismatches === 0
            ? `Every outcome matches the serial number; the bill is accepted.`
            : `${mismatches} outcome(s) differ from the serial number; the bill is rejected.`,
        6,
        counterfeit ? guesses : [],
        outcomes,
        verified,
        { mismatches },
    );
    if (counterfeit && mismatches > 0) {
        yield snap(
            `A wrong measurement basis leaves the qubit disturbed, so the forgery fails with probability ${theoretical.toFixed(4)}.`,
            7,
            guesses,
            outcomes,
            verified,
        );
    }
    yield snap(
        `Done: genuine acceptance ${genuineAccepted}, forged acceptance ${forgedAccepted}, theoretical forgery chance ${theoretical.toFixed(4)}.`,
        8,
        counterfeit ? guesses : [],
        outcomes,
        verified,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A banknote is a serial number carried by qubits, each encoded in a secret random basis. The serial number is public, but the bases act as a secret key. Measuring a qubit without the basis disturbs it, and re-preparing it cannot restore the original state. The bank only has to check the serial bits in the original bases to detect the disturbance.",
        invariants: [
            "A qubit prepared in the bank's basis and measured in that basis returns the serial bit with certainty.",
            "Measuring in the wrong basis gives each outcome with probability one half.",
            "The theoretical forgery probability is one half to the number of wrongly guessed bases.",
        ],
        correctness:
            "For a qubit in basis B with bit b, measuring in B returns b deterministically, while measuring in the other basis returns a uniformly random bit and projects the state onto that other basis. Re-preparing from the outcome therefore cannot recover the original state unless the guess was right. The bank accepts only if all n outcomes match, so a forger with g wrong guesses succeeds with probability 2^-g, and the genuine holder always succeeds.",
        complexityRationale:
            "The bank prepares and later measures each of n qubits once, and the forger does the same, so the work is O(n). The serial number, both basis strings, and the outcome arrays each take O(n) space.",
        uses: [
            "The first quantum cryptographic protocol, by Wiesner",
            "Teaching no-cloning and measurement disturbance",
            "Building blocks for quantum authentication and tokens",
        ],
        references: [
            "Wiesner, Conjugate Coding, SIGACT News, 1983",
            "Bennett, Brassard, Breidbart and Wiesner, Quantum Cryptography, or Unforgeable Subway Tokens, CRYPTO 1982",
        ],
        workedExample:
            "Suppose the bank encodes serial bit 1 in the diagonal basis as |->. A forger measuring in the rectilinear basis gets 0 or 1 with equal probability. If the outcome is 0, the forger re-prepares |0>, and the bank's diagonal measurement then returns 0 or 1 with equal probability. Only a correct basis guess preserves the bit for certain.",
    },
    id: "wiesner-quantum-money",
    name: "Wiesner Quantum Money",
    category: "quantum",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bits: 8, seed: 12345, counterfeit: true, measureBasis: "Z" },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a random serial number and a random basis for each of its bits",
        "for each bit, prepare the matching qubit state in that basis",
        "hand the qubits and the serial number to the holder",
        "a counterfeiter measures each qubit without knowing the basis",
        "the counterfeiter re-prepares a qubit from the measured outcome",
        "the bank measures each returned qubit in the original basis",
        "accept the bill only if every outcome matches the serial number",
        "a wrong basis leaves the qubit disturbed, so forgery fails with high probability",
        "done: report genuine acceptance and forgery acceptance",
    ],
};

export default module;
