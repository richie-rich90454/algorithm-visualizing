/**
 * sumcheck-protocol.ts - The Sumcheck Interactive Proof
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sumcheck proves that a claimed value H equals the sum of a multivariate
 * polynomial g over the Boolean hypercube. The prover and verifier work one
 * variable at a time. In round i the prover sends the univariate polynomial
 * s_i that sums g over every remaining variable, the verifier checks that
 * s_i(0) + s_i(1) equals the previous claim, then picks a random field element
 * r_i and lowers the claim to s_i(r_i). After the last round only one point
 * remains, so the verifier evaluates g(r) directly and compares. A lying
 * prover survives only if its fake polynomial agrees with the truth at a
 * random challenge, which has probability at most degree over field size.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^m * m) to evaluate every hypercube point in this teaching model
 *   Space: O(2^m) for the evaluation table and O(m) for the transcript
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each grid row is one protocol round with columns for s(0), s(1), s(r),
 *     and the claim carried into the next round.
 *   - The active round is CYAN; accepted rounds turn GREEN.
 *   - The final frame shows the direct check g(r) equals the last claim.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One monomial: a coefficient and one exponent per variable. */
export interface Term {
    coef: number;
    exps: number[];
}

/** The default prime field used by the protocol. */
export const PRIME = 101;

const DEFAULT_TERMS: Term[] = [
    { coef: 1, exps: [1, 1, 0] },
    { coef: 2, exps: [0, 1, 2] },
    { coef: 3, exps: [0, 0, 1] },
    { coef: 5, exps: [2, 1, 1] },
];

/** Binary exponentiation modulo a prime. */
export function modPow(base: number, exponent: number, prime = PRIME): number {
    let result = 1;
    let factor = ((base % prime) + prime) % prime;
    let power = exponent;
    while (power > 0) {
        if (power % 2 === 1) {
            result = (result * factor) % prime;
        }
        factor = (factor * factor) % prime;
        power = Math.floor(power / 2);
    }
    return result;
}

/** Evaluate g at a field point. */
export function evaluate(terms: Term[], point: number[], prime = PRIME): number {
    let total = 0;
    for (const term of terms) {
        let value = ((term.coef % prime) + prime) % prime;
        for (let i = 0; i < point.length; i += 1) {
            const exponent = term.exps[i] ?? 0;
            value = (value * modPow(point[i] ?? 0, exponent, prime)) % prime;
        }
        total = (total + value) % prime;
    }
    return total;
}

/** Brute-force sum of g over every point of the Boolean hypercube. */
export function sumOverCube(terms: Term[], variables: number, prime = PRIME): number {
    let total = 0;
    const size = 1 << variables;
    for (let mask = 0; mask < size; mask += 1) {
        const point: number[] = [];
        for (let i = 0; i < variables; i += 1) {
            point.push((mask >> i) & 1);
        }
        total = (total + evaluate(terms, point, prime)) % prime;
    }
    return total;
}

/**
 * The round polynomial s_i evaluated at x, with the earlier challenges fixed
 * in the prefix and the later variables summed over {0, 1}.
 */
export function univariateAt(
    terms: Term[],
    variables: number,
    prefix: number[],
    variable: number,
    x: number,
    prime = PRIME,
): number {
    const remaining = variables - variable - 1;
    let total = 0;
    const size = 1 << remaining;
    for (let mask = 0; mask < size; mask += 1) {
        const point = [...prefix, x];
        for (let i = 0; i < remaining; i += 1) {
            point.push((mask >> i) & 1);
        }
        total = (total + evaluate(terms, point, prime)) % prime;
    }
    return total;
}

/** One round of the protocol as recorded in the transcript. */
export interface SumcheckRound {
    variable: number;
    at0: number;
    at1: number;
    challenge: number;
    atChallenge: number;
    claimBefore: number;
    claimAfter: number;
    check: boolean;
}

/** The full honest transcript of a sumcheck run. */
export interface SumcheckTranscript {
    prime: number;
    variables: number;
    claim: number;
    rounds: SumcheckRound[];
    finalValue: number;
    finalClaim: number;
    accepted: boolean;
}

/** Run the honest prover and verifier for the given challenges. */
export function runSumcheck(
    terms: Term[],
    variables: number,
    challenges: number[],
    prime = PRIME,
): SumcheckTranscript {
    let claim = sumOverCube(terms, variables, prime);
    const rounds: SumcheckRound[] = [];
    const prefix: number[] = [];
    const normalized = challenges.map((value) => ((value % prime) + prime) % prime);
    for (let i = 0; i < variables; i += 1) {
        const at0 = univariateAt(terms, variables, prefix, i, 0, prime);
        const at1 = univariateAt(terms, variables, prefix, i, 1, prime);
        const challenge = normalized[i] ?? 0;
        const atChallenge = univariateAt(terms, variables, prefix, i, challenge, prime);
        const check = (at0 + at1) % prime === claim;
        rounds.push({
            variable: i,
            at0,
            at1,
            challenge,
            atChallenge,
            claimBefore: claim,
            claimAfter: atChallenge,
            check,
        });
        claim = atChallenge;
        prefix.push(challenge);
    }
    const finalValue = evaluate(terms, prefix, prime);
    return {
        prime,
        variables,
        claim: sumOverCube(terms, variables, prime),
        rounds,
        finalValue,
        finalClaim: claim,
        accepted: rounds.every((round) => round.check) && finalValue === claim,
    };
}

interface Row {
    variable: number;
    at0: number;
    at1: number;
    atChallenge: number;
    claim: number;
}

/** Build the five cells of one transcript row. */
function makeCells(rows: Row[], active: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    rows.forEach((row, index) => {
        const values = [row.variable, row.at0, row.at1, row.atChallenge, row.claim];
        values.forEach((value, col) => {
            const state: EntityState = done
                ? "sorted"
                : index === active
                  ? "comparing"
                  : "idle";
            entities.push({
                id: `cell-${index}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index, col, variable: row.variable },
            });
        });
    });
    return entities;
}

/** The sumcheck generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: Term[]; challenges?: number[] } | null) ?? {};
    const terms = Array.isArray(task.terms) && task.terms.length > 0 ? task.terms : DEFAULT_TERMS;
    const variables = terms[0]?.exps.length ?? 3;
    const challenges = Array.isArray(task.challenges) && task.challenges.length >= variables
        ? task.challenges.slice(0, variables)
        : [5, 17, 42];
    const transcript = runSumcheck(terms, variables, challenges);
    const rows: Row[] = [];
    let step = 0;

    const meta = (round: number, done: boolean) => ({
        variables,
        prime: transcript.prime,
        rounds: rows.length,
        round,
        claim: rows[rows.length - 1]?.claim ?? transcript.claim,
        accepted: transcript.accepted,
        done,
    });

    yield {
        stepNumber: step++,
        entities: makeCells(rows, -1, false),
        edges: [],
        description: `Sumcheck over ${variables} variable(s) in the prime field F_${transcript.prime}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(-1, false),
    };

    yield {
        stepNumber: step++,
        entities: makeCells(rows, -1, false),
        edges: [],
        description: `The prover claims the hypercube sum is ${transcript.claim}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(-1, false),
    };

    for (const round of transcript.rounds) {
        yield {
            stepNumber: step++,
            entities: makeCells(rows, -1, false),
            edges: [],
            description: `Round ${round.variable + 1}: reduce over variable x${round.variable + 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(round.variable, false),
        };
        yield {
            stepNumber: step++,
            entities: makeCells(rows, -1, false),
            edges: [],
            description: `The prover sends s(${round.variable}) with s(0) = ${round.at0} and s(1) = ${round.at1}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(round.variable, false),
        };
        yield {
            stepNumber: step++,
            entities: makeCells(rows, -1, false),
            edges: [],
            description: `The verifier checks ${round.at0} + ${round.at1} = ${round.claimBefore}: ${round.check ? "accepted" : "rejected"}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(round.variable, false),
        };
        rows.push({
            variable: round.variable,
            at0: round.at0,
            at1: round.at1,
            atChallenge: round.atChallenge,
            claim: round.claimAfter,
        });
        yield {
            stepNumber: step++,
            entities: makeCells(rows, rows.length - 1, false),
            edges: [],
            description: `Challenge r = ${round.challenge} lowers the claim to ${round.claimAfter}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta(round.variable, false),
        };
    }

    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, true),
        edges: [],
        description: `Direct check g(r) = ${transcript.finalValue} against the final claim ${transcript.finalClaim}: ${transcript.accepted ? "accepted" : "rejected"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(variables, true),
    };
}

/** The sumcheck protocol module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Checking a sum over two to the m points directly is expensive, but the sum is also a low-degree function of any one variable. Sumcheck peels off one variable at a time: the prover reports that partial polynomial, the verifier checks its two endpoints against the running claim, and a random evaluation becomes the next claim. After m rounds the claim is about a single point that the verifier can evaluate itself.",
        invariants: [
            "Before round i the claim equals the sum of g over the fixed prefix and all remaining binary assignments.",
            "The verifier accepts a round only when s(0) + s(1) equals the incoming claim.",
            "The final claim is the prover's value of g at one random point r.",
            "The prover's total claim equals the true hypercube sum.",
        ],
        correctness:
            "For the honest prover, s_i(0) + s_i(1) is exactly the sum over the i-th variable of the partial sum, which equals the incoming claim by induction on the rounds. The challenge evaluation s_i(r_i) is the same partial sum with x_i fixed to r_i, so the invariant continues to hold. After the last variable the partial sum has no remaining assignments and equals g(r), which the verifier checks directly. A cheating prover must send some s_i that differs from the true partial polynomial; the difference is a nonzero univariate of degree at most d, so it vanishes at no more than d of the field elements and the verifier catches the lie except with probability at most d over the field size.",
        complexityRationale:
            "In this teaching implementation each s_i is obtained by evaluating g at every remaining Boolean assignment, and g has O(1) monomials, so a run costs O(m * 2^m) arithmetic operations. The transcript stores m rounds, and the evaluation table needs O(2^m) space.",
        uses: [
            "Reducing general circuit checks to a sequence of low-degree polynomial claims",
            "A core ingredient of GKR, Spartan, and Aurora style proof systems",
            "Verifying aggregation queries over secret-shared data",
        ],
        references: [
            "Lund, Fortnow, Karloff, and Nisan, Algebraic Methods for Interactive Proof Systems, 1990",
            "Thaler, Proofs, Arguments, and Zero-Knowledge, chapter on sumcheck",
            "Goldwasser, Kalai, and Rothblum, Delegating Computation, 2008",
        ],
        workedExample:
            "For g(x1, x2) = x1 x2 over F_7 the hypercube sum is 1. The prover sends s_1(X) = X, since x2 sums to one, and the verifier checks 0 + 1 = 1. A challenge r = 3 makes the new claim 3. The prover sends s_2(X) = 3X, the verifier checks 0 + 3 = 3, and a challenge 5 gives final claim 15 = 1 mod 7. The direct evaluation g(3, 5) = 15 = 1 mod 7 matches, so the proof is accepted. A prover that instead sent s_2(X) = 4X would pass the round check but fail the final check for every challenge except the single root of 4X = 3X.",
    },
    id: "sumcheck-protocol",
    name: "Sumcheck Protocol",
    category: "cryptography-security",
    complexity: { time: "O(m * 2^m)", space: "O(2^m)" },
    defaultInput: {
        terms: DEFAULT_TERMS,
        challenges: [5, 17, 42],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "fix a prime field, a degree bound d, and an m-variable polynomial g",
        "the prover claims H equals the sum of g over all binary inputs",
        "for each variable i from 1 to m",
        "the prover sends the univariate polynomial s_i(X) summing g over the rest",
        "the verifier checks s_i(0) + s_i(1) equals the previous claim",
        "the verifier draws a challenge r_i and sets the claim to s_i(r_i)",
        "done: the verifier checks g(r_1, ..., r_m) equals the final claim",
    ],
};

export default module;
