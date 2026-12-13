/** Round-trip through an independent HPACK decoder, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./hpack-header-compression";
import type { VisualFrame } from "@/types";

const STATIC: Array<[string, string]> = [
    [":authority", ""],
    [":method", "GET"],
    [":method", "POST"],
    [":path", "/"],
    [":path", "/index.html"],
    [":scheme", "http"],
    [":scheme", "https"],
    [":status", "200"],
    ["content-type", ""],
    ["cookie", ""],
    ["date", ""],
    ["cache-control", ""],
];

const LIMIT = 128;

interface Entry {
    name: string;
    value: string;
    size: number;
}

/** Decode the token stream back into headers, mirroring the table rules. */
function decode(tokens: string[]): Array<[string, string]> {
    const dynamic: Entry[] = [];
    let size = 0;
    const out: Array<[string, string]> = [];
    const lookup = (index: number): [string, string] => {
        if (index <= STATIC.length) return STATIC[index - 1] ?? ["", ""];
        const entry = dynamic[index - STATIC.length - 1];
        return entry ? [entry.name, entry.value] : ["", ""];
    };
    for (const token of tokens) {
        if (token.startsWith("#")) {
            out.push(lookup(Number(token.slice(1))));
            continue;
        }
        const body = token.slice(1);
        const colon = body.indexOf(":");
        const head = body.slice(0, colon);
        const value = body.slice(colon + 1);
        const name = /^\d+$/.test(head) ? lookup(Number(head))[0] : head;
        out.push([name, value]);
        const entrySize = name.length + value.length + 32;
        dynamic.unshift({ name, value, size: entrySize });
        size += entrySize;
        while (size > LIMIT && dynamic.length > 0) {
            const oldest = dynamic.pop();
            if (!oldest) break;
            size -= oldest.size;
        }
    }
    return out;
}

function roundTrip(headers: Array<[string, string]>): Array<[string, string]> {
    const frames = [...mod.run({ headers })];
    const tokens = (frames[frames.length - 1]?.meta["encoded"] as string[]) ?? [];
    return decode(tokens);
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("HPACK Header Compression", () => {
    it("round-trips the default headers", () => {
        const headers: Array<[string, string]> = [
            ["x-custom", "hello"],
            ["content-type", "text/html"],
            ["x-custom", "hello"],
            ["cache-control", "max-age=3600"],
        ];
        expect(roundTrip(headers)).toEqual(headers);
    });

    it("round-trips repeated and evicting header lists", () => {
        const cases: Array<Array<[string, string]>> = [
            [["date", "Mon, 01 Jan 2024"]],
            [
                ["a", "1"],
                ["b", "2"],
                ["c", "3"],
                ["d", "4"],
                ["e", "5"],
            ],
            [
                ["cookie", "session=abc"],
                ["cookie", "session=abc"],
                ["cookie", "session=xyz"],
                [":path", "/"],
                [":path", "/"],
            ],
            [
                [":method", "GET"],
                [":status", "200"],
                [":method", "GET"],
            ],
        ];
        for (const headers of cases) expect(roundTrip(headers)).toEqual(headers);
    });

    it("falls back to the built-in example for an empty list", () => {
        expect(roundTrip([]).length).toBe(4);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
