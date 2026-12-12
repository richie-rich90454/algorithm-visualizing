/** Independent grammar checks, frame shape, determinism, and termination for email parsing. */
import { describe, expect, it } from "vitest";
import mod from "./email-address-parsing";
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
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent simple validator for plain dot-atom addresses. */
function referenceValid(address: string): boolean {
    if (address.includes("<") !== address.includes(">")) return false;
    const spec = address.includes("<") ? (address.slice(address.indexOf("<") + 1, address.lastIndexOf(">"))).trim() : address.trim();
    return /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/.test(spec);
}

describe("Email Address Parsing", () => {
    const valid = [
        "User Name <user.name+tag@mail.example.com>",
        "a@b.co",
        '"john doe"@example.com',
        "x@[192.0.2.1]",
        "user@localhost",
    ];
    const invalid = [
        "plainaddress",
        "a@@b.com",
        "a..b@example.com",
        ".a@example.com",
        "a@-example.com",
        "a@example..com",
        'a@"unterminated@example.com',
        "a@exa_mple.com",
        "User <a@example.com",
    ];

    for (const address of valid) {
        it(`accepts ${address}`, () => {
            const frames = [...mod.run({ address })];
            checkFrames(frames, address === (mod.defaultInput as { address: string }).address);
            expect(frames[frames.length - 1]?.meta["valid"]).toBe(true);
            if (!address.includes('"') && !address.includes("[")) {
                expect(referenceValid(address)).toBe(true);
            }
        });
    }

    for (const address of invalid) {
        it(`rejects ${address}`, () => {
            const frames = [...mod.run({ address })];
            checkFrames(frames, false);
            expect(frames[frames.length - 1]?.meta["valid"]).toBe(false);
            if (!address.includes('"') && !address.includes("[")) {
                expect(referenceValid(address)).toBe(false);
            }
        });
    }

    it("enforces the local-part and total length limits", () => {
        const longLocal = `${"a".repeat(65)}@example.com`;
        const localFrames = [...mod.run({ address: longLocal })];
        expect(localFrames[localFrames.length - 1]?.meta["valid"]).toBe(false);

        const longTotal = `${"a".repeat(64)}@${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(60)}.${"e".repeat(13)}.com`;
        const totalFrames = [...mod.run({ address: longTotal })];
        expect(totalFrames[totalFrames.length - 1]?.meta["valid"]).toBe(false);
    });

    it("normalizes the domain to lowercase", () => {
        const frames = [...mod.run({ address: "User@Example.COM" })];
        expect(frames[frames.length - 1]?.meta["normalized"]).toBe("User@example.com");
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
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
