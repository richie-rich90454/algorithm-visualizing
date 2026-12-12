/**
 * email-address-parsing.ts – Email Address Parsing (RFC 5322 Subset)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A mailbox may be written as a bare addr-spec (`user@example.com`) or as a
 * display name followed by an angle-bracketed addr-spec
 * (`User Name <user@example.com>`). The addr-spec itself is a local part, an
 * `@`, and a domain. The local part is either a dot-atom or a quoted string;
 * the domain is either a dot-atom or a bracketed literal.
 *
 * This module parses that subset, rejects malformed atoms, labels, quoting,
 * and lengths, and reports a normalized address. Comments and obsolete
 * source routes are intentionally not supported.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for an address of n characters
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The character under inspection is YELLOW (comparing).
 *   - A validated component is GREEN (sorted).
 *   - A rejected component is RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text to display.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * Find the last `@` outside a quoted string.
 *
 * @param text The addr-spec.
 * @returns The index of the separator, or -1.
 */
function findSeparator(text: string): number {
    let quoted = false;
    let escaped = false;
    let last = -1;
    for (let i = 0; i < text.length; i += 1) {
        const char = text[i] ?? "";
        if (escaped) {
            escaped = false;
            continue;
        }
        if (char === "\\" && quoted) {
            escaped = true;
            continue;
        }
        if (char === '"') {
            quoted = !quoted;
            continue;
        }
        if (char === "@" && !quoted) {
            last = i;
        }
    }
    return last;
}

interface Part {
    ok: boolean;
    value: string;
    error: string;
}

/**
 * Parse the local part: a dot-atom or a quoted string.
 *
 * @param local The text before the separator.
 * @returns The normalized local part or an error.
 */
function parseLocal(local: string): Part {
    if (local.length === 0) {
        return { ok: false, value: "", error: "empty local part" };
    }
    if (local.startsWith('"')) {
        if (local.length < 2 || !local.endsWith('"')) {
            return { ok: false, value: "", error: "unterminated quoted local part" };
        }
        const inner = local.slice(1, -1);
        let value = "";
        for (let i = 0; i < inner.length; i += 1) {
            const char = inner[i] ?? "";
            if (char === "\\") {
                i += 1;
                const next = inner[i];
                if (next === undefined) {
                    return { ok: false, value: "", error: "dangling escape in quoted local part" };
                }
                value += next;
            } else if (char === '"') {
                return { ok: false, value: "", error: "unescaped quote in quoted local part" };
            } else {
                value += char;
            }
        }
        return { ok: true, value, error: "" };
    }
    const atoms = local.split(".");
    for (const atom of atoms) {
        if (atom.length === 0) {
            return { ok: false, value: "", error: "empty dot-atom in local part" };
        }
        if (!/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+$/.test(atom)) {
            return { ok: false, value: "", error: `invalid local atom "${atom}"` };
        }
    }
    return { ok: true, value: local, error: "" };
}

/**
 * Parse the domain: a dot-atom or a bracketed literal.
 *
 * @param domain The text after the separator.
 * @returns The normalized domain or an error.
 */
function parseDomain(domain: string): Part {
    if (domain.length === 0) {
        return { ok: false, value: "", error: "empty domain" };
    }
    if (domain.startsWith("[")) {
        if (domain.length < 3 || !domain.endsWith("]")) {
            return { ok: false, value: "", error: "unterminated domain literal" };
        }
        return { ok: true, value: domain.toLowerCase(), error: "" };
    }
    if (domain.length > 253) {
        return { ok: false, value: "", error: "domain longer than 253 characters" };
    }
    const labels = domain.split(".");
    for (const label of labels) {
        if (label.length === 0 || label.length > 63) {
            return { ok: false, value: "", error: `bad label length in "${label}"` };
        }
        if (!/^[A-Za-z0-9-]+$/.test(label)) {
            return { ok: false, value: "", error: `invalid domain label "${label}"` };
        }
        if (label.startsWith("-") || label.endsWith("-")) {
            return { ok: false, value: "", error: `label "${label}" starts or ends with a hyphen` };
        }
    }
    return { ok: true, value: domain.toLowerCase(), error: "" };
}

/**
 * The email parsing generator.
 *
 * @param input `{ address }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { address?: string } | null) ?? {};
    const original = typeof task.address === "string" ? task.address : "User Name <user.name+tag@mail.example.com>";

    let step = 0;
    const frame = (
        text: string,
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    yield frame(original, `Read the mailbox "${original}".`, 0, new Map(), { length: original.length });
    step += 1;

    // Display name and angle address.
    const open = original.indexOf("<");
    const close = original.lastIndexOf(">");
    if ((open >= 0) !== (close >= 0) || (open >= 0 && close < open)) {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < original.length; i += 1) {
            states.set(i, "error");
        }
        yield frame(original, "Unbalanced angle brackets: the mailbox is malformed.", 1, states, { valid: false });
        return;
    }
    const displayName = open >= 0 ? original.slice(0, open).trim() : "";
    const addrSpec = open >= 0 ? original.slice(open + 1, close).trim() : original.trim();
    const bracketStates = new Map<number, EntityState>();
    if (open >= 0) {
        bracketStates.set(open, "highlight");
        bracketStates.set(close, "highlight");
    }
    yield frame(
        original,
        open >= 0 ? `Display name "${displayName}" and addr-spec "${addrSpec}".` : "There is no display name; the whole text is the addr-spec.",
        1,
        bracketStates,
        { displayName, addrSpec },
    );
    step += 1;

    // Separator.
    const at = findSeparator(addrSpec);
    const atStates = new Map<number, EntityState>();
    if (at >= 0) {
        atStates.set(at, "comparing");
    }
    yield frame(
        addrSpec,
        at >= 0 ? `The last unquoted @ sits at index ${at}.` : "No unquoted @ was found.",
        2,
        atStates,
        { separator: at },
    );
    step += 1;

    if (at < 0) {
        yield frame(addrSpec, "An addr-spec needs exactly one unquoted @.", 2, atStates, { valid: false });
        return;
    }

    const localText = addrSpec.slice(0, at);
    const domainText = addrSpec.slice(at + 1);

    // Local part.
    const local = parseLocal(localText);
    const localStates = new Map<number, EntityState>();
    for (let i = 0; i < localText.length; i += 1) {
        localStates.set(i, local.ok ? "sorted" : "error");
    }
    yield frame(
        localText,
        local.ok ? `Local part "${local.value}" is valid.` : `Local part rejected: ${local.error}.`,
        3,
        localStates,
        { valid: local.ok, error: local.error },
    );
    step += 1;
    if (!local.ok) {
        return;
    }

    // Domain.
    const domain = parseDomain(domainText);
    const domainStates = new Map<number, EntityState>();
    for (let i = 0; i < domainText.length; i += 1) {
        domainStates.set(i, domain.ok ? "sorted" : "error");
    }
    yield frame(
        domainText,
        domain.ok ? `Domain "${domain.value}" is valid.` : `Domain rejected: ${domain.error}.`,
        4,
        domainStates,
        { valid: domain.ok, error: domain.error },
    );
    step += 1;
    if (!domain.ok) {
        return;
    }

    // Length limits from RFC 5321.
    const normalized = `${local.value}@${domain.value}`;
    const tooLong = local.value.length > 64 || normalized.length > 254;
    const lengthStates = new Map<number, EntityState>();
    for (let i = 0; i < normalized.length; i += 1) {
        lengthStates.set(i, tooLong ? "error" : "highlight");
    }
    yield frame(
        normalized,
        tooLong
            ? `Length check failed: local ${local.value.length}/64, total ${normalized.length}/254.`
            : `Length check passed: local ${local.value.length}/64, total ${normalized.length}/254.`,
        5,
        lengthStates,
        { valid: !tooLong, localLength: local.value.length, totalLength: normalized.length },
    );
    step += 1;
    if (tooLong) {
        return;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < normalized.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield frame(
        normalized,
        `Done: the normalized address is ${normalized}.`,
        6,
        finalStates,
        { valid: true, local: local.value, domain: domain.value, normalized },
    );
}

/** The email parsing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "email-address-parsing",
    name: "Email Address Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { address: "User Name <user.name+tag@mail.example.com>" },
    visualType: "text",
    run,
    pseudocode: [
        "read the mailbox text",
        "split the display name from the angle-bracketed address",
        "locate the @ that separates local part from domain",
        "parse the local part: dot-atom or quoted string",
        "parse the domain: dot-atom or bracketed literal",
        "validate lengths: local at most 64, address at most 254",
        "done: report the normalized address",
    ],
    education: {
        intuition:
            "An email address looks simple but has a layered grammar. The outer mailbox may carry a human display name, the addr-spec has a local part and a domain, and each side has two shapes: an unquoted dot-atom or a quoted/bracketed form. Parsing means peeling those layers in order and checking each atom against its allowed characters.",
        invariants: [
            "There is exactly one separator @ outside quotes.",
            "Every dot-separated atom and domain label is non-empty and uses only allowed characters.",
            "A domain label never starts or ends with a hyphen.",
        ],
        correctness:
            "The separator search ignores @ inside quoted local parts, so the split is unambiguous. Each side is validated by its grammar: quoted local parts must balance quotes and escapes, dot-atoms must be non-empty allowed runs, and domain labels must satisfy the DNS shape. Length limits are the RFC 5321 limits, checked only after both sides parse.",
        complexityRationale:
            "Each character is visited a constant number of times across the separator scan and the two part parsers, so the work is linear in the address length. The normalized address and the frame text hold O(n) characters.",
        uses: [
            "Form validation and sign-up flows",
            "Mail server envelope parsing",
            "Data cleaning and deduplication of contact lists",
        ],
        references: [
            "Resnick, RFC 5321, Simple Mail Transfer Protocol, 2001",
            "Resnick, RFC 5322, Internet Message Format, 2008",
        ],
        workedExample:
            'For "User Name <user.name+tag@mail.example.com>" the display name is "User Name" and the addr-spec is "user.name+tag@mail.example.com". The local part is a dot-atom of three atoms, the domain labels are mail, example, and com, and the normalized result is "user.name+tag@mail.example.com".',
    },
};

export default module;
