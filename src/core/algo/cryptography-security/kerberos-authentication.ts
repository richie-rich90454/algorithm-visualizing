/**
 * kerberos-authentication.ts - Kerberos Ticket Exchange (Toy Crypto)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kerberos authenticates a client to services across an untrusted network
 * without sending passwords. The client first obtains a ticket-granting ticket
 * (TGT) from the authentication server, then trades the TGT for a service
 * ticket, and finally presents that ticket plus a fresh authenticator to the
 * service. Every ticket is sealed under a key the client does not know, while
 * the session keys inside are sealed for the client. Timestamps and a replay
 * cache stop an eavesdropper from reusing an authenticator. The sealing here is
 * a toy xor stream, so the module teaches the exchange, not security.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 *   Time:  O(1) messages with O(1) words per message
 *   Space: O(1) ticket and authenticator storage
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Cells show principals, tickets, session keys, timestamps, and verdicts.
 *   - A rejected timestamp or replay is red; an accepted step is green.
 *   - meta carries the sealed tickets and the final verdict.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A small deterministic mixer standing in for a block cipher. */
function mix(a: number, b: number): number {
    let x = (a ^ (b + 0x9e3779b9)) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    return (x ^ (x >>> 16)) >>> 0;
}

/** Expand a key and nonce into a byte keystream. */
function keystream(key: number[], nonce: number, length: number): number[] {
    const out: number[] = [];
    let counter = 0;
    while (out.length < length) {
        let word = mix(nonce, counter);
        for (const part of key) word = mix(word, part);
        out.push(word & 255, (word >>> 8) & 255, (word >>> 16) & 255, (word >>> 24) & 255);
        counter += 1;
    }
    return out.slice(0, length);
}

/** Seal words under a key and nonce with the toy stream. */
export function seal(key: number[], nonce: number, words: number[]): number[] {
    const stream = keystream(key, nonce, words.length);
    return words.map((word, i) => (word ^ stream[i]!) >>> 0);
}

/** Opening is the same xor stream applied a second time. */
export function open(key: number[], nonce: number, sealed: number[]): number[] {
    return seal(key, nonce, sealed);
}

/** Long-term keys of the three servers in this toy realm. */
export const KERBEROS_KEYS = {
    client: [101, 103, 107],
    tgs: [211, 223, 227],
    service: [307, 311, 313],
} as const;

export interface KerberosInput {
    clientClockSkew?: number;
    lifetime?: number;
    replay?: boolean;
}

export interface KerberosResult {
    tgt: number[];
    asReply: number[];
    tgsSessionKey: number;
    serviceTicket: number[];
    tgsReply: number[];
    serviceSessionKey: number;
    tgsFresh: boolean;
    serviceFresh: boolean;
    serviceReplay: boolean;
    ticketKeyMatch: boolean;
    authenticated: boolean;
}

/** Run the three-leg exchange and return every ticket and verdict. */
export function kerberosExchange(input: KerberosInput = {}): KerberosResult {
    const skew = Math.trunc(input.clientClockSkew ?? 0);
    const lifetime = Math.max(1, Math.trunc(input.lifetime ?? 300));
    const replay = input.replay === true;
    const clientKey = [...KERBEROS_KEYS.client];
    const tgsKey = [...KERBEROS_KEYS.tgs];
    const serviceKey = [...KERBEROS_KEYS.service];
    const client = 10;
    const tgs = 20;
    const service = 30;
    const now = 1000;
    const nonce = 7;

    const tgsSessionKey = mix(clientKey[0]!, clientKey[2]!);
    const tgt = seal(tgsKey, 1, [client, tgs, tgsSessionKey, now, lifetime]);
    const asReply = seal(clientKey, 2, [tgsSessionKey, tgs, lifetime, nonce]);

    const openedAs = open(clientKey, 2, asReply);
    const clientTgsKey = openedAs[0]!;
    const authenticator1 = seal([clientTgsKey], 3, [client, now + skew]);
    const openedAuth1 = open([clientTgsKey], 3, authenticator1);
    const openedTgt = open(tgsKey, 1, tgt);
    const tgsFresh = Math.abs(openedAuth1[1]! - now) <= 60 && now <= openedTgt[3]! + openedTgt[4]!;

    const serviceSessionKey = mix(clientTgsKey, 11);
    const serviceTicket = seal(serviceKey, 4, [client, service, serviceSessionKey, now, lifetime]);
    const tgsReply = seal([clientTgsKey], 5, [serviceSessionKey, service, lifetime, nonce]);

    const openedTgs = open([clientTgsKey], 5, tgsReply);
    const clientServiceKey = openedTgs[0]!;
    const authenticator2 = seal([clientServiceKey], 6, [client, now + skew]);
    const openedAuth2 = open([clientServiceKey], 6, authenticator2);
    const openedTicket = open(serviceKey, 4, serviceTicket);
    const seenBefore = replay;
    const serviceFresh = Math.abs(openedAuth2[1]! - now) <= 60;
    const serviceReplay = seenBefore;
    const ticketKeyMatch = openedTicket[2] === clientServiceKey;
    const authenticated = tgsFresh && serviceFresh && !serviceReplay && ticketKeyMatch;

    return {
        tgt,
        asReply,
        tgsSessionKey,
        serviceTicket,
        tgsReply,
        serviceSessionKey,
        tgsFresh,
        serviceFresh,
        serviceReplay,
        ticketKeyMatch,
        authenticated,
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

function rowCells(
    row: number,
    entries: Array<[string, number | string, EntityState]>,
): VisualEntity[] {
    return entries.map(([label, value, state], col) => cell(row, col, label, value, state));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KerberosInput | null) ?? {};
    const skew = Math.trunc(task.clientClockSkew ?? 0);
    const lifetime = Math.max(1, Math.trunc(task.lifetime ?? 300));
    const replay = task.replay === true;
    const result = kerberosExchange({ clientClockSkew: skew, lifetime, replay });
    const verdict = result.authenticated ? "authenticated" : "rejected";
    const base = {
        skew,
        lifetime,
        replay,
        tgt: result.tgt,
        asReply: result.asReply,
        serviceTicket: result.serviceTicket,
        tgsReply: result.tgsReply,
        tgsSessionKey: result.tgsSessionKey,
        serviceSessionKey: result.serviceSessionKey,
        tgsFresh: result.tgsFresh ? 1 : 0,
        serviceFresh: result.serviceFresh ? 1 : 0,
        serviceReplay: result.serviceReplay ? 1 : 0,
        ticketKeyMatch: result.ticketKeyMatch ? 1 : 0,
        verdict,
        rows: 4,
        cols: 6,
    };
    let step = 0;

    yield {
        stepNumber: step,
        entities: rowCells(0, [
            ["client", 10, "idle"],
            ["AS", 1, "idle"],
            ["TGS", 2, "idle"],
            ["service", 30, "idle"],
            ["skew", skew, skew === 0 ? "idle" : "error"],
            ["lifetime", lifetime, "idle"],
        ]),
        edges: [],
        description: `Kerberos realm with client clock skew ${skew} and ticket lifetime ${lifetime}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(1, [
            ["TGT", result.tgt.join(","), "sorted"],
            ["TGS session key", result.tgsSessionKey, "active"],
            ["sealed for client", result.asReply.join(","), "visited"],
            ["", "", "idle"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description:
            "The authentication server seals the TGT under the TGS key and the TGS session key under the client key.",
        codeLineNumber: 1,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(1, [
            ["TGT", result.tgt.join(","), "sorted"],
            ["TGS session key", result.tgsSessionKey, "active"],
            ["client opened", result.tgsSessionKey, "sorted"],
            ["", "", "idle"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description: `The client opens the AS reply and recovers TGS session key ${result.tgsSessionKey}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(2, [
            ["TGT", result.tgt.join(","), "sorted"],
            ["authenticator 1", `t=${1000 + skew}`, "comparing"],
            ["", "", "idle"],
            ["", "", "idle"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description:
            "The client sends the TGT with an authenticator sealed under the TGS session key.",
        codeLineNumber: 3,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(2, [
            ["authenticator clock", 1000 + skew, "comparing"],
            ["TGS clock", 1000, Math.abs(skew) <= 60 ? "sorted" : "error"],
            [
                "within skew",
                Math.abs(skew) <= 60 ? 1 : 0,
                Math.abs(skew) <= 60 ? "sorted" : "error",
            ],
            ["ticket valid", result.tgsFresh ? 1 : 0, result.tgsFresh ? "sorted" : "error"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description: result.tgsFresh
            ? "The TGS accepts the authenticator: the timestamp is fresh and the ticket has not expired."
            : "The TGS rejects the authenticator: the timestamp is outside the allowed skew or the ticket expired.",
        codeLineNumber: 4,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(3, [
            ["service ticket", result.serviceTicket.join(","), "sorted"],
            ["service session key", result.serviceSessionKey, "active"],
            ["sealed for client", result.tgsReply.join(","), "visited"],
            ["", "", "idle"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description:
            "The TGS seals the service ticket under the service key and the service session key under the TGS session key.",
        codeLineNumber: 5,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(3, [
            ["service ticket", result.serviceTicket.join(","), "sorted"],
            ["service session key", result.serviceSessionKey, "active"],
            ["client opened", result.serviceSessionKey, "sorted"],
            ["", "", "idle"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description: `The client opens the TGS reply and recovers service session key ${result.serviceSessionKey}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(4, [
            ["service ticket", result.serviceTicket.join(","), "sorted"],
            ["authenticator 2", `t=${1000 + skew}`, "comparing"],
            ["", "", "idle"],
            ["", "", "idle"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description:
            "The client presents the service ticket with an authenticator sealed under the service session key.",
        codeLineNumber: 7,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(4, [
            ["within skew", result.serviceFresh ? 1 : 0, result.serviceFresh ? "sorted" : "error"],
            [
                "replay cache hit",
                result.serviceReplay ? 1 : 0,
                result.serviceReplay ? "error" : "sorted",
            ],
            [
                "ticket key match",
                result.ticketKeyMatch ? 1 : 0,
                result.ticketKeyMatch ? "sorted" : "error",
            ],
            ["accept", result.authenticated ? 1 : 0, result.authenticated ? "sorted" : "error"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description: result.authenticated
            ? "The service accepts the authenticator: the timestamp is fresh and it has not been seen before."
            : "The service rejects the request because the timestamp is stale or the authenticator was replayed.",
        codeLineNumber: 8,
        layout: "grid",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: rowCells(4, [
            ["client", 10, result.authenticated ? "sorted" : "error"],
            ["service", 30, result.authenticated ? "sorted" : "error"],
            ["verdict", verdict, result.authenticated ? "sorted" : "error"],
            ["tickets issued", 2, "visited"],
            ["", "", "idle"],
            ["", "", "idle"],
        ]),
        edges: [],
        description: `Exchange finished: ${verdict} after the TGT and service ticket path.`,
        codeLineNumber: 9,
        layout: "grid",
        meta: { ...base, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Kerberos replaces a password sent to every service with short-lived tickets. A central authentication server vouches for who you are and hands you a ticket-granting ticket; you trade that for a service ticket; the service trusts the ticket because only the service key could have sealed it. Session keys sealed inside the tickets let each pair talk privately, and timestamps plus a replay cache stop old messages from being reused.",
        invariants: [
            "The client can open only the parts of each reply sealed under a key it already holds.",
            "Every ticket is sealed under the long-term key of the server that will consume it.",
            "A service accepts an authenticator only if its timestamp is within the allowed skew and it has not been seen before.",
        ],
        correctness:
            "Each leg follows the same pattern: the server seals a ticket under its own key and a session key under a key the requester already shares with the server. Because the toy stream is its own inverse, the requester opens exactly the words that were sealed. The service accepts only when its own key opens the ticket, the session key inside matches the one used for the authenticator, the timestamp is fresh, and the replay cache is empty, so a copied authenticator cannot authenticate twice.",
        complexityRationale:
            "The exchange sends a constant number of messages, each with a constant number of words, and every seal or open touches each word once. Time and space are therefore constant in the security parameter of this toy model; a real deployment scales with key and ticket sizes.",
        uses: [
            "Single sign-on inside enterprise networks and Active Directory",
            "Mutual authentication between services without sending passwords",
            "A teaching model for ticket-based authentication protocols",
        ],
        references: [
            "Neuman and Ts'o, Kerberos: An Authentication Service for Computer Networks, 1994",
            "RFC 4120, The Kerberos Network Authentication Service (V5), 2005",
        ],
        workedExample:
            "The client key seals a reply containing the TGS session key. The client opens it, uses that key to seal an authenticator carrying the current time, and the TGS checks the time against its clock and the TGT lifetime. The TGS then returns a service ticket and a service session key, and the service repeats the timestamp and replay checks with the second authenticator.",
    },
    id: "kerberos-authentication",
    name: "Kerberos Ticket Exchange (Toy Crypto)",
    category: "cryptography-security",
    complexity: { time: "O(1) messages", space: "O(1)" },
    defaultInput: { clientClockSkew: 0, lifetime: 300, replay: false },
    visualType: "grid",
    run,
    pseudocode: [
        "read the client clock skew, ticket lifetime, and replay flag",
        "AS issues a TGT sealed under the TGS key and a TGS session key sealed under the client key",
        "client opens the AS reply with its long-term key",
        "client sends the TGT with an authenticator sealed under the TGS session key",
        "TGS checks the authenticator timestamp against its clock and the ticket lifetime",
        "TGS issues a service ticket sealed under the service key and a service session key for the client",
        "client opens the TGS reply with the TGS session key",
        "client sends the service ticket with an authenticator sealed under the service session key",
        "service checks the timestamp and the replay cache before accepting",
        "done: report the authenticated principal and the verdict",
    ],
};

export default module;
