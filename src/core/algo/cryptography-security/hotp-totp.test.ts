/**
 * hotp-totp.test.ts - Web Crypto oracle, counter and time agreement, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hotp-totp";
import type { VisualFrame } from "@/types";

/** Independent HOTP built on the platform Web Crypto HMAC. */
async function reference(secret: string, counter: number, digits: number): Promise<string> {
    const key = Uint8Array.from(secret, (char) => char.charCodeAt(0) & 0xff);
    const message = new Uint8Array(8);
    let value = BigInt(counter);
    for (let i = 7; i >= 0; i -= 1) {
        message[i] = Number(value & 0xffn);
        value >>= 8n;
    }
    const cryptoKey = await crypto.subtle.importKey(
        "raw",
        key,
        { name: "HMAC", hash: "SHA-1" },
        false,
        ["sign"],
    );
    const digest = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, message));
    const offset = (digest[19] ?? 0) & 0x0f;
    const binary =
        (((digest[offset] ?? 0) & 0x7f) << 24) |
        (((digest[offset + 1] ?? 0) & 0xff) << 16) |
        (((digest[offset + 2] ?? 0) & 0xff) << 8) |
        ((digest[offset + 3] ?? 0) & 0xff);
    return String((binary >>> 0) % 10 ** digits).padStart(digits, "0");
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(80);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(4);
        expect(frame.meta["cols"]).toBe(20);
    });
}

describe("HOTP / TOTP", () => {
    it("matches the platform HMAC on several counters, secrets, and digit counts", async () => {
        const cases = [
            { secret: "12345678901234567890", counter: 1, digits: 6 },
            { secret: "12345678901234567890", counter: 0, digits: 6 },
            { secret: "12345678901234567890", counter: 9, digits: 6 },
            { secret: "super-secret-key", counter: 42, digits: 8 },
            { secret: "x".repeat(100), counter: 123456789, digits: 7 },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const final = frames[frames.length - 1]!;
            expect(final.meta["code"]).toBe(
                await reference(testCase.secret, testCase.counter, testCase.digits),
            );
            const time = (mod.defaultInput as { unixTime: number }).unixTime;
            const period = (mod.defaultInput as { period: number }).period;
            expect(final.meta["timeCounter"]).toBe(Math.floor(time / period));
        }
    });

    it("derives the time-based counter from the clock and period", async () => {
        const cases = [
            { secret: "12345678901234567890", counter: 0, digits: 6, period: 30, unixTime: 0 },
            { secret: "12345678901234567890", counter: 0, digits: 8, period: 60, unixTime: 119 },
            { secret: "another-key", counter: 5, digits: 6, period: 15, unixTime: 987654321 },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            const final = frames[frames.length - 1]!;
            const counter = Math.floor(testCase.unixTime / testCase.period);
            expect(final.meta["timeCounter"]).toBe(counter);
            expect(final.meta["timeCode"]).toBe(
                await reference(testCase.secret, counter, testCase.digits),
            );
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
