/**
 * iban-validation.test.ts - BigInt modulo-97 oracle, known IBANs, malformed
 * inputs, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { ibanMod97, isValidIban, normalizeIban } from "./iban-validation";

/** Independent oracle: build the full numeric string and reduce it with BigInt. */
function oracle(raw: string): { remainder: number; valid: boolean } {
    const iban = raw.replace(/\s/g, "").toUpperCase();
    if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(iban) || iban.length > 34) {
        return { remainder: -1, valid: false };
    }
    const rearranged = iban.slice(4) + iban.slice(0, 4);
    const numeric = [...rearranged]
        .map((c) => (/[A-Z]/.test(c) ? String(c.charCodeAt(0) - 55) : c))
        .join("");
    const remainder = Number(BigInt(numeric) % 97n);
    return { remainder, valid: remainder === 1 };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("IBAN validation", () => {
    const valid = [
        "GB82 WEST 1234 5698 7654 32",
        "DE89370400440532013000",
        "FR1420041010050500013M02606",
        "NL91ABNA0417164300",
        "BE68539007547034",
    ];
    const invalid = [
        "GB82 WEST 1234 5698 7654 31",
        "DE89370400440532013001",
        "GB82",
        "12AB3456",
        "GB82WEST1234569876543!",
        "",
    ];

    it("agrees with the BigInt oracle on valid IBANs", () => {
        for (const iban of valid) {
            expect(isValidIban(iban)).toBe(true);
            expect(oracle(iban)).toEqual({ remainder: 1, valid: true });
            expect(ibanMod97(iban)).toBe(1);
        }
    });

    it("agrees with the BigInt oracle on invalid IBANs", () => {
        for (const iban of invalid) {
            expect(isValidIban(iban)).toBe(oracle(iban).valid);
            expect(isValidIban(iban)).toBe(false);
        }
    });

    it("reports the verdict and remainder in the final frame", () => {
        for (const iban of [...valid, ...invalid]) {
            const last = collect({ iban }).at(-1)!;
            const expected = oracle(iban);
            expect(last.meta["valid"]).toBe(expected.valid);
            if (expected.remainder >= 0) expect(last.meta["remainder"]).toBe(expected.remainder);
            expect(last.meta["iban"]).toBe(normalizeIban(iban));
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.entities.every((e) => e.type === "character")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
