/** Independent RFC 2047 decoder, frame shape, termination, and determinism for MIME encoded words. */
import { describe, expect, it } from "vitest";
import mod from "./mime-encoded-word-decoding";
import type { VisualFrame } from "@/types";

/** Regex-based oracle: decode each encoded word with Node's Buffer, then merge. */
function oracle(header: string): string {
    const pattern = /=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g;
    const matches = [...header.matchAll(pattern)];
    let out = "";
    let cursor = 0;
    matches.forEach((match, index) => {
        const start = match.index ?? 0;
        const between = header.slice(cursor, start);
        const previous = matches[index - 1];
        out += previous !== undefined && /^\s*$/.test(between) ? "" : between;
        const charset = match[1] ?? "us-ascii";
        const encoding = (match[2] ?? "B").toUpperCase();
        const text = match[3] ?? "";
        let bytes: Uint8Array;
        if (encoding === "B") {
            bytes = Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
        } else {
            const expanded = text
                .replace(/_/g, " ")
                .replace(/=([0-9A-Fa-f]{2})/g, (_whole, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
            bytes = Uint8Array.from(expanded, (char) => char.charCodeAt(0));
        }
        out += new TextDecoder(charset.toLowerCase() === "iso-8859-1" ? "iso-8859-1" : "utf-8").decode(bytes);
        cursor = start + match[0].length;
    });
    return out + header.slice(cursor);
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("MIME Encoded-Word Decoding", () => {
    const cases = [
        "Subject: =?UTF-8?B?SGVsbG8=?= =?UTF-8?B?V29ybGQ=?= and =?ISO-8859-1?Q?caf=E9?=!",
        "=?UTF-8?B?Y2Fmw6k=?=",
        "=?ISO-8859-1?Q?caf=E9?=",
        "From =?UTF-8?Q?Jos=C3=A9?= =?UTF-8?Q?_Silva?=",
        "plain ascii header without encoded words",
        "=?UTF-8?B?SGVsbG8=?=tail",
    ];

    for (const header of cases) {
        it(`decodes ${JSON.stringify(header)} like the regex oracle`, () => {
            const list = frames({ header });
            checkShape(list, header === (mod.defaultInput as { header: string }).header);
            const final = list[list.length - 1]?.meta;
            expect(final?.["errorAt"]).toBe(-1);
            expect(final?.["decoded"]).toBe(oracle(header));
        });
    }

    it("flags a malformed word without throwing", () => {
        const list = frames({ header: "=?UTF-8?B?SGVsbG8" });
        checkShape(list, false);
        const final = list[list.length - 1]?.meta;
        expect(final?.["errorAt"]).toBeGreaterThanOrEqual(0);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
