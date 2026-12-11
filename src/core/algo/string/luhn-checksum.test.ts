/** Independent Luhn oracle, known values, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./luhn-checksum";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Deliberately written differently from the module: reverse, then index-based weights. */
function oracleValid(digits: string): boolean {
    const reversed = digits.split("").reverse();
    let total = 0;
    reversed.forEach((char, index) => {
        let value = Number(char);
        if (index % 2 === 1) {
            value *= 2;
            if (value >= 10) value -= 9;
        }
        total += value;
    });
    return total % 10 === 0;
}

function finalMeta(digits: string): VisualFrame["meta"] {
    const frames = [...mod.run({ digits })];
    return frames[frames.length - 1]?.meta ?? {};
}

describe("Luhn Checksum", () => {
    const known: Array<[string, boolean]> = [
        ["79927398713", true],
        ["79927398710", false],
        ["4539578763621486", true],
        ["4539578763621487", false],
        ["0", true],
        ["18", true],
    ];

    for (const [digits, valid] of known) {
        it(`${valid ? "accepts" : "rejects"} ${digits}`, () => {
            const meta = finalMeta(digits);
            expect(meta["valid"]).toBe(valid);
            expect(meta["valid"]).toBe(oracleValid(digits));
        });
    }

    it("agrees with the independent oracle on many random strings", () => {
        let seed = 123456789;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed;
        };
        for (let trial = 0; trial < 200; trial += 1) {
            const length = 1 + (rand() % 16);
            let digits = "";
            for (let i = 0; i < length; i += 1) digits += String(rand() % 10);
            expect(finalMeta(digits)["valid"]).toBe(oracleValid(digits));
        }
    });

    it("reports the check digit that repairs a payload", () => {
        const payload = "7992739871";
        const check = finalMeta(payload)["checkDigit"] as number;
        expect(oracleValid(payload + String(check))).toBe(true);
    });

    it("keeps frames well shaped", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("is deterministic and terminates", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
