import { describe, expect, it } from "vitest";
import mod from "./messagepack-decoding";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function decode(bytes: number[]): unknown {
    const list = frames({ bytes });
    return list[list.length - 1]?.meta["value"];
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("MessagePack Decoding", () => {
    it("decodes scalars, strings, containers, and floats", () => {
        const cases: Array<[number[], unknown]> = [
            [[0x2a], 42],
            [[0xfe], -2],
            [[0xa2, 0x68, 0x69], "hi"],
            [
                [0x93, 0x01, 0x02, 0x03],
                [1, 2, 3],
            ],
            [[0x82, 0xa1, 0x61, 0x01, 0xa1, 0x62, 0x92, 0xc3, 0xfe], { a: 1, b: [true, -2] }],
            [[0xcc, 0x01], 1],
            [[0xcd, 0x01, 0x00], 256],
            [[0xce, 0x00, 0x01, 0x00, 0x00], 65536],
            [[0xcf, 0, 0, 0, 0, 0, 0, 0, 0x02], 2],
            [[0xd0, 0xff], -1],
            [[0xd1, 0xff, 0xfe], -2],
            [[0xd3, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xfe], -2],
            [[0xd9, 0x03, 0x66, 0x6f, 0x6f], "foo"],
            [[0xda, 0x00, 0x02, 0x68, 0x69], "hi"],
            [[0xc0], null],
            [[0xc2], false],
            [[0xc3], true],
            [[0xca, 0x3f, 0x80, 0x00, 0x00], 1],
            [[0xcb, 0x3f, 0xf0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], 1],
            [
                [0xdc, 0x00, 0x02, 0xc3, 0xc2],
                [true, false],
            ],
            [[0xde, 0x00, 0x01, 0xa1, 0x6b, 0x2a], { k: 42 }],
        ];
        for (const [bytes, expected] of cases) {
            expect(decode(bytes)).toEqual(expected);
        }
        checkShape(frames(mod.defaultInput));
    });

    it("keeps binary payloads as byte arrays", () => {
        expect(decode([0xc4, 0x03, 0x01, 0x02, 0x03])).toEqual([1, 2, 3]);
    });

    it("survives truncated floats and oversized container headers", () => {
        const inputs = [
            [0xca, 0x3f],
            [0xcb, 0x3f, 0xf0],
            [0xdd, 0xff, 0xff, 0xff, 0xff],
            [0xdb, 0xff, 0xff, 0xff, 0xff],
            Array(300).fill(0x91),
        ];
        for (const bytes of inputs) {
            expect(() => frames({ bytes }), JSON.stringify(bytes.slice(0, 8))).not.toThrow();
        }
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
