/**
 * baudot-code.test.ts
 * Round-trips through an independent ITA2 decoder written here, plus known
 * bit groups, frame-shape, determinism, and termination invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./baudot-code";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function groups(text: string): string {
    const all = frames({ text });
    return all[all.length - 1]!.meta["output"] as string;
}

function tableOf(spec: string): string[] {
    const table = new Array<string>(32).fill("");
    for (const entry of spec.split(" ")) {
        const [symbol, code] = entry.split(":");
        table[Number(code)] = symbol as string;
    }
    return table;
}

const LETTERS = tableOf(
    "E:1 A:3 S:5 I:6 U:7 D:9 R:10 J:11 N:12 F:13 C:14 K:15 T:16 Z:17 L:18 W:19 H:20 Y:21 P:22 Q:23 O:24 B:25 G:26 M:28 X:29 V:30",
);
const FIGURES = tableOf("3:1 8:6 7:7 4:10 5:16 2:19 6:21 0:22 1:23 9:24");

/** Independent ITA2 decoder driven by the shift latches. */
function decode(bits: string): string {
    let figures = false;
    let out = "";
    for (const group of bits.split(" ")) {
        if (group.length !== 5) continue;
        const code = parseInt(group, 2);
        if (code === 31) {
            figures = false;
            continue;
        }
        if (code === 27) {
            figures = true;
            continue;
        }
        if (code === 4) {
            out += " ";
            continue;
        }
        if (code === 8) {
            out += "\n";
            continue;
        }
        if (code === 2) {
            out += "\r";
            continue;
        }
        const symbol = figures ? FIGURES[code] : LETTERS[code];
        out += symbol === "" ? "?" : symbol;
    }
    return out;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        lines.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) expect(entity.type).toBe("character");
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Baudot Code", () => {
    it("produces the documented bit groups", () => {
        expect(groups("HI")).toBe("10100 00110");
        expect(groups("2")).toBe("11011 10011");
        expect(groups("2A")).toBe("11011 10011 11111 00011");
        expect(groups("A2")).toBe("00011 11011 10011");
        expect(groups(" ")).toBe("00100");
    });

    it("round-trips seeded random supported text", () => {
        let seed = 777;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 \n";
        for (let trial = 0; trial < 120; trial += 1) {
            const length = rand() % 16;
            let text = "";
            for (let i = 0; i < length; i += 1) text += alphabet[rand() % alphabet.length];
            expect(decode(groups(text)), JSON.stringify(text)).toBe(text);
        }
    });

    it("keeps every group exactly five bits and only 0 or 1", () => {
        for (const text of ["Hi 42 there!", "ABC", "0", " ", "\n"]) {
            const output = groups(text);
            if (output === "") continue;
            for (const group of output.split(" ")) {
                expect(group).toMatch(/^[01]{5}$/);
            }
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(100);
        }
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
        for (const odd of [null, undefined, {}, { text: 42 }, { text: "" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
