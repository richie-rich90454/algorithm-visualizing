/**
 * tls-1-3-key-schedule.ts - TLS 1.3 Key Schedule (toy HKDF)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TLS 1.3 derives every traffic secret through one chain of HKDF extractions
 * and labeled expansions. Two shared secrets (the pre-shared key and the
 * ephemeral Diffie-Hellman result) are folded into an early secret and a
 * handshake secret, the handshake transcript is mixed in with distinct labels
 * for the client and server, and a final extraction produces the master
 * secret from which the application traffic keys are derived.
 *
 * TEACHING MODEL, NOT PRODUCTION SECURITY. The chain of steps is the real
 * TLS 1.3 schedule, but HKDF is built on a small 32-bit FNV-1a hash instead of
 * SHA-256 so every intermediate value fits on screen. The exact steps are
 * computed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) - a fixed number of hashes over fixed-size inputs
 *   Space: O(1) - a fixed number of four-byte secrets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each secret is a cell in a five-column grid, labeled with its hex value.
 *   - The secret being derived is yellow; earlier secrets are green; future
 *     secrets are empty.
 *   - The metadata carries the current secret name and value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const BLOCK = 8;

/** 32-bit FNV-1a stand-in for a cryptographic hash. */
function hash(bytes: number[]): number {
    let acc = 2166136261;
    for (const byte of bytes) {
        acc = Math.imul(acc ^ byte, 16777619) >>> 0;
    }
    return acc >>> 0;
}

function toBytes(text: string): number[] {
    return [...text].map((char) => char.charCodeAt(0) & 0xff);
}

function fromInt(value: number): number[] {
    return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function hex(bytes: number[]): string {
    return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** HMAC built from the toy hash: H((K xor opad) || H((K xor ipad) || m)). */
function hmac(key: number[], message: number[]): number[] {
    const block = new Array<number>(BLOCK).fill(0);
    key.slice(0, BLOCK).forEach((byte, index) => {
        block[index] = byte;
    });
    const ipad = block.map((byte) => byte ^ 0x36);
    const opad = block.map((byte) => byte ^ 0x5c);
    const inner = hash([...ipad, ...message]);
    return fromInt(hash([...opad, ...fromInt(inner)]));
}

/** HKDF-Extract: turn input keying material into a fixed-size pseudorandom key. */
function extract(salt: number[], ikm: number[]): number[] {
    return hmac(salt, ikm);
}

/** HKDF-Expand-Label: mix a label and context into the secret. */
function expandLabel(secret: number[], label: string, context: number[], length = 4): number[] {
    const info = [
        (length >> 8) & 0xff,
        length & 0xff,
        label.length,
        ...toBytes(label),
        context.length,
        ...context,
        1,
    ];
    return hmac(secret, info).slice(0, length);
}

/** Derive-Secret: expand a label over the hash of the transcript. */
function deriveSecret(secret: number[], label: string, messages: string): number[] {
    return expandLabel(secret, label, fromInt(hash(toBytes(messages))));
}

const SECRET_NAMES = [
    "early",
    "derived",
    "handshake",
    "client_hs",
    "server_hs",
    "derived2",
    "master",
    "client_ap",
    "server_ap",
    "finished",
];

/** Grid of secret cells for the current step. */
function makeCells(values: string[], active: number): VisualEntity[] {
    const cols = 5;
    const cells: VisualEntity[] = [];
    for (let index = 0; index < SECRET_NAMES.length; index += 1) {
        const row = Math.floor(index / cols);
        const col = index % cols;
        let state: EntityState = "idle";
        if (index === active) {
            state = "active";
        } else if (index < active) {
            state = "sorted";
        }
        const value = values[index] ?? "";
        cells.push({
            id: `cell-${index}`,
            type: "cell",
            label: value,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, index, name: SECRET_NAMES[index]! },
        });
    }
    return cells;
}

/** The TLS 1.3 key schedule generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { psk?: string; ecdhe?: string; transcript?: string } | null) ?? {};
    const psk = String(task.psk ?? "PSK");
    const ecdhe = String(task.ecdhe ?? "ECDHE");
    const transcript = String(task.transcript ?? "CLIENTHELLO|SERVERHELLO");

    const zero = fromInt(0);
    const secrets: number[][] = [];
    const push = (bytes: number[]): number => {
        secrets.push(bytes);
        return secrets.length - 1;
    };

    const early = push(extract(zero, toBytes(psk)));
    const derived = push(deriveSecret(secrets[early]!, "derived", ""));
    const handshake = push(extract(secrets[derived]!, toBytes(ecdhe)));
    const clientHs = push(deriveSecret(secrets[handshake]!, "c hs traffic", transcript));
    const serverHs = push(deriveSecret(secrets[handshake]!, "s hs traffic", transcript));
    const derived2 = push(deriveSecret(secrets[handshake]!, "derived", ""));
    const master = push(extract(secrets[derived2]!, zero));
    const clientAp = push(deriveSecret(secrets[master]!, "c ap traffic", transcript));
    const serverAp = push(deriveSecret(secrets[master]!, "s ap traffic", transcript));
    const finished = push(expandLabel(secrets[clientHs]!, "finished", [], 4));

    const descriptions = [
        `early_secret ← HKDF-Extract(0, PSK).`,
        `derived ← Derive-Secret(early_secret, "derived", "").`,
        `handshake_secret ← HKDF-Extract(derived, ECDHE) mixes in the key exchange.`,
        `client_hs ← Derive-Secret(handshake_secret, "c hs traffic", transcript).`,
        `server_hs ← Derive-Secret(handshake_secret, "s hs traffic", transcript).`,
        `derived2 ← Derive-Secret(handshake_secret, "derived", "").`,
        `master_secret ← HKDF-Extract(derived2, 0).`,
        `client_ap ← Derive-Secret(master_secret, "c ap traffic", transcript).`,
        `server_ap ← Derive-Secret(master_secret, "s ap traffic", transcript).`,
        `finished_key ← HKDF-Expand-Label(client_hs, "finished", "", 4).`,
        `Done: ten secrets, all derived from one chain.`,
    ];

    for (let step = 0; step < SECRET_NAMES.length; step += 1) {
        const values = SECRET_NAMES.map((_, index) => (index < secrets.length && index <= step ? hex(secrets[index]!) : ""));
        yield {
            stepNumber: step,
            entities: makeCells(values, step),
            edges: [],
            description: descriptions[step]!,
            codeLineNumber: step,
            layout: "grid",
            meta: {
                step,
                name: SECRET_NAMES[step]!,
                secret: hex(secrets[step]!),
                pskLen: toBytes(psk).length,
                ecdheLen: toBytes(ecdhe).length,
                transcriptLen: toBytes(transcript).length,
            },
        };
    }
    yield {
        stepNumber: SECRET_NAMES.length,
        entities: makeCells(secrets.map((secret) => hex(secret)), -1),
        edges: [],
        description: descriptions[SECRET_NAMES.length]!,
        codeLineNumber: SECRET_NAMES.length,
        layout: "grid",
        meta: {
            step: SECRET_NAMES.length,
            name: "done",
            secret: hex(secrets[secrets.length - 1]!),
            handshakeSecrets: [hex(secrets[clientHs]!), hex(secrets[serverHs]!)],
            applicationSecrets: [hex(secrets[clientAp]!), hex(secrets[serverAp]!)],
        },
    };
}

/** The TLS 1.3 key schedule module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "TLS 1.3 does not have one master key; it has a chain of them. Each stage extracts a new secret from the previous one plus new key material, then expands it under a label such as client handshake traffic. Labels keep the client and server directions, and the handshake and application phases, cryptographically separate even though they share the same chain.",
        invariants: [
            "Every traffic secret is derived by HKDF-Expand-Label from a single parent secret.",
            "The handshake transcript is hashed into every traffic secret, binding the keys to the exact messages exchanged.",
            "The client and server secrets use different labels, so they never coincide.",
        ],
        correctness:
            "Both endpoints run the same deterministic chain over the same inputs: the pre-shared key, the ephemeral shared secret, and the transcript. Equal inputs give equal outputs, so client and server agree on every key. An attacker who does not know the Diffie-Hellman result cannot compute the handshake secret, and a changed transcript changes every later secret. This demo uses a 32-bit FNV-1a stand-in hash, so it shows the structure and is not secure.",
        complexityRationale:
            "The schedule performs a constant number of hashes over fixed-size secrets and labels, so time and space are both O(1) in the number of stages.",
        uses: [
            "Deriving keys in TLS 1.3 connections",
            "Separating handshake and application traffic keys",
            "Resuming sessions from a pre-shared key",
        ],
        references: [
            "RFC 8446, The Transport Layer Security (TLS) Protocol Version 1.3, Section 7.1",
            "Krawczyk and Eronen, HKDF: HMAC-based Extract-and-Expand Key Derivation Function, RFC 5869",
        ],
        workedExample:
            "With the PSK and ECDHE strings shown, the early secret is extracted from two zero inputs, the derived secret relabels it, and the handshake secret extracts the ECDHE bytes. The client and server handshake secrets then expand the transcript under different labels, and the master secret is extracted once more before the application secrets are derived.",
    },
    id: "tls-1-3-key-schedule",
    name: "TLS 1.3 Key Schedule (Toy HKDF)",
    category: "cryptography-security",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { psk: "PSK", ecdhe: "ECDHE", transcript: "CLIENTHELLO|SERVERHELLO" },
    visualType: "grid",
    run,
    pseudocode: [
        "early_secret ← HKDF-Extract(0, PSK)",
        "derived ← Derive-Secret(early_secret, \"derived\", \"\")",
        "handshake_secret ← HKDF-Extract(derived, ECDHE)",
        "client_hs ← Derive-Secret(handshake_secret, \"c hs traffic\", transcript)",
        "server_hs ← Derive-Secret(handshake_secret, \"s hs traffic\", transcript)",
        "derived2 ← Derive-Secret(handshake_secret, \"derived\", \"\")",
        "master_secret ← HKDF-Extract(derived2, 0)",
        "client_ap ← Derive-Secret(master_secret, \"c ap traffic\", transcript)",
        "server_ap ← Derive-Secret(master_secret, \"s ap traffic\", transcript)",
        "finished_key ← HKDF-Expand-Label(client_hs, \"finished\", \"\", 4)",
        "done: report the handshake and application traffic secrets",
    ],
};

export default module;
