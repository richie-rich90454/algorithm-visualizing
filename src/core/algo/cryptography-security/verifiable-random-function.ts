/**
 * verifiable-random-function.ts - Verifiable Random Function (Toy Group)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A VRF maps an input to a pseudorandom output together with a proof that the
 * output was computed with a specific secret key. The key holder hashes the
 * input to a group element h, raises it to its secret x to get gamma, and
 * proves in zero knowledge that gamma and the public key Y share the same
 * exponent x. The proof is a Chaum-Pedersen proof of equality of discrete
 * logarithms made non-interactive with Fiat-Shamir. The output is a hash of
 * gamma, so anyone who trusts Y can verify it without learning x.
 *
 * This uses a tiny prime field so the arithmetic is visible on screen; it is a
 * teaching model, not a secure curve.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log p) modular multiplications per exponentiation
 *   Space: O(1) for the proof
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two grid rows: public parameters and secret on top, proof values below.
 *   - The active value is yellow; the verified output is green.
 *   - The metadata reports the output and the verification result.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const P = 23;
const Q = 11;
const G = 2;

/** Modular exponentiation by squaring. */
export function powMod(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let factor = ((base % modulus) + modulus) % modulus;
    let power = Math.max(0, Math.floor(exponent));
    while (power > 0) {
        if (power & 1) result = (result * factor) % modulus;
        factor = (factor * factor) % modulus;
        power >>= 1;
    }
    return result;
}

/** FNV-1a over a string, returned as an unsigned 32-bit integer. */
export function hashString(text: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

function mod(value: number, modulus: number): number {
    return ((value % modulus) + modulus) % modulus;
}

export interface VrfProof {
    h: number;
    gamma: number;
    c: number;
    s: number;
    output: string;
}

/** Prove and compute the VRF output for one input. */
export function vrfProve(alpha: string, secret = 7): VrfProof {
    const x = mod(secret, Q) || 1;
    const h = powMod(G, 1 + (hashString(`alpha:${alpha}`) % (Q - 1)), P);
    const gamma = powMod(h, x, P);
    const k = 1 + (hashString(`nonce:${x}:${h}`) % (Q - 1));
    const commitment = `${G}:${h}:${gamma}:${powMod(G, k, P)}:${powMod(h, k, P)}`;
    const c = hashString(`challenge:${commitment}`) % Q;
    const s = mod(k + c * x, Q);
    const output = hashString(`vrf-output:${gamma}`).toString(16).padStart(8, "0");
    return { h, gamma, c, s, output };
}

/** Verify a proof against the input and the public key. */
export function vrfVerify(alpha: string, publicKey: number, proof: VrfProof): boolean {
    const h = powMod(G, 1 + (hashString(`alpha:${alpha}`) % (Q - 1)), P);
    if (h !== proof.h) return false;
    const c = mod(proof.c, Q);
    const negC = mod(-c, Q);
    const u1 = (powMod(G, proof.s, P) * powMod(publicKey, negC, P)) % P;
    const u2 = (powMod(h, proof.s, P) * powMod(proof.gamma, negC, P)) % P;
    const expected = hashString(`challenge:${G}:${h}:${proof.gamma}:${u1}:${u2}`) % Q;
    return expected === c;
}

interface CellValue {
    label: string;
    value: number | string;
    state: EntityState;
}

/** Two rows of six cells: parameters then proof values. */
function makeCells(cells: CellValue[][]): VisualEntity[] {
    const entities: VisualEntity[] = [];
    cells.forEach((row, rowIndex) => {
        row.forEach((cell, colIndex) => {
            entities.push({
                id: `cell-${rowIndex}-${colIndex}`,
                type: "cell",
                label: cell.label,
                value: cell.value,
                state: cell.state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: rowIndex, col: colIndex },
            });
        });
    });
    return entities;
}

/** The VRF generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { alpha?: string; secret?: number } | null) ?? {};
    const alpha = typeof task.alpha === "string" ? task.alpha : "hello";
    const secret = typeof task.secret === "number" ? task.secret : 7;
    const x = mod(secret, Q) || 1;
    const publicKey = powMod(G, x, P);
    const proof = vrfProve(alpha, secret);
    const verified = vrfVerify(alpha, publicKey, proof);
    const negC = mod(-proof.c, Q);
    const u1 = (powMod(G, proof.s, P) * powMod(publicKey, negC, P)) % P;
    const u2 = (powMod(proof.h, proof.s, P) * powMod(proof.gamma, negC, P)) % P;

    let step = 0;

    const frame = (
        description: string,
        line: number,
        active: number[],
        states: Record<number, EntityState> = {},
    ): VisualFrame => {
        const top: CellValue[] = [
            { label: `p=${P}`, value: P, state: "idle" },
            { label: `g=${G}`, value: G, state: "idle" },
            { label: `q=${Q}`, value: Q, state: "idle" },
            { label: `x=${x}`, value: x, state: "pivot" },
            { label: `Y=${publicKey}`, value: publicKey, state: "idle" },
            { label: `alpha=${alpha}`, value: alpha, state: "idle" },
        ];
        const bottom: CellValue[] = [
            { label: `h=${proof.h}`, value: proof.h, state: "idle" },
            { label: `gamma=${proof.gamma}`, value: proof.gamma, state: "idle" },
            { label: `k=${1 + (hashString(`nonce:${x}:${proof.h}`) % (Q - 1))}`, value: 0, state: "idle" },
            { label: `c=${proof.c}`, value: proof.c, state: "idle" },
            { label: `s=${proof.s}`, value: proof.s, state: "idle" },
            { label: `out=${proof.output}`, value: proof.output, state: "idle" },
        ];
        const rows = [top, bottom];
        for (const index of active) {
            const row = Math.floor(index / 6);
            const col = index % 6;
            const cell = rows[row]?.[col];
            if (cell) cell.state = states[index] ?? "comparing";
        }
        return {
            stepNumber: step++,
            entities: makeCells(rows),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 2,
                cols: 6,
                p: P,
                g: G,
                q: Q,
                publicKey,
                alpha,
                h: proof.h,
                gamma: proof.gamma,
                challenge: proof.c,
                response: proof.s,
                output: proof.output,
                verified,
                u1,
                u2,
            },
        };
    };

    yield frame("Public parameters p, g, q and the secret key x with public key Y = g^x.", 0, [0, 1, 2, 3, 4], { 3: "pivot" });
    yield frame(`Hash the input into a group element h = ${proof.h}.`, 1, [5]);
    yield frame(`Compute gamma = h^x = ${proof.gamma}, the VRF pre-output.`, 2, [6]);
    yield frame("Derive the deterministic nonce k from the secret and h.", 3, [7]);
    yield frame(`Compute the Fiat-Shamir challenge c = ${proof.c} from the commitments.`, 4, [8]);
    yield frame(`Compute the response s = k + c*x mod q = ${proof.s}.`, 5, [9]);
    yield frame(`Derive the pseudorandom output ${proof.output} from gamma.`, 6, [11]);
    yield frame(
        `Recompute the challenge from g^s Y^-c = ${u1} and h^s gamma^-c = ${u2}; it matches: ${verified}.`,
        7,
        [0, 1, 4, 6, 8, 9],
        { 0: "sorted", 1: "sorted", 4: "sorted", 6: "sorted", 8: "sorted", 9: "sorted" },
    );
    yield frame(
        verified ? `Done: output ${proof.output} is verifiable under Y = ${publicKey}.` : "Done: the proof did not verify.",
        8,
        [11],
        { 11: verified ? "sorted" : "error" },
    );
}

const module: AlgorithmModule = {
    id: "verifiable-random-function",
    name: "Verifiable Random Function",
    category: "cryptography-security",
    complexity: { time: "O(log p) per exponentiation", space: "O(1)" },
    defaultInput: { alpha: "hello", secret: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose public parameters p, g, q and secret x, publish Y = g^x",
        "hash the input alpha to a group element h",
        "compute gamma = h^x, the VRF pre-output",
        "derive the nonce k from x and h",
        "compute the challenge c from the commitment values",
        "compute the response s = k + c*x modulo q",
        "derive the pseudorandom output from gamma",
        "verify by recomputing the challenge from g^s Y^-c and h^s gamma^-c",
        "done: report the output and whether the proof verifies",
    ],
    education: {
        intuition:
            "A normal hash is random but anyone can compute it. A VRF is random only to people who know the secret: the holder produces both the output and a short proof, and everyone else can check the proof against the public key without being able to predict the output. The trick is to prove that the same secret exponent links the public key and the output, which is exactly a proof of equality of two discrete logarithms.",
        invariants: [
            "gamma = h^x and Y = g^x always share the same secret exponent x.",
            "The challenge is a hash of every value the verifier will recompute, so it cannot be chosen after the fact.",
            "For a fixed input and secret the proof is identical on every run.",
            "A verifier never needs the secret x, only Y, alpha, and the proof.",
        ],
        correctness:
            "Completeness: if s = k + c*x then g^s Y^-c = g^k and h^s gamma^-c = h^k, so the verifier recomputes the same challenge and accepts. Soundness: a prover who can answer two different challenges c and c' for the same commitment can solve for x = (s - s')/(c - c') modulo q, which is the discrete logarithm, assumed hard. Fiat-Shamir makes the challenge depend on the commitment, so rewinding is the only way to cheat. Uniqueness: gamma is determined by h and x, so the output is a deterministic function of the input and key.",
        complexityRationale:
            "Each exponentiation uses O(log p) modular multiplications by repeated squaring, and the proof holds a constant number of field elements. Hashing is linear in the input length.",
        uses: [
            "Randomized committee and leader selection in proof-of-stake protocols",
            "Key transparency and verifiable lotteries",
            "Preventing denial-of-service by requiring unpredictable but verifiable tickets",
        ],
        references: [
            "Micali, Rabin and Vadhan, Verifiable Random Functions, FOCS 1999",
            "Chaum and Pedersen, Wallet Databases with Observers, CRYPTO 1992",
            "Goldberg et al., Verifiable Random Functions (VRFs), IRTF CFRG draft, 2023",
        ],
        workedExample:
            "With p = 23, g = 2, q = 11, x = 7, the public key is Y = 2^7 mod 23 = 13. For alpha = hello the hash picks h = 4, so gamma = 4^7 mod 23 = 8 and the output is d37f29ff. The prover uses nonce k = 8, gets challenge c = 6, and answers s = 8 + 6·7 mod 11 = 6; the verifier recomputes c from 2^6·13^-6 and 4^6·8^-6 and accepts because both pairs share the exponent 7.",
    },
};

export default module;
