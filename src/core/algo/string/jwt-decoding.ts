/**
 * jwt-decoding.ts - Decoding a JSON Web Token.
 *
 * A JWT is three base64url segments joined by dots: a header, a payload of
 * claims, and a signature. Decoding maps the URL-safe alphabet back to standard
 * base64, decodes the first two segments as UTF-8 JSON, and reads the registered
 * claims. This module only decodes; it does not verify the signature.
 *
 *   Time:  O(n) for n token characters
 *   Space: O(n) for the decoded text
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function base64UrlDecode(segment: string): string {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const bytes: number[] = [];
    let buffer = 0;
    let bits = 0;
    for (const ch of normalized) {
        const value = ALPHABET.indexOf(ch);
        if (value < 0) continue;
        buffer = (buffer << 6) | value;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 0xff);
        }
    }
    return new TextDecoder().decode(new Uint8Array(bytes));
}

function parseJson(text: string): Record<string, unknown> | null {
    try {
        const value: unknown = JSON.parse(text);
        return value !== null && typeof value === "object" && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
}

function segmentStates(token: string, headerEnd: number, payloadEnd: number): VisualEntity[] {
    return makeCharacters(token).map((entity) => {
        const index = Number(entity.metadata["index"]);
        let state: EntityState = "idle";
        if (index < headerEnd) state = "comparing";
        else if (index > headerEnd && index < payloadEnd) state = "highlight";
        else if (index > payloadEnd) state = "visited";
        return { ...entity, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { token?: string } | null) ?? {};
    const fallback = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
    const token = typeof task.token === "string" && task.token.length > 0 ? task.token : fallback;
    const parts = token.split(".");
    const headerSegment = parts[0] ?? "";
    const payloadSegment = parts[1] ?? "";
    const signatureSegment = parts[2] ?? "";
    const headerEnd = headerSegment.length;
    const payloadEnd = headerEnd + 1 + payloadSegment.length;
    const entities = segmentStates(token, headerEnd, payloadEnd);
    let step = 0;

    const frame = (description: string, line: number, meta: Record<string, number | string | boolean>): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { segments: parts.length, headerLength: headerEnd, payloadLength: payloadSegment.length, signatureLength: signatureSegment.length, ...meta },
    });

    yield frame(`Split the token into ${parts.length} segments: header, payload, and signature.`, 0, {});
    step += 1;

    yield frame("Map the URL-safe characters - and _ back to + and / before decoding.", 1, {});
    step += 1;

    const headerText = base64UrlDecode(headerSegment);
    yield frame(`Decoded header text: ${headerText}.`, 2, { headerText });
    step += 1;

    const header = parseJson(headerText);
    yield frame(
        header === null ? "The header is not a JSON object." : `Header parsed: alg = ${String(header["alg"] ?? "none")}, typ = ${String(header["typ"] ?? "none")}.`,
        3,
        { headerValid: header !== null },
    );
    step += 1;

    const payloadText = base64UrlDecode(payloadSegment);
    const payload = parseJson(payloadText);
    yield frame(`Decoded payload text: ${payloadText}.`, 4, { payloadText });
    step += 1;

    const registered = ["iss", "sub", "aud", "exp", "nbf", "iat"];
    const claims = payload === null ? [] : registered.filter((key) => key in payload);
    yield frame(
        claims.length === 0
            ? "No registered claims were found in the payload."
            : `Registered claims present: ${claims.map((key) => `${key}=${JSON.stringify(payload?.[key])}`).join(", ")}.`,
        5,
        { claims: claims.join(",") },
    );
    step += 1;

    yield frame(
        `Done. The signature has ${signatureSegment.length} characters and is left for the verifier.`,
        6,
        { verified: false, headerValid: header !== null, claims: claims.join(",") },
    );
}

const module: AlgorithmModule = {
    id: "jwt-decoding",
    name: "JWT Decoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c" },
    visualType: "text",
    run,
    pseudocode: [
        "split the token on dots into header, payload, and signature",
        "map base64url characters - and _ back to + and /",
        "restore padding and base64-decode the header segment",
        "parse the header JSON to read alg and typ",
        "base64-decode and parse the payload claims",
        "list iss, sub, aud, exp, nbf, and iat when present",
        "leave the signature to the verifier and report the decoded token",
    ],
    education: {
        intuition:
            "A JWT is just three base64url strings separated by dots. The first two decode to JSON: the header says how the token was signed, and the payload carries claims about the subject. Decoding is a reversible text transformation; trusting the result is a separate question that only a signature check can answer.",
        invariants: [
            "Splitting the token on dots yields at most three segments in the order header, payload, signature.",
            "Base64url differs from standard base64 only in two characters and optional padding.",
            "The decoded payload is a JSON object whenever the token was produced correctly.",
        ],
        correctness:
            "The decoder accumulates six bits per base64url character and emits a byte whenever at least eight bits are available, which is exactly the inverse of the base64 grouping. Mapping - to + and _ to / makes the URL-safe alphabet identical to the standard one, and dropping the padding is harmless because the padding carries no data. JSON parsing then recovers the header and claims, so the reported fields are exactly what the token encodes.",
        complexityRationale:
            "Each character is visited once and contributes a constant amount of bit work, so decoding is linear in the token length. The decoded text and the JSON objects use space proportional to the token, and no step looks at a character twice.",
        uses: [
            "Inspecting access tokens during API debugging",
            "Displaying claims in authentication dashboards",
            "Teaching the difference between decoding and verifying",
        ],
        references: [
            "Jones, M., Bradley, J., and Sakimura, N. RFC 7519: JSON Web Token, 2015",
            "Josefsson, S. RFC 4648: The Base16, Base32, and Base64 Data Encodings, 2006",
            "Jones, M., Sakimura, N., and Bradley, J. RFC 7515: JSON Web Signature, 2015",
        ],
        workedExample:
            "The header segment eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 decodes to {\"alg\":\"HS256\",\"typ\":\"JWT\"}. The payload eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ decodes to a JSON object with sub, name, and iat. The third segment is the signature and is not interpreted here.",
    },
};

export default module;
