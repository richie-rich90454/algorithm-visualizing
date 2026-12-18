/** Spec-derived vectors, frame shape, determinism, and termination for ETF parsing. */
import { describe, expect, it } from "vitest";
import mod from "./erlang-term-format-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        const missing: number[] = [];
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1)
            if (!lines.has(i)) missing.push(i);
        expect(missing).toEqual([]);
    }
}

function parse(bytes: number[]): { term: string; offset: number; frames: VisualFrame[] } {
    const frames = [...mod.run({ bytes })];
    const last = frames[frames.length - 1]?.meta;
    return {
        term: String(last?.["term"] ?? ""),
        offset: Number(last?.["offset"] ?? -1),
        frames,
    };
}

describe("Erlang External Term Format", () => {
    const vectors: Array<{ bytes: number[]; term: string }> = [
        { bytes: [131, 97, 42], term: "42" },
        { bytes: [131, 98, 255, 255, 255, 255], term: "-1" },
        { bytes: [131, 118, 0, 3, 102, 111, 111], term: "foo" },
        {
            bytes: [
                131,
                99,
                ..."1.5".split("").map((c) => c.charCodeAt(0)),
                ...new Array(28).fill(0),
            ],
            term: "1.5",
        },
        { bytes: [131, 107, 0, 2, 104, 105], term: '"hi"' },
        { bytes: [131, 109, 0, 0, 0, 2, 104, 105], term: '<<"hi">>' },
        { bytes: [131, 104, 2, 97, 1, 97, 2], term: "{1,2}" },
        { bytes: [131, 108, 0, 0, 0, 2, 119, 1, 97, 119, 1, 98, 106], term: "[a,b]" },
        { bytes: [131, 116, 0, 0, 0, 1, 119, 1, 120, 97, 10], term: "#{x=>10}" },
        {
            bytes: [131, 108, 0, 0, 0, 1, 97, 1, 97, 2],
            term: "[1|2]",
        },
    ];

    for (const { bytes, term } of vectors) {
        it(`decodes ${JSON.stringify(bytes)} as ${term}`, () => {
            const result = parse(bytes);
            expect(result.term).toBe(term);
            expect(result.offset).toBe(bytes.length);
        });
    }

    it("decodes the default compound term", () => {
        const result = parse((mod.defaultInput as { bytes: number[] }).bytes);
        expect(result.term).toBe('{point,1000000,{1,2},[a,b],<<"hi">>,#{x=>10}}');
        expect(result.offset).toBe(50);
    });

    it("survives truncation without throwing", () => {
        const bytes = (mod.defaultInput as { bytes: number[] }).bytes;
        for (const cut of [1, 4, 10, 25, 49]) {
            const result = parse(bytes.slice(0, cut));
            expect(result.frames.length).toBeGreaterThan(0);
            expect(result.offset).toBeLessThanOrEqual(cut);
        }
    });

    it("survives an unknown tag and a bad version", () => {
        expect(parse([131, 200, 1]).term).toBe("?200");
        expect(parse([1, 2, 3]).frames.length).toBeGreaterThan(0);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps every codeLineNumber inside the pseudocode range on bad input", () => {
        checkFrames([...mod.run({ bytes: [131, 104, 255] })], false);
        checkFrames([...mod.run({ bytes: [] })], false);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
