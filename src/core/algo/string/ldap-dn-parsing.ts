/**
 * ldap-dn-parsing.ts - Parse an LDAP distinguished name (RFC 4514).
 *
 * A DN is a comma-separated list of relative distinguished names (RDNs), and
 * each RDN is one or more attribute=value pairs joined by '+'. Characters that
 * are structural can be escaped with a backslash, either as a literal
 * (`\,`, `\+`, `\\`, ...) or as two hex digits (`\20` for a space). This parser
 * walks the text once, tracks whether it is reading an attribute or a value,
 * and reports the first malformed position instead of throwing.
 *
 *   Time:  O(n) for n characters
 *   Space: O(p) for p parsed pairs
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Pair {
    attr: string;
    value: string;
}

const HEX = /^[0-9a-fA-F]$/;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (
        typeof task.text === "string"
            ? task.text
            : "CN=John Doe+UID=123, OU=People, DC=example, DC=com"
    ).slice(0, 400);

    const rdns: Pair[][] = [];
    let pairs: Pair[] = [];
    let attr = "";
    let value = "";
    let inValue = false;
    let errorAt = -1;
    let errorMessage = "";
    let i = 0;
    let step = 0;

    const pendingPair = (): Pair | null => {
        if (!inValue) return null;
        const name = attr.trim();
        if (name === "") return null;
        return { attr: name, value: value.trim() };
    };

    const snapshot = (): MetaValue => {
        const all: Pair[][] = rdns.map((rdn) => [...rdn]);
        const current = [...pairs];
        const pending = pendingPair();
        if (pending) current.push(pending);
        if (current.length > 0) all.push(current);
        return all.map((rdn) => rdn.map((pair) => ({ attr: pair.attr, value: pair.value })));
    };

    const view = (start: number, end: number): VisualEntity[] =>
        makeCharacters(text).map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "idle";
            if (index >= start && index < end) state = "comparing";
            else if (index < end) state = "sorted";
            return { ...char, state };
        });

    const frame = (start: number, end: number, description: string, line: number): VisualFrame => ({
        stepNumber: step++,
        entities: view(start, end),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            attr,
            value,
            rdnCount: rdns.length + (pairs.length > 0 || inValue ? 1 : 0),
            pairCount:
                rdns.reduce((total, rdn) => total + rdn.length, 0) +
                pairs.length +
                (inValue ? 1 : 0),
            valid: errorAt < 0,
            errorAt,
            rdns: snapshot(),
        },
    });

    yield frame(0, 0, `Parse the distinguished name "${text}".`, 0);

    const fail = (position: number, message: string): void => {
        errorAt = position;
        errorMessage = message;
    };

    const finishPair = (): boolean => {
        const name = attr.trim();
        if (!inValue || name === "") {
            fail(i, inValue ? "empty attribute type" : "attribute without '='");
            return false;
        }
        pairs.push({ attr: name, value: value.trim() });
        attr = "";
        value = "";
        inValue = false;
        return true;
    };

    const finishRdn = (): boolean => {
        if (!finishPair()) return false;
        if (pairs.length > 0) {
            rdns.push(pairs);
            pairs = [];
        }
        return true;
    };

    while (i < text.length) {
        const start = i;
        const ch = text[i] as string;

        if (ch === "\\") {
            const first = text[i + 1];
            const second = text[i + 2];
            if (first === undefined) {
                fail(i, "dangling escape at end of input");
                yield frame(i, text.length, "Error: a backslash has no character to escape.", 5);
                break;
            }
            let literal = first;
            let consumed = 2;
            if (HEX.test(first) && second !== undefined && HEX.test(second)) {
                literal = String.fromCharCode(parseInt(first + second, 16));
                consumed = 3;
            }
            if (inValue) value += literal;
            else attr += literal;
            i += consumed;
            yield frame(
                start,
                i,
                `Escape sequence "\\${text.slice(start + 1, i)}" contributes "${literal}".`,
                2,
            );
            continue;
        }

        if (ch === "=" && !inValue) {
            inValue = true;
            i += 1;
            yield frame(
                start,
                i,
                `Attribute type "${attr.trim()}" is complete; read its value.`,
                1,
            );
            continue;
        }

        if (ch === "+") {
            const ok = finishPair();
            i += 1;
            yield frame(
                start,
                i,
                ok
                    ? "A '+' ends this pair and starts another in the same RDN."
                    : "Error: '+' with no complete pair.",
                ok ? 3 : 5,
            );
            if (!ok) break;
            continue;
        }

        if (ch === "," || ch === ";") {
            const ok = finishRdn();
            i += 1;
            yield frame(
                start,
                i,
                ok
                    ? `A '${ch}' ends the RDN and starts a new one.`
                    : "Error: separator with no complete pair.",
                ok ? 4 : 5,
            );
            if (!ok) break;
            continue;
        }

        if (inValue) value += ch;
        else attr += ch;
        i += 1;
        yield frame(
            start,
            i,
            inValue ? `Value character "${ch}".` : `Attribute character "${ch}".`,
            inValue ? 2 : 1,
        );
    }

    if (i >= text.length && (inValue || attr.trim() !== "")) finishRdn();

    yield frame(
        text.length,
        text.length,
        errorAt < 0
            ? "Validation complete: every pair has a type and no escape is dangling."
            : `Error at index ${errorAt}: ${errorMessage}.`,
        5,
    );

    yield frame(
        text.length,
        text.length,
        errorAt < 0
            ? `Done: ${rdns.reduce((total, rdn) => total + rdn.length, 0)} pairs in ${rdns.length} RDNs.`
            : `Parsing stopped at index ${errorAt}.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "ldap-dn-parsing",
    name: "LDAP Distinguished Name Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(p)" },
    defaultInput: { text: "CN=John Doe+UID=123, OU=People, DC=example, DC=com" },
    visualType: "text",
    run,
    pseudocode: [
        "start with an empty RDN list and an empty attribute buffer",
        "read the attribute type until '='",
        "read the value; a backslash escapes the next character or two hex digits",
        "'+' ends a pair and starts another pair in the same RDN",
        "',' or ';' ends the RDN and starts a new one",
        "report an error for a missing '=' or a dangling escape",
        "return the RDNs with their attribute=value pairs",
    ],
    education: {
        intuition:
            "A distinguished name is a path through an LDAP directory, read from the most specific component on the left to the root on the right. Separators only count when they are not escaped, so the parser must decide for every character whether it is structure or data. Multi-valued RDNs add one more level: '+' joins several attribute assertions that all apply to the same entry.",
        invariants: [
            "Every completed RDN holds at least one attribute=value pair.",
            "A backslash consumes exactly one following character or two hex digits.",
            "Unescaped ',' and ';' end an RDN; unescaped '+' ends a pair.",
            "The parser position only moves forward, so the scan terminates after at most n characters.",
        ],
        correctness:
            "The scan classifies each character exactly once. Escaped characters are appended to the current buffer without being interpreted, which matches RFC 4514. Unescaped separators close the current pair or RDN, and the end of input closes whatever remains. Any state where a separator arrives with an empty attribute type, or a backslash has no successor, is rejected at that position, so an accepted DN is exactly a sequence of well-formed pairs.",
        complexityRationale:
            "Each loop iteration consumes one or more characters and never revisits them, so the scan is linear in the input length. Storing the parsed pairs costs space proportional to the number of pairs, and each frame's snapshot is bounded by the same quantity.",
        uses: [
            "Reading entries from an LDAP directory such as Active Directory",
            "Validating distinguished names in authentication configuration",
            "Normalizing DNs before comparison or certificate matching",
            "Teaching escaping rules in security and identity courses",
        ],
        references: [
            "RFC 4514, Lightweight Directory Access Protocol: String Representation of Distinguished Names, 2006",
            "RFC 4512, LDAP Directory Information Models",
            "Zeilenga, LDAP DN escaping and normalization notes",
        ],
        workedExample:
            "For \"CN=John Doe+UID=123, DC=example\", the scan reads CN as the attribute, keeps the space inside the value because it is not adjacent to a separator after trimming, sees '+' and closes CN=John Doe, then closes UID=123 at the comma. The result is two RDNs: [[CN=John Doe, UID=123], [DC=example]].",
    },
};

export default module;
