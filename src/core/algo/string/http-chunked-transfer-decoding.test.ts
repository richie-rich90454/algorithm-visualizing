/** Independent chunked-body decoder, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./http-chunked-transfer-decoding";
import type { VisualFrame } from "@/types";

/** Straightforward reference decoder that throws on malformed framing. */
function oracle(body: string): { decoded: string; chunks: number } {
    let pos = 0;
    let decoded = "";
    let chunks = 0;
    for (;;) {
        const lineEnd = body.indexOf("\r\n", pos);
        if (lineEnd < 0) throw new Error("missing size line");
        const line = body.slice(pos, lineEnd);
        pos = lineEnd + 2;
        const size = Number.parseInt(line.split(";")[0]?.trim() ?? "", 16);
        if (Number.isNaN(size)) throw new Error("bad size");
        if (size === 0) {
            for (;;) {
                const trailerEnd = body.indexOf("\r\n", pos);
                if (trailerEnd < 0) throw new Error("missing trailer end");
                const trailer = body.slice(pos, trailerEnd);
                pos = trailerEnd + 2;
                if (trailer === "") break;
            }
            break;
        }
        if (pos + size + 2 > body.length) throw new Error("truncated chunk");
        decoded += body.slice(pos, pos + size);
        pos += size;
        if (body.slice(pos, pos + 2) !== "\r\n") throw new Error("missing chunk CRLF");
        pos += 2;
        chunks += 1;
    }
    return { decoded, chunks };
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

describe("HTTP Chunked Transfer Decoding", () => {
    const valid = [
        "4\r\nWiki\r\n5\r\npedia\r\nE\r\n in\r\n\r\nchunks.\r\n0\r\n\r\n",
        "1\r\na\r\n0\r\n\r\n",
        "3;foo=bar\r\nabc\r\n0\r\n\r\n",
        "2\r\nhi\r\n0\r\nX-Test: 1\r\n\r\n",
    ];

    for (const body of valid) {
        it(`decodes ${JSON.stringify(body)} like the reference`, () => {
            const list = frames({ body });
            checkShape(list, body === (mod.defaultInput as { body: string }).body);
            const final = list[list.length - 1]?.meta;
            const expected = oracle(body);
            expect(final?.["errorAt"]).toBe(-1);
            expect(final?.["decoded"]).toBe(expected.decoded);
            expect(final?.["chunks"]).toBe(expected.chunks);
            expect(final?.["result"]).toBe("accepted");
        });
    }

    const invalid = ["zz\r\n", "5\r\nab", "4\r\nWikiX\r\n0\r\n\r\n"];

    for (const body of invalid) {
        it(`rejects ${JSON.stringify(body)} without throwing`, () => {
            const list = frames({ body });
            checkShape(list, false);
            const final = list[list.length - 1]?.meta;
            expect(final?.["errorAt"]).toBeGreaterThanOrEqual(0);
            expect(final?.["result"]).toBe("rejected");
        });
    }

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
