/** Independent CBOR oracle, frame shape, line coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./cbor-decoding";
import type { MetaValue, VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function bytesOf(hex: string): number[] {
    const clean = hex.replace(/\s+/g, "");
    const out: number[] = [];
    for (let i = 0; i < clean.length; i += 2) out.push(Number.parseInt(clean.slice(i, i + 2), 16));
    return out;
}

function oracle(hex: string): MetaValue {
    const bytes = bytesOf(hex);
    let position = 0;
    const read = (): MetaValue => {
        const initial = bytes[position] ?? 0;
        position += 1;
        const major = initial >> 5;
        let argument = initial & 0x1f;
        if (argument === 24) {
            argument = bytes[position] ?? 0;
            position += 1;
        } else if (argument === 25) {
            argument = ((bytes[position] ?? 0) << 8) | (bytes[position + 1] ?? 0);
            position += 2;
        } else if (argument === 26) {
            argument = 0;
            for (let i = 0; i < 4; i += 1) argument = argument * 256 + (bytes[position + i] ?? 0);
            position += 4;
        } else if (argument === 27) {
            argument = 0;
            for (let i = 0; i < 8; i += 1) argument = argument * 256 + (bytes[position + i] ?? 0);
            position += 8;
        }
        if (major === 0) return argument;
        if (major === 1) return -1 - argument;
        if (major === 2) {
            const value = bytes
                .slice(position, position + argument)
                .map((byte) => byte.toString(16).padStart(2, "0"))
                .join(" ");
            position += argument;
            return value;
        }
        if (major === 3) {
            const value = new TextDecoder("utf-8").decode(
                new Uint8Array(bytes.slice(position, position + argument)),
            );
            position += argument;
            return value;
        }
        if (major === 4) {
            const items: MetaValue[] = [];
            for (let i = 0; i < argument; i += 1) items.push(read());
            return items;
        }
        if (major === 5) {
            const map: Record<string, MetaValue> = {};
            for (let i = 0; i < argument; i += 1) {
                const key = read();
                map[String(key)] = read();
            }
            return map;
        }
        if (major === 6) return { tag: argument, value: read() };
        return argument === 20
            ? false
            : argument === 21
              ? true
              : argument === 22
                ? null
                : `simple-${argument}`;
    };
    return read();
}

describe("CBOR Decoding", () => {
    const cases = [
        "83 01 61 61 f5",
        "01",
        "20",
        "61 62",
        "82 01 f5",
        "a2 61 61 01 61 62 f5",
        "c1 01",
        "43 01 02 03",
        "66 68 c3 a9 6c 6c 6f",
    ];

    for (const hex of cases) {
        it(`matches the oracle for ${hex}`, () => {
            const frames = [...mod.run({ hex })];
            checkFrames(frames, hex === "83 01 61 61 f5");
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["value"]).toEqual(oracle(hex));
            expect(final?.["bytesRead"]).toBe(bytesOf(hex).length);
        });
    }

    it("falls back to the default on malformed hex", () => {
        const frames = [...mod.run({ hex: "zz" })];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["value"]).toEqual([1, "a", true]);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
