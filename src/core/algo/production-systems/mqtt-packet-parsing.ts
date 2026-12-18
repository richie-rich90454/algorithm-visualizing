/**
 * mqtt-packet-parsing.ts - MQTT 3.1.1 Packet Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every MQTT control packet starts with a fixed header:
 *
 *     byte 1: packet type in the high nibble, flags in the low nibble
 *     byte 2..5: remaining length as a base-128 varint
 *
 * For a PUBLISH packet the body then holds a two-byte topic length, the topic
 * name, and the application payload. This module decodes one PUBLISH packet,
 * showing the type, flags, remaining length, topic, and payload.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each byte is visited once
 *   Space: O(n) - the byte display and the decoded strings
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every byte is a bar labeled with its hexadecimal value.
 *   - The fixed header is YELLOW (comparing), the topic BLUE (active), and the
 *     payload GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const TYPE_NAMES: Record<number, string> = {
    1: "CONNECT",
    2: "CONNACK",
    3: "PUBLISH",
    4: "PUBACK",
    5: "PUBREC",
    6: "PUBREL",
    7: "PUBCOMP",
    8: "SUBSCRIBE",
    9: "SUBACK",
    10: "UNSUBSCRIBE",
    11: "UNSUBACK",
    12: "PINGREQ",
    13: "PINGRESP",
    14: "DISCONNECT",
};

const DEFAULT_TOPIC = "sensors/temp";
const DEFAULT_PAYLOAD =
    "temperature=21.5;humidity=40;pressure=1013;status=ok;unit=celsius;quality=good;source=roof;sensor=7;timestamp=1700000000";

const DEFAULT_BYTES: number[] = (() => {
    const topic = [...DEFAULT_TOPIC].map((char) => char.charCodeAt(0));
    const payload = [...DEFAULT_PAYLOAD].map((char) => char.charCodeAt(0));
    let remaining = 2 + topic.length + payload.length;
    const bytes = [0x30];
    do {
        let chunk = remaining % 128;
        remaining = Math.floor(remaining / 128);
        if (remaining > 0) chunk |= 0x80;
        bytes.push(chunk);
    } while (remaining > 0);
    bytes.push(0, topic.length, ...topic, ...payload);
    return bytes;
})();

function decodeUtf8(bytes: number[]): string {
    return new TextDecoder().decode(new Uint8Array(bytes));
}

function makeBars(bytes: number[], states: Map<number, EntityState>): VisualEntity[] {
    return bytes.map((value, index) => ({
        id: `byte-${index}`,
        type: "bar" as const,
        label: value.toString(16).padStart(2, "0"),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[] } | null) ?? {};
    const bytes =
        Array.isArray(task.bytes) && task.bytes.length > 0
            ? task.bytes.map((value) => Number(value) & 0xff)
            : DEFAULT_BYTES;

    let step = 0;
    const first = bytes[0] ?? 0;
    const type = first >> 4;
    const flags = first & 0x0f;
    const dup = (flags >> 3) & 1;
    const qos = (flags >> 1) & 3;
    const retain = flags & 1;

    const frame = (
        description: string,
        codeLineNumber: number,
        activeStart: number,
        activeEnd: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < bytes.length; i += 1) {
            if (i < activeStart) states.set(i, "sorted");
            else if (i >= activeStart && i < activeEnd) states.set(i, "highlight");
        }
        return {
            stepNumber: step,
            entities: makeBars(bytes, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { type, typeName: TYPE_NAMES[type] ?? `Type ${type}`, flags, ...extra },
        };
    };

    yield frame(`Read the first byte ${first}: packet type ${type} with flags ${flags}.`, 0, 0, 1, {
        dup,
        qos,
        retain,
    });
    step += 1;

    let multiplier = 1;
    let remainingLength = 0;
    let index = 1;
    let lengthBytes = 0;
    for (;;) {
        const byte = bytes[index];
        if (byte === undefined) break;
        lengthBytes += 1;
        remainingLength += (byte & 0x7f) * multiplier;
        yield frame(
            lengthBytes === 1
                ? `Remaining-length byte ${byte}: add ${byte & 0x7f}.`
                : `Continuation byte ${byte}: add ${(byte & 0x7f) * multiplier} at multiplier ${multiplier}.`,
            lengthBytes === 1 ? 1 : 2,
            index,
            index + 1,
            { remainingLength, lengthBytes },
        );
        step += 1;
        index += 1;
        multiplier *= 128;
        if ((byte & 0x80) === 0 || lengthBytes === 4) break;
    }

    const bodyStart = index;
    const body = bytes.slice(bodyStart, bodyStart + remainingLength);
    let topicLength = 0;
    let topic = "";
    let payload = "";
    if (type === 3 && body.length >= 2) {
        topicLength = ((body[0] ?? 0) << 8) | (body[1] ?? 0);
        yield frame(
            `Read the two-byte topic length: ${topicLength}.`,
            3,
            bodyStart,
            bodyStart + 2,
            {
                remainingLength,
                topicLength,
            },
        );
        step += 1;
        topic = decodeUtf8(body.slice(2, 2 + topicLength));
        yield frame(
            `Decode the topic name "${topic}".`,
            4,
            bodyStart + 2,
            bodyStart + 2 + topicLength,
            {
                remainingLength,
                topicLength,
                topic,
            },
        );
        step += 1;
        payload = decodeUtf8(body.slice(2 + topicLength));
        yield frame(
            `The remaining ${payload.length} byte(s) are the payload.`,
            5,
            bodyStart + 2 + topicLength,
            bodyStart + body.length,
            {
                remainingLength,
                topic,
                payload,
            },
        );
        step += 1;
    }

    yield frame(
        `Done: ${TYPE_NAMES[type] ?? `type ${type}`} declares ${remainingLength} byte(s) over ${lengthBytes} length byte(s).`,
        6,
        bodyStart,
        bodyStart + body.length,
        { remainingLength, lengthBytes, topicLength, topic, payload, bodyLength: body.length },
    );
}

const module: AlgorithmModule = {
    id: "mqtt-packet-parsing",
    name: "MQTT Packet Parsing",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bytes: DEFAULT_BYTES },
    visualType: "array",
    run,
    pseudocode: [
        "read the first byte: packet type and flags",
        "read the first remaining-length byte",
        "for each continuation byte, add seven bits times the multiplier",
        "for a PUBLISH packet read the two-byte topic length",
        "decode the topic name",
        "the rest of the packet body is the application payload",
        "report the type, flags, topic, payload, and declared length",
    ],
    education: {
        intuition:
            "MQTT keeps its fixed header tiny by encoding the body size as a base-128 varint: seven bits per byte, with the high bit saying another byte follows. Small messages need one length byte, while a large payload grows the length field only as much as necessary. After the length, each packet type has its own body layout.",
        invariants: [
            "The packet type is the high nibble of the first byte and the flags are the low nibble.",
            "Each remaining-length byte contributes seven bits, scaled by a power of 128.",
            "The remaining length counts exactly the bytes after the length field.",
            "A PUBLISH topic is a two-byte length followed by that many bytes.",
        ],
        correctness:
            "The varint loop multiplies each seven-bit group by the running multiplier and stops when the continuation bit is clear, which is exactly the MQTT encoding. Slicing the body with the decoded remaining length isolates the topic length, topic, and payload, so the decoded strings match the bytes on the wire. The type and flags come from the two halves of the first byte, so every reported field is a direct function of the input.",
        complexityRationale:
            "The length field has at most four bytes and the body is scanned once, so the total work is linear in the packet size. The byte display and the decoded strings use O(n) space.",
        uses: [
            "Debugging sensor and home-automation traffic",
            "Writing MQTT clients and brokers",
            "Teaching variable-length integer encodings in protocols",
        ],
        references: ["OASIS, MQTT Version 3.1.1, 2014", "OASIS, MQTT Version 5.0, 2019"],
        workedExample:
            "For a PUBLISH packet the first byte 30 means type 3 with no flags. If the length bytes are 90 01, the remaining length is 16 plus 1 times 128, which is 144. The next two bytes 00 0C give a topic length of 12, so the topic is sensors/temp and the rest is the payload.",
    },
};

export default module;
