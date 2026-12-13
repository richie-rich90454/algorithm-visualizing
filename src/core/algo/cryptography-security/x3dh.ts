/**
 * x3dh.ts - Extended Triple Diffie-Hellman Key Agreement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * X3DH lets an initiator start a session with a responder who may be offline.
 * The responder publishes a long-term identity key, a signed prekey, and an
 * optional one-time prekey. The initiator combines four Diffie-Hellman shared
 * values: identity to signed prekey, ephemeral to identity, ephemeral to signed
 * prekey, and ephemeral to one-time prekey. Hashing the concatenation gives a
 * secret that both sides can compute, while the identity keys authenticate the
 * parties and the ephemeral key provides forward secrecy.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log e) modular multiplications per Diffie-Hellman value
 *   Space: O(1) for the four shared values and the derived key
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Six bars show DH1 through DH4 and the two derived secrets.
 *   - The value being computed is yellow.
 *   - Both secret bars turn green when the two sides agree.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Small teaching group: modulus 23 with generator 5. */
const MOD = 23;
const GENERATOR = 5;

const IK_A_PRIVATE = 4;
const EK_A_PRIVATE = 5;
const IK_B_PRIVATE = 6;
const SPK_B_PRIVATE = 3;
const OPK_B_PRIVATE = 7;

/** Fast modular exponentiation. */
function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = base % modulus;
    let e = exponent;
    while (e > 0) {
        if (e % 2 === 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

/** FNV-1a over the decimal form of the shared values, acting as the KDF. */
function kdf(values: number[]): number {
    let hash = 2166136261;
    for (const value of values) {
        for (const ch of String(value)) {
            hash ^= ch.charCodeAt(0);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
    }
    return hash >>> 0;
}

const SLOT_NAMES = ["DH1", "DH2", "DH3", "DH4", "SK_A", "SK_B"];

/** Build the six protocol slots. */
function makeBars(values: number[], known: boolean[], active: number, agree: boolean): VisualEntity[] {
    return SLOT_NAMES.map((name, index) => {
        const isKnown = known[index] ?? false;
        const state: EntityState =
            index === active
                ? "active"
                : index >= 4 && agree
                  ? "sorted"
                  : isKnown
                    ? "visited"
                    : "idle";
        return {
            id: `slot-${index}`,
            type: "bar" as const,
            label: isKnown ? `${name}=${values[index]}` : name,
            value: isKnown ? (values[index] ?? 0) : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { name, known: isKnown },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { includeOneTimePrekey?: boolean } | null) ?? {};
    const includeOpk = task.includeOneTimePrekey !== false;

    const ikAPub = modPow(GENERATOR, IK_A_PRIVATE, MOD);
    const ekAPub = modPow(GENERATOR, EK_A_PRIVATE, MOD);
    const ikBPub = modPow(GENERATOR, IK_B_PRIVATE, MOD);
    const spkBPub = modPow(GENERATOR, SPK_B_PRIVATE, MOD);
    const opkBPub = modPow(GENERATOR, OPK_B_PRIVATE, MOD);

    const values = [0, 0, 0, 0, 0, 0];
    const known = [false, false, false, false, false, false];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(values, known, -1, false),
        edges: [],
        description: `Keys published: Bob's identity, signed prekey, and ${includeOpk ? "one-time prekey" : "no one-time prekey"}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ikAPub, ekAPub, ikBPub, spkBPub, opkBPub, includeOpk },
    };
    step += 1;

    const dh1 = modPow(spkBPub, IK_A_PRIVATE, MOD);
    values[0] = dh1;
    known[0] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 0, false),
        edges: [],
        description: `DH1 = DH(IK_A, SPK_B) = ${dh1} binds Alice's identity to Bob's signed prekey.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { dh1 },
    };
    step += 1;

    const dh2 = modPow(ikBPub, EK_A_PRIVATE, MOD);
    values[1] = dh2;
    known[1] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 1, false),
        edges: [],
        description: `DH2 = DH(EK_A, IK_B) = ${dh2} binds Alice's ephemeral key to Bob's identity.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { dh2 },
    };
    step += 1;

    const dh3 = modPow(spkBPub, EK_A_PRIVATE, MOD);
    values[2] = dh3;
    known[2] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 2, false),
        edges: [],
        description: `DH3 = DH(EK_A, SPK_B) = ${dh3} adds forward secrecy through the ephemeral key.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { dh3 },
    };
    step += 1;

    const dh4 = includeOpk ? modPow(opkBPub, EK_A_PRIVATE, MOD) : 0;
    values[3] = dh4;
    known[3] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 3, false),
        edges: [],
        description: includeOpk
            ? `DH4 = DH(EK_A, OPK_B) = ${dh4} uses the one-time prekey for extra forward secrecy.`
            : "DH4 is omitted because no one-time prekey is available.",
        codeLineNumber: 4,
        layout: "array",
        meta: { dh4, includeOpk },
    };
    step += 1;

    const aliceSecret = kdf(includeOpk ? [dh1, dh2, dh3, dh4] : [dh1, dh2, dh3]);
    values[4] = aliceSecret;
    known[4] = true;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, 4, false),
        edges: [],
        description: `Alice derives the session secret by hashing the shared values: ${aliceSecret}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { secret: aliceSecret },
    };
    step += 1;

    const bobDh1 = modPow(ikAPub, SPK_B_PRIVATE, MOD);
    const bobDh2 = modPow(ekAPub, IK_B_PRIVATE, MOD);
    const bobDh3 = modPow(ekAPub, SPK_B_PRIVATE, MOD);
    const bobDh4 = includeOpk ? modPow(ekAPub, OPK_B_PRIVATE, MOD) : 0;
    const bobSecret = kdf(includeOpk ? [bobDh1, bobDh2, bobDh3, bobDh4] : [bobDh1, bobDh2, bobDh3]);
    values[5] = bobSecret;
    known[5] = true;
    const agree = bobSecret === aliceSecret;
    yield {
        stepNumber: step,
        entities: makeBars(values, known, -1, agree),
        edges: [],
        description: agree
            ? `Bob recomputes the same secret ${bobSecret}; the session is authenticated.`
            : `Secrets differ (${bobSecret}); the handshake must be rejected.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { aliceSecret, bobSecret, agree },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each Diffie-Hellman value mixes one long-term key with one short-lived key. Combining them means an attacker must compromise several keys at once to recover the secret. The identity keys prove who is talking, and the ephemeral key means a later compromise of the long-term keys cannot decrypt old sessions.",
        invariants: [
            "Both sides compute the same value for each DH pair because exponentiation commutes.",
            "The secret depends on every participating key, so changing one changes the output.",
            "Without the one-time prekey the protocol still works, with one fewer DH value.",
        ],
        correctness:
            "For a group with generator g, DH(g^a, b) equals g^(ab) and DH(g^b, a) equals the same value. Applying this to each pair shows Alice and Bob derive identical inputs to the KDF, so identical secrets. The identity keys authenticate because only the holder of the private key can compute the matching shared value.",
        complexityRationale:
            "There are at most four modular exponentiations on each side. Repeated squaring costs O(log e) multiplications, and only a constant number of group elements and shared values are retained.",
        uses: [
            "Asynchronous session setup in the Signal protocol",
            "End-to-end encrypted messaging when the peer is offline",
            "Establishing forward-secret shared keys from published prekeys",
        ],
        references: [
            "Marlinspike and Perrin, The X3DH Key Agreement Protocol, 2016",
            "Diffie and Hellman, New Directions in Cryptography, 1976",
            "Signal, Specifications: X3DH",
        ],
        workedExample:
            "With modulus 23 and generator 5, Alice's identity public key is 4 and Bob's signed prekey is 10. Their DH1 is 10^4 mod 23 = 18, and Bob obtains the same 4^3 mod 23 = 18 from his private signed prekey. Hashing the four such values yields the shared secret.",
    },
    id: "x3dh",
    name: "X3DH Key Agreement",
    category: "cryptography-security",
    complexity: { time: "O(log e) per Diffie-Hellman value", space: "O(1)" },
    defaultInput: { includeOneTimePrekey: true },
    visualType: "array",
    run,
    pseudocode: [
        "publish long-term identity keys and Bob's signed prekey",
        "compute DH1 from Alice's identity key and Bob's signed prekey",
        "compute DH2 from Alice's ephemeral key and Bob's identity key",
        "compute DH3 from Alice's ephemeral key and Bob's signed prekey",
        "compute DH4 from Alice's ephemeral key and Bob's one-time prekey",
        "derive the shared secret by hashing the four results",
        "done: both sides hold the same secret and authenticate the keys",
    ],
};

export default module;
