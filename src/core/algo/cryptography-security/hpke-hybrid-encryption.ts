/**
 * hpke-hybrid-encryption.ts - HPKE-Style Hybrid Public Key Encryption (Toy Core)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hybrid public key encryption combines a key encapsulation mechanism with a
 * key derivation function and an authenticated cipher. The sender generates an
 * ephemeral key pair, computes a Diffie-Hellman shared secret with the
 * recipient's public key, and feeds that secret through the KEM extract step.
 * A key schedule expands the result into an AEAD key, a base nonce, and an
 * exporter secret. The recipient repeats the Diffie-Hellman computation with
 * its private key, rebuilds the same schedule, and opens the ciphertext. The
 * group and hashes here are tiny toys, so the module teaches the composition,
 * not security.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 *   Time:  O(L) for L plaintext words plus fixed key schedule work
 *   Space: O(L) for the ciphertext and tag
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Cells show the public keys, DH secret, KEM secret, AEAD key, nonce, tag.
 *   - The tag check is green when it verifies and red when it fails.
 *   - meta carries both sides' derived values for comparison.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const P = 97;
const G = 5;

/** Modular exponentiation by squaring. */
function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    let e = Math.max(0, Math.trunc(exponent));
    while (e > 0) {
        if (e % 2 === 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

/** A deterministic toy keyed hash. */
function prf(key: number, data: number[]): number {
    let hash = key >>> 0;
    for (const value of data) {
        hash = Math.imul(hash ^ (value >>> 0), 16777619) >>> 0;
    }
    return hash >>> 0;
}

/** HKDF-style extract. */
function extract(salt: number[], ikm: number[]): number {
    return prf(
        salt.reduce((a, b) => (a ^ b) >>> 0, 0),
        ikm,
    );
}

/** HKDF-style expand into a word list. */
function expand(prk: number, info: number[], length: number): number[] {
    const out: number[] = [];
    let previous: number[] = [];
    for (let counter = 1; out.length < length; counter += 1) {
        const block = prf(prk, [...previous, ...info, counter]);
        out.push(block);
        previous = [block];
    }
    return out.slice(0, length);
}

function labelHash(label: string): number {
    let hash = 2166136261;
    for (const code of label) hash = Math.imul(hash ^ code.charCodeAt(0), 16777619) >>> 0;
    return hash;
}

function labeledExtract(label: string, salt: number[], ikm: number[]): number {
    return extract(salt, [labelHash(label), ...ikm]);
}

function labeledExpand(label: string, prk: number, info: number[], length: number): number[] {
    return expand(prk, [labelHash(label), ...info], length);
}

export interface HpkeInput {
    plaintext?: number[];
    info?: number[];
    associated?: number[];
    receiverSecret?: number;
    tamper?: boolean;
}

export interface HpkeResult {
    pkReceiver: number;
    pkEphemeral: number;
    dhSender: number;
    dhReceiver: number;
    kemSecret: number;
    key: number;
    nonce: number;
    exporterSecret: number;
    ciphertext: number[];
    tag: number;
    recovered: number[];
    verified: boolean;
}

/** Run both sides of the HPKE-style exchange. */
export function hpkeRoundTrip(input: HpkeInput = {}): HpkeResult {
    const plaintext = (
        input.plaintext && input.plaintext.length > 0 ? input.plaintext : [11, 22, 33, 44]
    ).map((v) => v & 255);
    const info = (input.info ?? [1, 2]).map((v) => v & 255);
    const associated = (input.associated ?? [7]).map((v) => v & 255);
    const receiverSecret =
        1 + ((((Math.trunc(input.receiverSecret ?? 37) - 1) % (P - 1)) + (P - 1)) % (P - 1));
    const ephemeralSecret = 13;
    const pkReceiver = modPow(G, receiverSecret, P);
    const pkEphemeral = modPow(G, ephemeralSecret, P);

    const dhSender = modPow(pkReceiver, ephemeralSecret, P);
    const dhReceiver = modPow(pkEphemeral, receiverSecret, P);
    const kemContext = [pkEphemeral, pkReceiver];
    const kemSecret = labeledExtract("eae_prk", [], [dhSender, ...kemContext]);

    const pskIdHash = labeledExtract("psk_id_hash", [], []);
    const infoHash = labeledExtract("info_hash", [], info);
    const context = [0, pskIdHash, infoHash];
    const secret = labeledExtract("secret", [kemSecret], []);
    const keyWords = labeledExpand("key", secret, context, 1);
    const nonceWords = labeledExpand("base_nonce", secret, context, 1);
    const exporter = labeledExpand("exp", secret, context, 1);
    const key = keyWords[0]!;
    const nonce = nonceWords[0]!;

    const keystream = expand(key, [nonce, ...associated], plaintext.length);
    const ciphertext = plaintext.map((word, i) => (word ^ keystream[i]!) & 255);
    const delivered = input.tamper
        ? ciphertext.map((word, i) => (i === 0 ? word ^ 1 : word))
        : ciphertext;
    const tag = prf(key ^ nonce, [...associated, ...ciphertext]);

    const recoveredStream = expand(key, [nonce, ...associated], delivered.length);
    const recovered = delivered.map((word, i) => (word ^ recoveredStream[i]!) & 255);
    const checkTag = prf(key ^ nonce, [...associated, ...delivered]);
    const verified = tag === checkTag;

    return {
        pkReceiver,
        pkEphemeral,
        dhSender,
        dhReceiver,
        kemSecret,
        key,
        nonce,
        exporterSecret: exporter[0]!,
        ciphertext: delivered,
        tag,
        recovered,
        verified,
    };
}

function cell(
    row: number,
    col: number,
    label: string,
    value: number | string,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HpkeInput | null) ?? {};
    const result = hpkeRoundTrip(task);
    const base = {
        pkReceiver: result.pkReceiver,
        pkEphemeral: result.pkEphemeral,
        dhSender: result.dhSender,
        dhReceiver: result.dhReceiver,
        kemSecret: result.kemSecret,
        key: result.key,
        nonce: result.nonce,
        exporterSecret: result.exporterSecret,
        ciphertext: result.ciphertext,
        tag: result.tag,
        verified: result.verified ? 1 : 0,
        rows: 3,
        cols: 4,
    };
    let step = 0;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `pkR=${result.pkReceiver}`, result.pkReceiver, "sorted"),
            cell(0, 1, "info", 1, "idle"),
            cell(0, 2, "aad", 7, "idle"),
            cell(0, 3, "plaintext", 4, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: `Recipient public key ${result.pkReceiver}, ${(task.plaintext ?? [11, 22, 33, 44]).length} plaintext word(s), and shared context.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `pkR=${result.pkReceiver}`, result.pkReceiver, "sorted"),
            cell(0, 1, `pkE=${result.pkEphemeral}`, result.pkEphemeral, "active"),
            cell(0, 2, "ephemeral sk", 13, "visited"),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: `The sender generates an ephemeral key pair and publishes ${result.pkEphemeral}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `sender dh=${result.dhSender}`, result.dhSender, "sorted"),
            cell(0, 1, `receiver dh=${result.dhReceiver}`, result.dhReceiver, "sorted"),
            cell(0, 2, "equal", result.dhSender === result.dhReceiver ? 1 : 0, "active"),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: `Both sides compute the same Diffie-Hellman secret ${result.dhSender} in the toy group.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `kem=${result.kemSecret}`, result.kemSecret, "sorted"),
            cell(0, 1, "context", 2, "visited"),
            cell(0, 2, "-", 0, "idle"),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: `The KEM extract step hashes the DH secret with the public key context into ${result.kemSecret}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `key=${result.key}`, result.key, "active"),
            cell(0, 1, `nonce=${result.nonce}`, result.nonce, "active"),
            cell(0, 2, `exporter=${result.exporterSecret}`, result.exporterSecret, "visited"),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: `The key schedule derives AEAD key ${result.key}, base nonce ${result.nonce}, and an exporter secret.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, "ciphertext", result.ciphertext.join(","), "sorted"),
            cell(0, 1, `tag=${result.tag}`, result.tag, "active"),
            cell(0, 2, "-", 0, "idle"),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: `The sender seals the plaintext into ${result.ciphertext.length} ciphertext word(s) with tag ${result.tag}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `receiver dh=${result.dhReceiver}`, result.dhReceiver, "sorted"),
            cell(0, 1, `matches sender`, result.dhReceiver === result.dhSender ? 1 : 0, "active"),
            cell(0, 2, "-", 0, "idle"),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: `The receiver recomputes the DH secret ${result.dhReceiver} from its private key and the ephemeral public key.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `kem=${result.kemSecret}`, result.kemSecret, "sorted"),
            cell(0, 1, `key=${result.key}`, result.key, "sorted"),
            cell(0, 2, `nonce=${result.nonce}`, result.nonce, "sorted"),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description:
            "The receiver repeats the KEM extract and key schedule and gets the same key and nonce.",
        codeLineNumber: 7,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(
                0,
                0,
                "recovered",
                result.recovered.join(","),
                result.verified ? "sorted" : "error",
            ),
            cell(0, 1, `check tag`, result.tag, result.verified ? "sorted" : "error"),
            cell(
                0,
                2,
                result.verified ? "verified" : "rejected",
                result.verified ? 1 : 0,
                result.verified ? "sorted" : "error",
            ),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: result.verified
            ? "The receiver opens the ciphertext and the recomputed tag matches."
            : "The receiver recomputes a different tag and discards the plaintext.",
        codeLineNumber: 8,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            cell(0, 0, `exporter=${result.exporterSecret}`, result.exporterSecret, "sorted"),
            cell(
                0,
                1,
                `verified=${result.verified ? 1 : 0}`,
                result.verified ? 1 : 0,
                result.verified ? "sorted" : "error",
            ),
            cell(0, 2, "-", 0, "idle"),
            cell(0, 3, "-", 0, "idle"),
            cell(1, 0, "-", 0, "idle"),
            cell(1, 1, "-", 0, "idle"),
            cell(1, 2, "-", 0, "idle"),
            cell(1, 3, "-", 0, "idle"),
            cell(2, 0, "-", 0, "idle"),
            cell(2, 1, "-", 0, "idle"),
            cell(2, 2, "-", 0, "idle"),
            cell(2, 3, "-", 0, "idle"),
        ],
        edges: [],
        description: `Done: exporter secret ${result.exporterSecret} and ${result.verified ? "a verified" : "a rejected"} ciphertext.`,
        codeLineNumber: 9,
        layout: "grid",
        meta: { ...base, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Public key operations are slow, so hybrid encryption uses them only to agree on a small shared secret. The sender's ephemeral private key and the recipient's public key produce a secret that only those two can compute. That secret is stretched into a symmetric key and nonce, and a fast authenticated cipher does the actual encryption. The recipient repeats the agreement with its own private key and the sender's ephemeral public key.",
        invariants: [
            "Both sides compute the same Diffie-Hellman value because exponentiation commutes in the toy group.",
            "The KEM secret binds the DH value to both public keys through the context.",
            "The AEAD tag is recomputed over the associated data and the received ciphertext before release.",
        ],
        correctness:
            "Diffie-Hellman agreement holds because (g^a)^b equals (g^b)^a modulo the prime. Identical inputs to the deterministic extract and expand steps therefore produce identical KEM secrets, keys, and nonces on both sides. Sealing xors the plaintext with a keystream derived from the key and nonce, and opening xors the same stream back. The tag check rejects any ciphertext or associated data that changed in transit.",
        complexityRationale:
            "The group exponentiation costs O(log p) multiplications with a fixed small prime, the key schedule hashes a constant number of words, and the cipher touches each plaintext word once. Time and space are linear in the plaintext length, dominated by the ciphertext buffer.",
        uses: [
            "Encrypted messaging and TLS handshake key establishment",
            "Encrypting payloads to a public key without an interactive session",
            "A teaching model for KEM, KDF, and AEAD composition",
        ],
        references: [
            "Barnes, Bhargavan, Lipp, and Wood, Hybrid Public Key Encryption, RFC 9180, 2022",
            "Diffie and Hellman, New Directions in Cryptography, 1976",
        ],
        workedExample:
            "With recipient secret 37 and an ephemeral secret 13 in the toy group, both sides compute the same DH value. Hashing that value with both public keys gives the KEM secret; expanding it with the info string gives one AEAD key and one nonce. The plaintext words are xored with the key stream and tagged, and the recipient reproduces the key stream to recover them.",
    },
    id: "hpke-hybrid-encryption",
    name: "HPKE Hybrid Encryption (Toy Core)",
    category: "cryptography-security",
    complexity: { time: "O(L)", space: "O(L)" },
    defaultInput: {
        plaintext: [11, 22, 33, 44],
        info: [1, 2],
        associated: [7],
        receiverSecret: 37,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the recipient public key, info, associated data, and plaintext",
        "sender generates an ephemeral key pair and shares the public part",
        "both sides compute the Diffie-Hellman shared secret",
        "extract a KEM shared secret from the DH value and the public key context",
        "derive the AEAD key and base nonce from the shared secret and info",
        "seal the plaintext with the AEAD key, nonce, and associated data",
        "receiver recomputes the DH shared secret from its private key",
        "receiver repeats the key schedule",
        "receiver opens the ciphertext and checks the tag",
        "done: report the recovered plaintext and the exporter secret",
    ],
};

export default module;
