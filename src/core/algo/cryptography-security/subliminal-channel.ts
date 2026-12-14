/**
 * subliminal-channel.ts - Subliminal Channel in a Schnorr Signature
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A subliminal channel hides a second message inside an ordinary signature.
 * The signer and a receiver who share the private key agree on a rule that
 * turns the hidden message into the signature nonce. The signature still
 * verifies with the public key, so a warden sees nothing unusual, but the
 * receiver can test each candidate hidden message, recompute the nonce, and
 * match it against the published commitment.
 *
 * This uses a small Schnorr signature over the group of order 11 modulo 23
 * so every value is visible by hand.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c + log q) for c candidate messages (modular exponentiation)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells show the public parameters, the signer's values, and the check.
 *   - The candidate being tested is yellow; a match is green.
 *   - The metadata reports the recovered message.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const P = 23;
const G = 2;
const Q = 11;
const PRIVATE_KEY = 6;

/** Number of characters in the toy byte stream. */
function toBytes(text: string): number[] {
    return [...text].map((char) => char.charCodeAt(0) & 0xff);
}

/** 32-bit FNV-1a hash. */
function hash(bytes: number[]): number {
    let acc = 2166136261;
    for (const byte of bytes) {
        acc = Math.imul(acc ^ byte, 16777619) >>> 0;
    }
    return acc >>> 0;
}

/** Square-and-multiply modular exponentiation. */
function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let factor = base % modulus;
    let power = exponent;
    while (power > 0) {
        if (power & 1) {
            result = (result * factor) % modulus;
        }
        factor = (factor * factor) % modulus;
        power >>= 1;
    }
    return result;
}

/** The nonce agreed on by signer and receiver for a hidden message. */
function nonceFor(sharedKey: number, hidden: string): number {
    return (hash([sharedKey, ...toBytes(hidden)]) % (Q - 1)) + 1;
}

interface SignerResult {
    publicKey: number;
    nonce: number;
    commitment: number;
    challenge: number;
    response: number;
    valid: boolean;
    candidates: Array<{ message: string; nonce: number; commitment: number; matches: boolean }>;
    recovered: string;
}

/** Sign, verify, and recover the hidden message from the candidate set. */
function sign(covert: string, message: string, candidates: string[]): SignerResult {
    const publicKey = modPow(G, PRIVATE_KEY, P);
    const nonce = nonceFor(PRIVATE_KEY, covert);
    const commitment = modPow(G, nonce, P);
    const challenge = hash([commitment, ...toBytes(message)]) % Q;
    const response = (nonce + PRIVATE_KEY * challenge) % Q;
    const valid = modPow(G, response, P) === (commitment * modPow(publicKey, challenge, P)) % P;
    const tests = candidates.map((candidate) => {
        const candidateNonce = nonceFor(PRIVATE_KEY, candidate);
        const candidateCommitment = modPow(G, candidateNonce, P);
        return {
            message: candidate,
            nonce: candidateNonce,
            commitment: candidateCommitment,
            matches: candidateCommitment === commitment,
        };
    });
    const recovered = tests.find((test) => test.matches)?.message ?? "?";
    return { publicKey, nonce, commitment, challenge, response, valid, candidates: tests, recovered };
}

/** Build the cell list for one frame. */
function makeCells(entries: Array<[string, string | number]>, active: string): VisualEntity[] {
    const cols = 5;
    return entries.map(([name, value], index) => {
        const state: EntityState = name === active ? "active" : "sorted";
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: `${name}=${value}`,
            value: String(value),
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(index / cols), col: index % cols, name },
        };
    });
}

/** The subliminal channel generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { covert?: string; message?: string; candidates?: string[] } | null) ?? {};
    const covert = String(task.covert ?? "BUY");
    const message = String(task.message ?? "TRANSFER 10");
    const candidates = Array.isArray(task.candidates) && task.candidates.length > 0
        ? task.candidates.map(String)
        : ["BUY", "SELL", "HOLD"];
    const result = sign(covert, message, candidates);
    const base: Array<[string, string | number]> = [
        ["p", P],
        ["g", G],
        ["q", Q],
        ["y", result.publicKey],
    ];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(base, "y"),
        edges: [],
        description: `Publish the group (p=${P}, g=${G}, q=${Q}) and the public key y=${result.publicKey}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { stage: "params", publicKey: result.publicKey },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells([...base, ["x", PRIVATE_KEY], ["covert", covert], ["k", result.nonce]], "k"),
        edges: [],
        description: `Signer picks the covert message "${covert}" and derives k = H(x, covert) mod (q-1) + 1 = ${result.nonce}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { stage: "nonce", nonce: result.nonce, covert },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells([...base, ["k", result.nonce], ["r", result.commitment]], "r"),
        edges: [],
        description: `Commitment r = g^k mod p = ${result.commitment}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { stage: "commitment", commitment: result.commitment },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells([...base, ["r", result.commitment], ["e", result.challenge]], "e"),
        edges: [],
        description: `Challenge e = H(r, "${message}") mod q = ${result.challenge}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { stage: "challenge", challenge: result.challenge },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells([...base, ["e", result.challenge], ["s", result.response]], "s"),
        edges: [],
        description: `Response s = k + x·e mod q = ${result.response}; send the signature (r=${result.commitment}, e=${result.challenge}, s=${result.response}).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { stage: "response", response: result.response },
    };
    step += 1;

    const left = modPow(G, result.response, P);
    const right = (result.commitment * modPow(result.publicKey, result.challenge, P)) % P;
    yield {
        stepNumber: step,
        entities: makeCells([["g^s", left], ["r·y^e", right], ["valid", result.valid ? "yes" : "no"]], "valid"),
        edges: [],
        description: `Verifier checks g^s = r·y^e: ${left} = ${right}, so the signature is ${result.valid ? "valid" : "invalid"}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { stage: "verify", left, right, valid: result.valid },
    };
    step += 1;

    for (const test of result.candidates) {
        yield {
            stepNumber: step,
            entities: makeCells(
                [
                    ["candidate", test.message],
                    ["k'", test.nonce],
                    ["g^k'", test.commitment],
                    ["r", result.commitment],
                    ["match", test.matches ? "yes" : "no"],
                ],
                test.matches ? "match" : "candidate",
            ),
            edges: [],
            description: `Receiver tries "${test.message}": k' = ${test.nonce}, g^k' = ${test.commitment} ${test.matches ? "matches" : "does not match"} r.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { stage: "test", candidate: test.message, candidateNonce: test.nonce, matches: test.matches },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells([["recovered", result.recovered], ["warden sees", "valid signature"]], "recovered"),
        edges: [],
        description: `Done: the receiver recovered the covert message "${result.recovered}" while the warden only saw a valid signature.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { stage: "done", recovered: result.recovered, valid: result.valid },
    };
}

/** The subliminal channel module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A signature already carries randomness in its nonce. If the signer and one receiver share a secret key, they can agree that the nonce is a hash of that key and a hidden message. The signature remains publicly valid, but the receiver can guess the hidden message, recompute the nonce, and compare the resulting commitment with the one in the signature.",
        invariants: [
            "The published signature satisfies the ordinary Schnorr verification equation.",
            "The nonce is a deterministic function of the shared key and the hidden message.",
            "Only a party who knows the shared key can test candidate messages against the commitment.",
        ],
        correctness:
            "The signer computes r = g^k, e = H(r, m), and s = k + x·e mod q, so g^s = g^k·(g^x)^e = r·y^e and the signature verifies. The receiver recomputes k' = H(x, m') for each candidate m' and accepts the one with g^k' = r. Because the nonce was built from the true hidden message, that candidate matches; for any other candidate the hash gives a different nonce and, except with negligible probability in a real group, a different commitment.",
        complexityRationale:
            "Each candidate costs one hash and one modular exponentiation, which takes O(log q) multiplications. Everything else is a constant number of operations, so the total is O(c + log q) time for c candidates and O(1) space.",
        uses: [
            "Covert signaling between parties who share a key",
            "Studying how signatures can leak more than they appear to",
            "Teaching the difference between authenticity and confidentiality",
        ],
        references: [
            "Simmons, The Prisoners' Problem and the Subliminal Channel, 1984",
            "Schnorr, Efficient Signature Generation by Smart Cards, 1991",
        ],
        workedExample:
            "With x = 6, g = 2, and p = 23, the public key is y = 18. Hiding BUY gives k = 6, so r = 2^6 mod 23 = 18. For the message TRANSFER 10 the challenge is e = 2 and the response is s = 6 + 6·2 mod 11 = 7. Both g^s and r·y^e equal 13 mod 23, so the signature verifies. A receiver recomputing the nonce for BUY gets 18, matching r, which identifies the hidden message.",
    },
    id: "subliminal-channel",
    name: "Subliminal Channel (Schnorr)",
    category: "cryptography-security",
    complexity: { time: "O(c + log q)", space: "O(1)" },
    defaultInput: { covert: "BUY", message: "TRANSFER 10", candidates: ["BUY", "SELL", "HOLD"] },
    visualType: "grid",
    run,
    pseudocode: [
        "publish the group (p, g, q) and the public key y ← g^x mod p",
        "signer picks the covert message and derives k ← H(x ‖ covert) mod (q − 1) + 1",
        "compute the commitment r ← g^k mod p",
        "compute the challenge e ← H(r ‖ message) mod q",
        "compute the response s ← k + x·e mod q and send (r, e, s)",
        "verifier checks g^s = r·y^e, so the signature looks ordinary",
        "receiver tests each candidate m: does g^(H(x ‖ m) mod (q − 1) + 1) equal r?",
        "done: report the recovered covert message",
    ],
};

export default module;
