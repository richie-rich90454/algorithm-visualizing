/** kerberos-authentication.test.ts - Ticket structure, freshness, replay, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { KERBEROS_KEYS, kerberosExchange, open, seal } from "./kerberos-authentication";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length);
}

describe("Kerberos ticket exchange", () => {
    it("seals and opens with the same key, and fails with a different key", () => {
        const words = [5, 17, 300, 65535];
        const sealed = seal([1, 2, 3], 9, words);
        expect(open([1, 2, 3], 9, sealed)).toEqual(words);
        expect(open([1, 2, 4], 9, sealed)).not.toEqual(words);
        expect(sealed).not.toEqual(words);
    });

    it("keeps every session key consistent across the tickets that carry it", () => {
        const result = kerberosExchange({});
        const tgt = open([...KERBEROS_KEYS.tgs], 1, result.tgt);
        const asReply = open([...KERBEROS_KEYS.client], 2, result.asReply);
        const serviceTicket = open([...KERBEROS_KEYS.service], 4, result.serviceTicket);
        const tgsReply = open([result.tgsSessionKey], 5, result.tgsReply);
        expect(tgt[2]).toBe(result.tgsSessionKey);
        expect(asReply[0]).toBe(result.tgsSessionKey);
        expect(serviceTicket[2]).toBe(result.serviceSessionKey);
        expect(tgsReply[0]).toBe(result.serviceSessionKey);
        expect(result.ticketKeyMatch).toBe(true);
        expect(result.authenticated).toBe(true);
    });

    it("rejects a stale timestamp and a replayed authenticator", () => {
        expect(kerberosExchange({ clientClockSkew: 0 }).authenticated).toBe(true);
        expect(kerberosExchange({ clientClockSkew: 61 }).authenticated).toBe(false);
        expect(kerberosExchange({ clientClockSkew: -61 }).authenticated).toBe(false);
        const replayed = kerberosExchange({ replay: true });
        expect(replayed.serviceReplay).toBe(true);
        expect(replayed.authenticated).toBe(false);
        expect(kerberosExchange({ lifetime: 1 }).authenticated).toBe(true);
    });

    it("is deterministic and emits well-formed frames with a verdict", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const final = first[first.length - 1]!.meta;
        expect(final["verdict"]).toBe("authenticated");
        expect(final["done"]).toBe(true);
    });

    it("reports a rejection in the final frame when the clock is skewed", () => {
        const frames = [...mod.run({ clientClockSkew: 120 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        expect(final["verdict"]).toBe("rejected");
        expect(final["tgsFresh"]).toBe(0);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
