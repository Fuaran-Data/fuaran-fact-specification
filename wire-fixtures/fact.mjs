// The resident implementation of FACT_WIRE.md: a reader, a canonical writer, the identity frame
// and the laws, written from the specification text alone. Dependency-free (Node's own `crypto`
// is the only import). Section references are to FACT_WIRE.md.
//
// It is ONE conformant host, never the definition: where it and the text disagree, the text is
// fixed first and this file second (FACT_WIRE.md §9.4).

import { createHash } from "node:crypto";

export const WIRE_VERSION = 1;
export const MAX_DEPTH = 64;

// ── §3.6 the closed reject vocabulary ────────────────────────────────────────────────────────
export const REJECT_CLASSES = [
  "not-canonical",
  "shape-invalid",
  "kind-unknown",
  "version-unsupported",
  "decimal-invalid",
  "instant-invalid",
  "token-invalid",
  "interval-inverted",
  "period-inverted",
  "fact-id-mismatch",
  "unit-invalid",
  "display-format-invalid",
  "registry-unordered",
  "history-id-repeated",
  "supersedes-unknown",
  "supersedes-cross-lineage",
  "supersedes-not-later",
  "supersedes-not-head",
  "supersedes-missing",
  "view-mismatch",
  "status-mismatch",
  "rendering-mismatch",
];

// ── §12.4 the closed semantic claim refusal vocabulary ───────────────────────────────────────
export const CLAIM_REFUSAL_CODES = [
  "E1",
  "E2",
  "E3",
  "E6",
  "E7",
  "epistemicOverclaim",
];

export class Refusal extends Error {
  constructor(cls, message) {
    super(`${cls}: ${message}`);
    if (!REJECT_CLASSES.includes(cls)) throw new Error(`internal: unknown reject class '${cls}'`);
    this.cls = cls;
  }
}
export class ClaimRefusal extends Error {
  constructor(code, message) {
    super(`${code}: ${message}`);
    if (!CLAIM_REFUSAL_CODES.includes(code)) throw new Error(`internal: unknown claim refusal code '${code}'`);
    this.cls = code;
    this.code = code;
  }
}
const refuse = (cls, message) => {
  throw new Refusal(cls, message);
};
const refuseClaim = (code, message) => {
  throw new ClaimRefusal(code, message);
};

// ── §3.1 ordinal order: by UTF-16 code unit ──────────────────────────────────────────────────
export function ordinal(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = a.charCodeAt(i) - b.charCodeAt(i);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
}

// ── §4.1 the frame ───────────────────────────────────────────────────────────────────────────
/** The length the frame counts: UTF-16 code units — a code point above U+FFFF counts two. */
export function utf16Length(s) {
  let n = 0;
  for (const ch of s) n += ch.codePointAt(0) > 0xffff ? 2 : 1;
  return n;
}
export const frameText = (fields) => fields.map((f) => `${utf16Length(f)}:${f}`).join("");
export const sha256Hex = (text) => createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
export const sha256HexOfBytes = (bytes) => createHash("sha256").update(bytes).digest("hex");

// ── §3.3 decimal text ────────────────────────────────────────────────────────────────────────
const DECIMAL = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/;
const MAX_COEFFICIENT = 79228162514264337593543950335n; // 2^96 - 1
/** Parse decimal text to { coefficient: BigInt, scale } or refuse. The text is the value. */
export function parseDecimal(text, at) {
  if (typeof text !== "string") refuse("shape-invalid", `${at}: a decimal is a string`);
  if (!DECIMAL.test(text)) refuse("decimal-invalid", `${at}: '${text}' is not decimal text`);
  const negative = text.startsWith("-");
  const body = negative ? text.slice(1) : text;
  const [whole, fraction = ""] = body.split(".");
  if (fraction.length > 28) refuse("decimal-invalid", `${at}: '${text}' has more than 28 digits after the point`);
  const coefficient = BigInt(whole + fraction);
  if (coefficient > MAX_COEFFICIENT) refuse("decimal-invalid", `${at}: '${text}' is beyond the 96-bit coefficient`);
  if (negative && coefficient === 0n) refuse("decimal-invalid", `${at}: '${text}' is a negative zero`);
  return { coefficient: negative ? -coefficient : coefficient, scale: fraction.length };
}
export function compareDecimal(a, b) {
  const s = Math.max(a.scale, b.scale);
  const x = a.coefficient * 10n ** BigInt(s - a.scale);
  const y = b.coefficient * 10n ** BigInt(s - b.scale);
  return x < y ? -1 : x > y ? 1 : 0;
}

// ── §3.4 instants ────────────────────────────────────────────────────────────────────────────
const INSTANT = /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.([0-9]+))?Z$/;
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Days from 0001-01-01 to y-m-d, proleptic Gregorian. */
function dayNumber(y, m, d) {
  const py = BigInt(y - 1);
  let days = py * 365n + py / 4n - py / 100n + py / 400n;
  for (let i = 0; i < m - 1; i++) days += BigInt(DAYS[i] + (i === 1 && isLeap(y) ? 1 : 0));
  return days + BigInt(d - 1);
}
/** Parse an instant: { ticks: BigInt (100 ns since 0001-01-01T00:00:00Z), text } or refuse. */
export function parseInstant(text, at) {
  if (typeof text !== "string") refuse("shape-invalid", `${at}: an instant is a string`);
  const m = INSTANT.exec(text);
  if (!m) refuse("instant-invalid", `${at}: '${text}' is not a UTC instant`);
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const fraction = m[7];
  if (y < 1) refuse("instant-invalid", `${at}: year 0000 is out of range`);
  if (mo < 1 || mo > 12) refuse("instant-invalid", `${at}: month ${mo}`);
  const monthDays = DAYS[mo - 1] + (mo === 2 && isLeap(y) ? 1 : 0);
  if (d < 1 || d > monthDays) refuse("instant-invalid", `${at}: day ${d} of ${y}-${mo}`);
  if (h > 23 || mi > 59 || s > 59) refuse("instant-invalid", `${at}: time of day out of range`);
  if (fraction !== undefined) {
    if (fraction.length > 7) refuse("instant-invalid", `${at}: '${text}' is finer than 100 ns`);
    if (/0$/.test(fraction)) refuse("instant-invalid", `${at}: '${text}' carries a trailing zero in its fraction`);
  }
  const sub = BigInt((fraction ?? "").padEnd(7, "0"));
  const ticks = ((dayNumber(y, mo, d) * 86400n + BigInt(h * 3600 + mi * 60 + s)) * 10000000n) + sub;
  return { ticks, text };
}
/** §4.3 the identity rendering: always seven fractional digits. */
export function identityInstant(instant) {
  const m = INSTANT.exec(instant.text);
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}.${(m[7] ?? "").padEnd(7, "0")}Z`;
}

// ── §3.2 the canonical writer ────────────────────────────────────────────────────────────────
function writeString(s) {
  let out = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (c === 0x08) out += "\\b";
    else if (c === 0x09) out += "\\t";
    else if (c === 0x0a) out += "\\n";
    else if (c === 0x0c) out += "\\f";
    else if (c === 0x0d) out += "\\r";
    else if (c < 0x20) out += "\\u00" + c.toString(16).padStart(2, "0");
    else out += ch;
  }
  return out + '"';
}
/**
 * Encode a value tree. A record is a `Rec` (ordered [name, value] pairs, written in that order); a
 * map is a `Map` (written in ordinal key order); arrays keep their order; null, booleans,
 * integers and strings are themselves.
 */
export class Rec {
  constructor(pairs) {
    this.pairs = pairs;
  }
}
export function encode(v) {
  if (v === null) return "null";
  if (v === true) return "true";
  if (v === false) return "false";
  if (typeof v === "number") {
    if (!Number.isSafeInteger(v)) throw new Error("internal: only integers are written as numbers");
    return String(v);
  }
  if (typeof v === "string") return writeString(v);
  if (Array.isArray(v)) return "[" + v.map(encode).join(",") + "]";
  if (v instanceof Rec) return "{" + v.pairs.map(([k, x]) => writeString(k) + ":" + encode(x)).join(",") + "}";
  if (v instanceof Map)
    return "{" + [...v.keys()].sort(ordinal).map((k) => writeString(k) + ":" + encode(v.get(k))).join(",") + "}";
  throw new Error("internal: cannot encode " + typeof v);
}

// ── §3.1 strict JSON reader (depth bound, no duplicate keys, exact document key order) ───────
function parseJson(text) {
  const n = text.length;
  let pos = 0;
  const keyOrder = new WeakMap();
  const fail = (msg) => refuse("shape-invalid", `not JSON: ${msg} at ${pos}`);
  const isWs = (c) => c === " " || c === "\t" || c === "\n" || c === "\r";
  const isDigit = (c) => c >= "0" && c <= "9";
  const hexValue = (c) => {
    const code = c.charCodeAt(0);
    if (code >= 0x30 && code <= 0x39) return code - 0x30;
    if (code >= 0x61 && code <= 0x66) return code - 0x61 + 10;
    if (code >= 0x41 && code <= 0x46) return code - 0x41 + 10;
    return -1;
  };
  const skipWs = () => {
    while (pos < n && isWs(text[pos])) pos++;
  };
  const expect = (c) => {
    if (pos < n && text[pos] === c) pos++;
    else fail(`expected '${c}'`);
  };
  const literal = (word, val) => {
    if (text.startsWith(word, pos)) {
      pos += word.length;
      return val;
    }
    fail("unexpected token");
  };
  const parseString = () => {
    expect('"');
    let out = "";
    while (true) {
      if (pos >= n) fail("unterminated string");
      const c = text[pos];
      if (c === '"') {
        pos++;
        return out;
      }
      if (c === "\\") {
        if (pos + 1 >= n) fail("unterminated escape");
        const e = text[pos + 1];
        pos += 2;
        switch (e) {
          case '"': out += '"'; break;
          case "\\": out += "\\"; break;
          case "/": out += "/"; break;
          case "b": out += "\b"; break;
          case "f": out += "\f"; break;
          case "n": out += "\n"; break;
          case "r": out += "\r"; break;
          case "t": out += "\t"; break;
          case "u": {
            if (pos + 4 > n) fail("short \\u escape");
            let v = 0;
            for (let k = 0; k < 4; k++) {
              const h = hexValue(text[pos + k]);
              if (h < 0) fail("bad \\u escape");
              v = v * 16 + h;
            }
            out += String.fromCharCode(v);
            pos += 4;
            break;
          }
          default: fail("bad escape");
        }
      } else if (c.charCodeAt(0) < 0x20) {
        fail("control character in a string");
      } else {
        out += c;
        pos++;
      }
    }
  };
  const parseNumber = () => {
    const start = pos;
    const digits = () => {
      const s = pos;
      while (pos < n && isDigit(text[pos])) pos++;
      return pos - s;
    };
    if (pos < n && text[pos] === "-") pos++;
    if (pos < n && text[pos] === "0") pos++;
    else if (digits() === 0) fail("bad number");
    if (pos < n && text[pos] === ".") {
      pos++;
      if (digits() === 0) fail("bad fraction");
    }
    if (pos < n && (text[pos] === "e" || text[pos] === "E")) {
      pos++;
      if (pos < n && (text[pos] === "+" || text[pos] === "-")) pos++;
      if (digits() === 0) fail("bad exponent");
    }
    return Number(text.slice(start, pos));
  };
  const parseValue = (depth) => {
    skipWs();
    if (pos >= n) fail("unexpected end");
    const c = text[pos];
    if (c === "{") {
      const nextDepth = depth + 1;
      if (nextDepth > MAX_DEPTH) fail(`maximum nesting depth (${MAX_DEPTH}) exceeded`);
      pos++;
      skipWs();
      const o = Object.create(null);
      const keys = [];
      const seen = new Set();
      if (pos < n && text[pos] === "}") {
        pos++;
      } else {
        while (true) {
          skipWs();
          const k = parseString();
          if (seen.has(k)) fail(`duplicate member '${k}'`);
          seen.add(k);
          keys.push(k);
          skipWs();
          expect(":");
          o[k] = parseValue(nextDepth);
          skipWs();
          if (pos < n && text[pos] === ",") pos++;
          else {
            expect("}");
            break;
          }
        }
      }
      keyOrder.set(o, keys);
      return o;
    }
    if (c === "[") {
      const nextDepth = depth + 1;
      if (nextDepth > MAX_DEPTH) fail(`maximum nesting depth (${MAX_DEPTH}) exceeded`);
      pos++;
      skipWs();
      const a = [];
      if (pos < n && text[pos] === "]") {
        pos++;
      } else {
        while (true) {
          a.push(parseValue(nextDepth));
          skipWs();
          if (pos < n && text[pos] === ",") pos++;
          else {
            expect("]");
            break;
          }
        }
      }
      return a;
    }
    if (c === '"') return parseString();
    if (c === "t") return literal("true", true);
    if (c === "f") return literal("false", false);
    if (c === "n") return literal("null", null);
    if (c === "-" || isDigit(c)) return parseNumber();
    fail("unexpected character");
  };
  const value = parseValue(0);
  skipWs();
  if (pos !== n) fail("trailing content");
  return { value, keyOrder };
}

// ── the reader's shape helpers ───────────────────────────────────────────────────────────────
class Ctx {
  constructor(keyOrder) {
    this.unknown = [];
    this.keyOrder = keyOrder;
    this.nonCanonical = null;
  }
  keysOf(v) {
    return this.keyOrder.get(v) ?? Object.keys(v);
  }
  noteNonCanonical(msg) {
    if (this.nonCanonical === null) this.nonCanonical = msg;
  }
}
function obj(v, at) {
  if (v === null || typeof v !== "object" || Array.isArray(v)) refuse("shape-invalid", `${at}: expected an object`);
  return v;
}
/** Take the declared members of a record (with any omitted-when-undeclared tail members), noting any member it does not declare. */
function members(ctx, v, at, names, optional = []) {
  obj(v, at);
  const declared = optional.length === 0 ? names : [...names, ...optional];
  const docKeys = ctx.keysOf(v);
  for (const k of docKeys) if (!declared.includes(k)) ctx.unknown.push(`${at}.${k}`);
  for (const n of names) if (!Object.hasOwn(v, n)) refuse("shape-invalid", `${at}: member '${n}' is missing`);
  const expectedInOrder = declared.filter((k) => Object.hasOwn(v, k));
  const knownInDoc = docKeys.filter((k) => declared.includes(k));
  if (knownInDoc.length !== expectedInOrder.length || knownInDoc.some((k, i) => k !== expectedInOrder[i]))
    ctx.noteNonCanonical(`${at}: declared members are not in declaration order`);
  return v;
}
function checkMapOrder(ctx, at, keys) {
  for (let i = 1; i < keys.length; i++) {
    if (ordinal(keys[i - 1], keys[i]) >= 0) {
      ctx.noteNonCanonical(`${at}: map keys '${keys[i - 1]}' then '${keys[i]}' are not in ascending ordinal order`);
      return;
    }
  }
}
function str(v, at, { nonEmpty = false } = {}) {
  if (typeof v !== "string") refuse("shape-invalid", `${at}: expected a string`);
  if (!v.isWellFormed()) refuse("shape-invalid", `${at}: the string is not well-formed Unicode`);
  if (nonEmpty && v.length === 0) refuse("shape-invalid", `${at}: must not be empty`);
  return v;
}
const optStr = (v, at, o) => (v === null ? null : str(v, at, o));
function int(v, at, lo, hi) {
  if (!Number.isInteger(v)) refuse("shape-invalid", `${at}: expected an integer`);
  if (v < lo || v > hi) refuse("shape-invalid", `${at}: ${v} is outside ${lo}..${hi}`);
  return v;
}
function bool(v, at) {
  if (typeof v !== "boolean") refuse("shape-invalid", `${at}: expected a boolean`);
  return v;
}
function arr(v, at) {
  if (!Array.isArray(v)) refuse("shape-invalid", `${at}: expected an array`);
  return v;
}
function kindOf(v, at, known) {
  obj(v, at);
  if (!Object.hasOwn(v, "kind") || typeof v.kind !== "string") refuse("shape-invalid", `${at}.kind: expected a string`);
  if (!known.includes(v.kind)) refuse("kind-unknown", `${at}.kind: '${v.kind}' is not one of ${known.join(", ")}`);
  return v.kind;
}
function head(ctx, v, at, kind) {
  if (!Object.hasOwn(v, "kind") || v.kind !== kind) refuse("kind-unknown", `${at}.kind: expected '${kind}'`);
  if (!Object.hasOwn(v, "wireVersion")) refuse("shape-invalid", `${at}: member 'wireVersion' is missing`);
  if (!Number.isInteger(v.wireVersion)) refuse("shape-invalid", `${at}.wireVersion: expected an integer`);
  if (v.wireVersion !== WIRE_VERSION) refuse("version-unsupported", `${at}.wireVersion: ${v.wireVersion}`);
}

const FACT_ID = /^[0-9a-f]{64}$/;
const CONTENT_ADDRESS = /^sha256:[0-9a-f]{64}$/;
/** §4.5 the content-hash form, any algorithm. */
const CONTENT_HASH = /^[a-z0-9]+:(?:[0-9a-f]{2}){16,}$/;
/**
 * §5.3 what a series address is: a "contentAddress" (sha256: and 64 hex), a "hostKey" (any other
 * non-empty string that is not in the content-hash form and does not begin with sha256:), or null
 * for text that looks like a content hash and is not a sha256 content address.
 */
export function seriesAddressKind(address) {
  if (CONTENT_ADDRESS.test(address)) return "contentAddress";
  if (CONTENT_HASH.test(address) || address.startsWith("sha256:")) return null;
  return "hostKey";
}
export const DEFINITION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// ── §5 the Fact record ───────────────────────────────────────────────────────────────────────
const FACT_MEMBERS = ["kind", "wireVersion", "id", "subject", "metric", "value", "period", "asOf", "method", "evidence", "confidence", "supersedes", "disclosure"];

function readSubject(ctx, v, at) {
  members(ctx, v, at, ["hierarchy", "path"]);
  const hierarchy = str(v.hierarchy, `${at}.hierarchy`, { nonEmpty: true });
  for (const sep of ["/", "|"]) if (hierarchy.includes(sep)) refuse("token-invalid", `${at}.hierarchy: '${hierarchy}' contains '${sep}'`);
  const path = arr(v.path, `${at}.path`).map((p, i) => {
    const s = str(p, `${at}.path[${i}]`, { nonEmpty: true });
    for (const sep of [">", "|"]) if (s.includes(sep)) refuse("token-invalid", `${at}.path[${i}]: '${s}' contains '${sep}'`);
    return s;
  });
  return { hierarchy, path };
}

function readValue(ctx, v, at) {
  const kind = kindOf(v, at, ["scalar", "interval", "series", "distribution", "categorical", "absent"]);
  switch (kind) {
    case "scalar":
      members(ctx, v, at, ["kind", "value"]);
      parseDecimal(v.value, `${at}.value`);
      return { kind, value: v.value };
    case "interval": {
      members(ctx, v, at, ["kind", "low", "high"]);
      const lo = parseDecimal(v.low, `${at}.low`);
      const hi = parseDecimal(v.high, `${at}.high`);
      if (compareDecimal(lo, hi) > 0) refuse("interval-inverted", `${at}: low ${v.low} exceeds high ${v.high}`);
      return { kind, low: v.low, high: v.high };
    }
    case "series":
      members(ctx, v, at, ["kind", "address", "locator"]);
      str(v.address, `${at}.address`, { nonEmpty: true });
      if (seriesAddressKind(v.address) === null)
        refuse("shape-invalid", `${at}.address: '${v.address}' is in a content-hash form but is not a sha256 content address`);
      return { kind, address: v.address, locator: optStr(v.locator, `${at}.locator`, { nonEmpty: true }) };
    case "distribution": {
      members(ctx, v, at, ["kind", "buckets"]);
      const b = obj(v.buckets, `${at}.buckets`);
      const keys = ctx.keysOf(b);
      if (keys.length === 0) refuse("shape-invalid", `${at}.buckets: a distribution has at least one bucket`);
      checkMapOrder(ctx, `${at}.buckets`, keys);
      const buckets = new Map();
      for (const k of keys) {
        str(k, `${at}.buckets key`, { nonEmpty: true });
        if (k.includes("=") || k.includes(";")) refuse("token-invalid", `${at}.buckets: key '${k}' contains '=' or ';'`);
        parseDecimal(b[k], `${at}.buckets.${k}`);
        buckets.set(k, b[k]);
      }
      return { kind, buckets };
    }
    case "categorical":
      members(ctx, v, at, ["kind", "value"]);
      return { kind, value: str(v.value, `${at}.value`, { nonEmpty: true }) };
    case "absent":
      members(ctx, v, at, ["kind", "reason"]);
      return { kind, reason: str(v.reason, `${at}.reason`, { nonEmpty: true }) };
  }
}

function readPeriod(ctx, v, at) {
  members(ctx, v, at, ["from", "to", "label"]);
  const from = parseInstant(v.from, `${at}.from`);
  const to = parseInstant(v.to, `${at}.to`);
  if (from.ticks > to.ticks) refuse("period-inverted", `${at}: from ${v.from} is after to ${v.to}`);
  return { from, to, label: optStr(v.label, `${at}.label`, { nonEmpty: true }) };
}

function readMethod(ctx, v, at) {
  const kind = kindOf(v, at, ["computed", "humanAsserted", "imported"]);
  switch (kind) {
    case "computed": {
      members(ctx, v, at, ["kind", "operation", "version", "paramHash"]);
      const operation = str(v.operation, `${at}.operation`, { nonEmpty: true });
      const version = str(v.version, `${at}.version`, { nonEmpty: true });
      for (const [n, s] of [["operation", operation], ["version", version]])
        if (s.includes(":")) refuse("token-invalid", `${at}.${n}: '${s}' contains ':'`);
      return { kind, operation, version, paramHash: str(v.paramHash, `${at}.paramHash`) };
    }
    case "humanAsserted":
      members(ctx, v, at, ["kind", "principal"]);
      return { kind, principal: str(v.principal, `${at}.principal`, { nonEmpty: true }) };
    case "imported":
      members(ctx, v, at, ["kind", "certificate"]);
      return { kind, certificate: str(v.certificate, `${at}.certificate`, { nonEmpty: true }) };
  }
}

function readEvidence(ctx, v, at) {
  members(ctx, v, at, ["resultRef", "inputHashes", "triggerRef"]);
  return {
    resultRef: optStr(v.resultRef, `${at}.resultRef`, { nonEmpty: true }),
    inputHashes: arr(v.inputHashes, `${at}.inputHashes`).map((h, i) => str(h, `${at}.inputHashes[${i}]`, { nonEmpty: true })),
    triggerRef: optStr(v.triggerRef, `${at}.triggerRef`, { nonEmpty: true }),
  };
}

function readConfidence(ctx, v, at) {
  if (v === null) return null;
  members(ctx, v, at, ["value", "basis"]);
  parseDecimal(v.value, `${at}.value`);
  return { value: v.value, basis: optStr(v.basis, `${at}.basis`, { nonEmpty: true }) };
}

function readDisclosure(ctx, v, at) {
  const kind = kindOf(v, at, ["surfaceable", "internal", "restricted"]);
  if (kind === "restricted") {
    members(ctx, v, at, ["kind", "policy"]);
    return { kind, policy: str(v.policy, `${at}.policy`, { nonEmpty: true }) };
  }
  members(ctx, v, at, ["kind"]);
  return { kind };
}

function readMetricId(v, at) {
  const metric = str(v, at, { nonEmpty: true });
  if (metric.includes("|")) refuse("token-invalid", `${at}: '${metric}' contains '|'`);
  return metric;
}

function readFactRecord(ctx, v, at) {
  obj(v, at);
  head(ctx, v, at, "fact");
  members(ctx, v, at, FACT_MEMBERS);
  const id = str(v.id, `${at}.id`);
  if (!FACT_ID.test(id)) refuse("shape-invalid", `${at}.id: '${id}' is not 64 lower-case hex digits`);
  const fact = {
    id,
    subject: readSubject(ctx, v.subject, `${at}.subject`),
    metric: readMetricId(v.metric, `${at}.metric`),
    value: readValue(ctx, v.value, `${at}.value`),
    period: readPeriod(ctx, v.period, `${at}.period`),
    asOf: parseInstant(v.asOf, `${at}.asOf`),
    method: readMethod(ctx, v.method, `${at}.method`),
    evidence: readEvidence(ctx, v.evidence, `${at}.evidence`),
    confidence: readConfidence(ctx, v.confidence, `${at}.confidence`),
    supersedes: v.supersedes === null ? null : str(v.supersedes, `${at}.supersedes`),
    disclosure: readDisclosure(ctx, v.disclosure, `${at}.disclosure`),
  };
  if (fact.supersedes !== null && !FACT_ID.test(fact.supersedes))
    refuse("shape-invalid", `${at}.supersedes: '${fact.supersedes}' is not a fact id`);
  const computed = factId(fact);
  if (computed !== id) refuse("fact-id-mismatch", `${at}.id: states ${id}, the frame gives ${computed}`);
  return fact;
}

// ── §4 identity ──────────────────────────────────────────────────────────────────────────────
export const subjectRendering = (s) => `${s.hierarchy}/${s.path.join(">")}`;
export const periodRendering = (p) => `${identityInstant(p.from)}..${identityInstant(p.to)}`;
export function methodIdentity(m) {
  switch (m.kind) {
    case "computed":
      return `computed:${m.operation}:${m.version}:${m.paramHash}`;
    case "humanAsserted":
      return `asserted:${m.principal}`;
    case "imported":
      return `imported:${m.certificate}`;
  }
}
export function valueHashText(v) {
  switch (v.kind) {
    case "scalar":
      return `scalar:${v.value}`;
    case "interval":
      return `interval:${v.low}:${v.high}`;
    case "series":
      return `series:${v.address}`;
    case "distribution":
      return "dist:" + [...v.buckets.keys()].sort(ordinal).map((k) => `${k}=${v.buckets.get(k)}`).join(";");
    case "categorical":
      return `cat:${v.value}`;
    case "absent":
      return `absent:${v.reason}`;
  }
}
export const valueHash = (v) => sha256Hex(valueHashText(v));
export function effectiveInputs(f) {
  const declared = f.evidence.inputHashes;
  return f.method.kind === "humanAsserted" ? [valueHash(f.value), ...declared] : [...declared];
}
export function identityFields(f) {
  return [
    "fact",
    subjectRendering(f.subject),
    f.metric,
    periodRendering(f.period),
    methodIdentity(f.method),
    ...effectiveInputs(f).sort(ordinal),
  ];
}
export const factId = (f) => sha256Hex(frameText(identityFields(f)));

// ── §11 modelled facts ───────────────────────────────────────────────────────────────────────
export const MODEL_RUN_MODES = ["frozen", "extendedPreview", "refitPreview", "promoted"];
const MODELLED_FACT_MEMBERS = ["kind", "wireVersion", "id", "subject", "metric", "value", "period", "asOf", "model", "uncertainty", "evidence", "disclosure"];
const DEC_ZERO = { coefficient: 0n, scale: 0 };
const DEC_ONE = { coefficient: 1n, scale: 0 };

function readModelToken(v, at) {
  const s = str(v, at, { nonEmpty: true });
  if (s.includes("|")) refuse("token-invalid", `${at}: '${s}' contains '|'`);
  return s;
}

function readContentAddress(v, at) {
  const s = str(v, at, { nonEmpty: true });
  if (!CONTENT_ADDRESS.test(s)) refuse("shape-invalid", `${at}: '${s}' is not a sha256 content address`);
  return s;
}

function readModelProvenance(ctx, v, at) {
  members(ctx, v, at, ["modelId", "modelVersion", "specHash", "datasetVintageHash", "providerId", "runMode"]);
  const modelId = readModelToken(v.modelId, `${at}.modelId`);
  const modelVersion = readModelToken(v.modelVersion, `${at}.modelVersion`);
  const specHash = readContentAddress(v.specHash, `${at}.specHash`);
  const datasetVintageHash = readContentAddress(v.datasetVintageHash, `${at}.datasetVintageHash`);
  const providerId = readModelToken(v.providerId, `${at}.providerId`);
  const runMode = str(v.runMode, `${at}.runMode`);
  if (!MODEL_RUN_MODES.includes(runMode)) refuse("shape-invalid", `${at}.runMode: '${runMode}'`);
  return { modelId, modelVersion, specHash, datasetVintageHash, providerId, runMode };
}

function readModelUncertainty(ctx, v, at) {
  if (v === null) return null;
  members(ctx, v, at, ["standardError", "lower", "upper", "confidenceLevel", "distributionSummary", "method"]);
  let standardError = null;
  if (v.standardError !== null) {
    const se = parseDecimal(v.standardError, `${at}.standardError`);
    if (se.coefficient < 0n) refuse("decimal-invalid", `${at}.standardError: must not be negative`);
    standardError = v.standardError;
  }
  const lowerParsed = v.lower === null ? null : parseDecimal(v.lower, `${at}.lower`);
  const upperParsed = v.upper === null ? null : parseDecimal(v.upper, `${at}.upper`);
  let confidenceLevel = null;
  if (v.confidenceLevel !== null) {
    const cl = parseDecimal(v.confidenceLevel, `${at}.confidenceLevel`);
    if (compareDecimal(cl, DEC_ZERO) <= 0 || compareDecimal(cl, DEC_ONE) >= 0)
      refuse("decimal-invalid", `${at}.confidenceLevel: '${v.confidenceLevel}' must be strictly between 0 and 1`);
    confidenceLevel = v.confidenceLevel;
  }
  let distributionSummary = null;
  if (v.distributionSummary !== null) {
    const b = obj(v.distributionSummary, `${at}.distributionSummary`);
    const keys = ctx.keysOf(b);
    if (keys.length === 0) refuse("shape-invalid", `${at}.distributionSummary: must have at least one entry`);
    checkMapOrder(ctx, `${at}.distributionSummary`, keys);
    distributionSummary = new Map();
    for (const k of keys) {
      str(k, `${at}.distributionSummary key`, { nonEmpty: true });
      if (k.includes("=") || k.includes(";")) refuse("token-invalid", `${at}.distributionSummary: key '${k}' contains '=' or ';'`);
      parseDecimal(b[k], `${at}.distributionSummary.${k}`);
      distributionSummary.set(k, b[k]);
    }
  }
  const method = str(v.method, `${at}.method`, { nonEmpty: true });
  if ((lowerParsed === null) !== (upperParsed === null))
    refuse("shape-invalid", `${at}: lower and upper must either both be present or both be null`);
  if (lowerParsed !== null && compareDecimal(lowerParsed, upperParsed) > 0)
    refuse("interval-inverted", `${at}: lower ${v.lower} exceeds upper ${v.upper}`);
  if (confidenceLevel !== null && lowerParsed === null)
    refuse("shape-invalid", `${at}.confidenceLevel: requires lower and upper bounds`);
  return {
    standardError,
    lower: v.lower,
    upper: v.upper,
    confidenceLevel,
    distributionSummary,
    method,
  };
}

export function modelledIdentityFields(mf) {
  return [
    "modelled-fact",
    subjectRendering(mf.subject),
    mf.metric,
    periodRendering(mf.period),
    mf.model.modelId,
    mf.model.modelVersion,
    mf.model.specHash,
    mf.model.datasetVintageHash,
    mf.model.providerId,
    mf.model.runMode,
    valueHash(mf.value),
    ...[...mf.evidence.inputHashes].sort(ordinal),
  ];
}
export const modelledFactId = (mf) => sha256Hex(frameText(modelledIdentityFields(mf)));

function readModelledFactRecord(ctx, v, at) {
  obj(v, at);
  head(ctx, v, at, "modelled-fact");
  members(ctx, v, at, MODELLED_FACT_MEMBERS);
  const id = str(v.id, `${at}.id`);
  if (!FACT_ID.test(id)) refuse("shape-invalid", `${at}.id: '${id}' is not 64 lower-case hex digits`);
  const mf = {
    id,
    subject: readSubject(ctx, v.subject, `${at}.subject`),
    metric: readMetricId(v.metric, `${at}.metric`),
    value: readValue(ctx, v.value, `${at}.value`),
    period: readPeriod(ctx, v.period, `${at}.period`),
    asOf: parseInstant(v.asOf, `${at}.asOf`),
    model: readModelProvenance(ctx, v.model, `${at}.model`),
    uncertainty: readModelUncertainty(ctx, v.uncertainty, `${at}.uncertainty`),
    evidence: readEvidence(ctx, v.evidence, `${at}.evidence`),
    disclosure: readDisclosure(ctx, v.disclosure, `${at}.disclosure`),
  };
  const computed = modelledFactId(mf);
  if (computed !== id) refuse("fact-id-mismatch", `${at}.id: states ${id}, the frame gives ${computed}`);
  return mf;
}

function subjectTree(s) {
  return new Rec([["hierarchy", s.hierarchy], ["path", s.path]]);
}
function periodTree(p) {
  return new Rec([["from", p.from.text], ["to", p.to.text], ["label", p.label]]);
}
function evidenceTree(e) {
  return new Rec([["resultRef", e.resultRef], ["inputHashes", e.inputHashes], ["triggerRef", e.triggerRef]]);
}
function disclosureTree(d) {
  return d.kind === "restricted" ? new Rec([["kind", "restricted"], ["policy", d.policy]]) : new Rec([["kind", d.kind]]);
}

export function modelledFactValueTree(mf) {
  const model = new Rec([
    ["modelId", mf.model.modelId],
    ["modelVersion", mf.model.modelVersion],
    ["specHash", mf.model.specHash],
    ["datasetVintageHash", mf.model.datasetVintageHash],
    ["providerId", mf.model.providerId],
    ["runMode", mf.model.runMode],
  ]);
  const u = mf.uncertainty;
  const uncertainty =
    u === null
      ? null
      : new Rec([
          ["standardError", u.standardError],
          ["lower", u.lower],
          ["upper", u.upper],
          ["confidenceLevel", u.confidenceLevel],
          ["distributionSummary", u.distributionSummary === null ? null : new Map(u.distributionSummary)],
          ["method", u.method],
        ]);
  return new Rec([
    ["kind", "modelled-fact"],
    ["wireVersion", WIRE_VERSION],
    ["id", mf.id],
    ["subject", subjectTree(mf.subject)],
    ["metric", mf.metric],
    ["value", valueTree(mf.value)],
    ["period", periodTree(mf.period)],
    ["asOf", mf.asOf.text],
    ["model", model],
    ["uncertainty", uncertainty],
    ["evidence", evidenceTree(mf.evidence)],
    ["disclosure", disclosureTree(mf.disclosure)],
  ]);
}
/** §6.1 the lineage key: the four renderings joined by `|`; and its digest, what a store indexes. */
export const lineageKey = (f) => [subjectRendering(f.subject), f.metric, periodRendering(f.period), methodIdentity(f.method)].join("|");
export const lineageDigest = (f) => sha256Hex(lineageKey(f));
export const sameLineage = (a, b) => lineageKey(a) === lineageKey(b);

// ── the canonical form of each record (§5, §7) ───────────────────────────────────────────────
export function valueTree(v) {
  switch (v.kind) {
    case "scalar":
      return new Rec([["kind", "scalar"], ["value", v.value]]);
    case "interval":
      return new Rec([["kind", "interval"], ["low", v.low], ["high", v.high]]);
    case "series":
      return new Rec([["kind", "series"], ["address", v.address], ["locator", v.locator]]);
    case "distribution":
      return new Rec([["kind", "distribution"], ["buckets", new Map(v.buckets)]]);
    case "categorical":
      return new Rec([["kind", "categorical"], ["value", v.value]]);
    case "absent":
      return new Rec([["kind", "absent"], ["reason", v.reason]]);
  }
}
export function factValueTree(f) {
  const m = f.method;
  const method =
    m.kind === "computed"
      ? new Rec([["kind", "computed"], ["operation", m.operation], ["version", m.version], ["paramHash", m.paramHash]])
      : m.kind === "humanAsserted"
        ? new Rec([["kind", "humanAsserted"], ["principal", m.principal]])
        : new Rec([["kind", "imported"], ["certificate", m.certificate]]);
  return new Rec([
    ["kind", "fact"],
    ["wireVersion", WIRE_VERSION],
    ["id", f.id],
    ["subject", subjectTree(f.subject)],
    ["metric", f.metric],
    ["value", valueTree(f.value)],
    ["period", periodTree(f.period)],
    ["asOf", f.asOf.text],
    ["method", method],
    ["evidence", evidenceTree(f.evidence)],
    ["confidence", f.confidence === null ? null : new Rec([["value", f.confidence.value], ["basis", f.confidence.basis]])],
    ["supersedes", f.supersedes],
    ["disclosure", disclosureTree(f.disclosure)],
  ]);
}

// ── §7 definitions and registries ────────────────────────────────────────────────────────────
const DIRECTIONS = ["higherIsBetter", "lowerIsBetter", "neutral"];
const STYLES = ["verbatim", "number", "percent", "currency"];

function readDefinitionId(v, at) {
  const id = str(v, at, { nonEmpty: true });
  if (!DEFINITION_ID.test(id)) refuse("token-invalid", `${at}: '${id}' is not a definition id`);
  return id;
}

function readMetricDefinition(ctx, v, at) {
  obj(v, at);
  head(ctx, v, at, "metricDefinition");
  members(
    ctx,
    v,
    at,
    ["kind", "wireVersion", "id", "name", "unit", "dimensionality", "direction", "displayFormat", "staleness", "producingOperation", "canonicalMethod", "rollUp", "context"],
    ["temporalRollUp"],
  );
  const def = {
    id: readDefinitionId(v.id, `${at}.id`),
    name: str(v.name, `${at}.name`, { nonEmpty: true }),
    unit: str(v.unit, `${at}.unit`),
    dimensionality: str(v.dimensionality, `${at}.dimensionality`, { nonEmpty: true }),
    direction: str(v.direction, `${at}.direction`),
    producingOperation: optStr(v.producingOperation, `${at}.producingOperation`, { nonEmpty: true }),
    canonicalMethod: optStr(v.canonicalMethod, `${at}.canonicalMethod`, { nonEmpty: true }),
    context: optStr(v.context, `${at}.context`, { nonEmpty: true }),
  };
  if (!DIRECTIONS.includes(def.direction)) refuse("shape-invalid", `${at}.direction: '${def.direction}'`);
  const why = unitTextViolation(def.unit);
  if (why) refuse("unit-invalid", `${at}.unit: ${why}`);
  // displayFormat
  const fmt = members(ctx, v.displayFormat, `${at}.displayFormat`, ["style", "fractionDigits", "grouping"]);
  const style = str(fmt.style, `${at}.displayFormat.style`);
  if (!STYLES.includes(style)) refuse("shape-invalid", `${at}.displayFormat.style: '${style}'`);
  const fractionDigits = fmt.fractionDigits === null ? null : int(fmt.fractionDigits, `${at}.displayFormat.fractionDigits`, 0, 28);
  const grouping = bool(fmt.grouping, `${at}.displayFormat.grouping`);
  if (style === "verbatim" && (fractionDigits !== null || grouping))
    refuse("display-format-invalid", `${at}.displayFormat: 'verbatim' carries no fraction digits and no grouping`);
  if (style !== "verbatim" && fractionDigits === null)
    refuse("display-format-invalid", `${at}.displayFormat: '${style}' states its fraction digits`);
  if (style === "currency" && currencyOf(def.unit) === null)
    refuse("display-format-invalid", `${at}.displayFormat: 'currency' needs a unit that is one currency, and '${def.unit}' is not`);
  def.displayFormat = { style, fractionDigits, grouping };
  // staleness
  const sk = kindOf(v.staleness, `${at}.staleness`, ["freshFor", "untilSuperseded", "untilUpstreamChange"]);
  if (sk === "freshFor") {
    members(ctx, v.staleness, `${at}.staleness`, ["kind", "windowSeconds"]);
    def.staleness = { kind: sk, windowSeconds: int(v.staleness.windowSeconds, `${at}.staleness.windowSeconds`, 1, 2147483647) };
  } else {
    members(ctx, v.staleness, `${at}.staleness`, ["kind"]);
    def.staleness = { kind: sk };
  }
  // rollUp
  if (v.rollUp === null) def.rollUp = null;
  else {
    const rk = kindOf(v.rollUp, `${at}.rollUp`, ["additive", "nonAdditive"]);
    if (rk === "additive") {
      members(ctx, v.rollUp, `${at}.rollUp`, ["kind", "tolerance"]);
      const t = parseDecimal(v.rollUp.tolerance, `${at}.rollUp.tolerance`);
      if (t.coefficient < 0n) refuse("decimal-invalid", `${at}.rollUp.tolerance: a tolerance is not negative`);
      def.rollUp = { kind: rk, tolerance: v.rollUp.tolerance };
    } else {
      members(ctx, v.rollUp, `${at}.rollUp`, ["kind"]);
      def.rollUp = { kind: rk };
    }
  }
  // temporalRollUp (omitted when undeclared; never null)
  if (!Object.hasOwn(v, "temporalRollUp")) def.temporalRollUp = null;
  else {
    const tk = kindOf(v.temporalRollUp, `${at}.temporalRollUp`, ["additive", "nonAdditive"]);
    members(ctx, v.temporalRollUp, `${at}.temporalRollUp`, ["kind"]);
    def.temporalRollUp = { kind: tk };
  }
  return def;
}

export function metricDefinitionTree(d) {
  const st = d.staleness;
  const staleness = st.kind === "freshFor" ? new Rec([["kind", "freshFor"], ["windowSeconds", st.windowSeconds]]) : new Rec([["kind", st.kind]]);
  const rollUp =
    d.rollUp === null ? null : d.rollUp.kind === "additive" ? new Rec([["kind", "additive"], ["tolerance", d.rollUp.tolerance]]) : new Rec([["kind", "nonAdditive"]]);
  const pairs = [
    ["kind", "metricDefinition"],
    ["wireVersion", WIRE_VERSION],
    ["id", d.id],
    ["name", d.name],
    ["unit", d.unit],
    ["dimensionality", d.dimensionality],
    ["direction", d.direction],
    ["displayFormat", new Rec([["style", d.displayFormat.style], ["fractionDigits", d.displayFormat.fractionDigits], ["grouping", d.displayFormat.grouping]])],
    ["staleness", staleness],
    ["producingOperation", d.producingOperation],
    ["canonicalMethod", d.canonicalMethod],
    ["rollUp", rollUp],
    ["context", d.context],
  ];
  if (d.temporalRollUp !== null && d.temporalRollUp !== undefined)
    pairs.push(["temporalRollUp", new Rec([["kind", d.temporalRollUp.kind]])]);
  return new Rec(pairs);
}

function readSubjectDefinition(ctx, v, at) {
  obj(v, at);
  head(ctx, v, at, "subjectDefinition");
  members(ctx, v, at, ["kind", "wireVersion", "id", "name", "levels", "calendar"]);
  const levels = arr(v.levels, `${at}.levels`).map((l, i) => str(l, `${at}.levels[${i}]`, { nonEmpty: true }));
  if (levels.length === 0) refuse("shape-invalid", `${at}.levels: a hierarchy has at least one level`);
  return {
    id: readDefinitionId(v.id, `${at}.id`),
    name: str(v.name, `${at}.name`, { nonEmpty: true }),
    levels,
    calendar: optStr(v.calendar, `${at}.calendar`, { nonEmpty: true }),
  };
}
export const subjectDefinitionTree = (d) =>
  new Rec([["kind", "subjectDefinition"], ["wireVersion", WIRE_VERSION], ["id", d.id], ["name", d.name], ["levels", d.levels], ["calendar", d.calendar]]);

function readRegistry(ctx, v, at, kind, member, readOne) {
  obj(v, at);
  head(ctx, v, at, kind);
  members(ctx, v, at, ["kind", "wireVersion", member]);
  const items = arr(v[member], `${at}.${member}`).map((x, i) => readOne(ctx, x, `${at}.${member}[${i}]`));
  for (let i = 1; i < items.length; i++)
    if (ordinal(items[i - 1].id, items[i].id) >= 0)
      refuse("registry-unordered", `${at}.${member}: '${items[i - 1].id}' then '${items[i].id}' — ids are unique and ascend ordinally`);
  return items;
}

// ── §6 laws over a history ───────────────────────────────────────────────────────────────────
function readHistory(ctx, v, at) {
  obj(v, at);
  head(ctx, v, at, "factHistory");
  members(ctx, v, at, ["kind", "wireVersion", "facts"]);
  const facts = arr(v.facts, `${at}.facts`).map((f, i) => readFactRecord(ctx, f, `${at}.facts[${i}]`));
  checkHistory(facts, at);
  return facts;
}

/** L1 and L3, read in acceptance order. L2 is each fact's own id check. */
export function checkHistory(facts, at = "history") {
  const seen = new Map();
  const heads = new Map(); // lineage key -> the lineage's current head
  facts.forEach((f, i) => {
    const where = `${at}.facts[${i}]`;
    if (seen.has(f.id)) refuse("history-id-repeated", `${where}: id ${f.id} was accepted at facts[${seen.get(f.id)}]`);
    seen.set(f.id, i);
    const key = lineageKey(f);
    const current = heads.get(key);
    if (f.supersedes !== null) {
      const p = facts.slice(0, i).find((g) => g.id === f.supersedes);
      if (!p) refuse("supersedes-unknown", `${where}: supersedes ${f.supersedes}, which no earlier fact is`);
      if (!sameLineage(p, f)) refuse("supersedes-cross-lineage", `${where}: supersedes a fact of another lineage`);
      if (!(f.asOf.ticks > p.asOf.ticks)) refuse("supersedes-not-later", `${where}: asOf ${f.asOf.text} does not exceed ${p.asOf.text}`);
      if (current.id !== p.id) refuse("supersedes-not-head", `${where}: supersedes ${p.id}, and its lineage's head is ${current.id}`);
    } else if (current) {
      refuse("supersedes-missing", `${where}: its lineage's head is ${current.id}, and it supersedes nothing`);
    }
    heads.set(key, f);
  });
}

/** §6.4 L4: the facts visible at `t`. */
export function visibleAt(facts, ticks) {
  return facts
    .filter((f) => f.asOf.ticks <= ticks && !facts.some((g) => g.supersedes === f.id && g.asOf.ticks <= ticks))
    .map((f) => f.id)
    .sort(ordinal);
}

/** §6.5 / §6.6 forecastness and freshness. */
export const isForecast = (f) => f.period.to.ticks > f.asOf.ticks;
export function isFresh(staleness, f, current, atTicks) {
  if (staleness.kind === "freshFor") return atTicks <= f.asOf.ticks + BigInt(staleness.windowSeconds) * 10000000n;
  return current;
}

function readStaleness(ctx, v, at) {
  const sk = kindOf(v, at, ["freshFor", "untilSuperseded", "untilUpstreamChange"]);
  if (sk === "freshFor") {
    members(ctx, v, at, ["kind", "windowSeconds"]);
    return { kind: sk, windowSeconds: int(v.windowSeconds, `${at}.windowSeconds`, 1, 2147483647) };
  }
  members(ctx, v, at, ["kind"]);
  return { kind: sk };
}

// ── top-level documents ──────────────────────────────────────────────────────────────────────
export const DOCUMENT_KINDS = [
  "fact",
  "modelled-fact",
  "metricDefinition",
  "subjectDefinition",
  "metricRegistry",
  "subjectRegistry",
  "factHistory",
  "asOfView",
  "factStatus",
  "renderedValue",
  "claimTree",
  "claimCertificate",
];

function readDocumentAs(bytes, expectedKind) {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) refuse("not-canonical", "a byte-order mark");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    refuse("not-canonical", "the bytes are not UTF-8");
  }
  const { value: raw, keyOrder } = parseJson(text);
  const ctx = new Ctx(keyOrder);
  const kind = kindOf(raw, "$", expectedKind === null ? DOCUMENT_KINDS : [expectedKind]);
  let value, tree;
  switch (kind) {
    case "fact":
      value = readFactRecord(ctx, raw, "$");
      tree = factValueTree(value);
      break;
    case "modelled-fact":
      value = readModelledFactRecord(ctx, raw, "$");
      tree = modelledFactValueTree(value);
      break;
    case "metricDefinition":
      value = readMetricDefinition(ctx, raw, "$");
      tree = metricDefinitionTree(value);
      break;
    case "subjectDefinition":
      value = readSubjectDefinition(ctx, raw, "$");
      tree = subjectDefinitionTree(value);
      break;
    case "metricRegistry":
      value = readRegistry(ctx, raw, "$", "metricRegistry", "metrics", readMetricDefinition);
      tree = new Rec([["kind", "metricRegistry"], ["wireVersion", WIRE_VERSION], ["metrics", value.map(metricDefinitionTree)]]);
      break;
    case "subjectRegistry":
      value = readRegistry(ctx, raw, "$", "subjectRegistry", "subjects", readSubjectDefinition);
      tree = new Rec([["kind", "subjectRegistry"], ["wireVersion", WIRE_VERSION], ["subjects", value.map(subjectDefinitionTree)]]);
      break;
    case "factHistory":
      value = readHistory(ctx, raw, "$");
      tree = historyTree(value);
      break;
    case "asOfView": {
      obj(raw, "$");
      head(ctx, raw, "$", "asOfView");
      members(ctx, raw, "$", ["kind", "wireVersion", "at", "history", "visible"]);
      const at = parseInstant(raw.at, "$.at");
      const history = readHistory(ctx, raw.history, "$.history");
      const visible = arr(raw.visible, "$.visible").map((x, i) => str(x, `$.visible[${i}]`));
      const derived = visibleAt(history, at.ticks);
      if (derived.join(",") !== visible.join(","))
        refuse("view-mismatch", `$.visible: states [${visible.join(", ")}], the history gives [${derived.join(", ")}] at ${at.text}`);
      value = { at, history, visible };
      tree = new Rec([["kind", "asOfView"], ["wireVersion", WIRE_VERSION], ["at", at.text], ["history", historyTree(history)], ["visible", visible]]);
      break;
    }
    case "factStatus": {
      obj(raw, "$");
      head(ctx, raw, "$", "factStatus");
      members(ctx, raw, "$", ["kind", "wireVersion", "fact", "staleness", "current", "at", "forecast", "fresh"]);
      const fact = readFactRecord(ctx, raw.fact, "$.fact");
      const staleness = readStaleness(ctx, raw.staleness, "$.staleness");
      const current = bool(raw.current, "$.current");
      const at = parseInstant(raw.at, "$.at");
      const forecast = bool(raw.forecast, "$.forecast");
      const fresh = bool(raw.fresh, "$.fresh");
      if (forecast !== isForecast(fact)) refuse("status-mismatch", `$.forecast: states ${forecast}, the fact gives ${isForecast(fact)}`);
      const derivedFresh = isFresh(staleness, fact, current, at.ticks);
      if (fresh !== derivedFresh) refuse("status-mismatch", `$.fresh: states ${fresh}, the policy gives ${derivedFresh}`);
      value = { fact, staleness, current, at, forecast, fresh };
      tree = statusTree(value);
      break;
    }
    case "renderedValue": {
      obj(raw, "$");
      head(ctx, raw, "$", "renderedValue");
      members(ctx, raw, "$", ["kind", "wireVersion", "rule", "metric", "value", "text"]);
      if (!Number.isInteger(raw.rule)) refuse("shape-invalid", "$.rule: expected an integer");
      if (raw.rule !== RENDERING_RULE) refuse("version-unsupported", `$.rule: rendering rule ${raw.rule}`);
      const metric = raw.metric === null ? null : readMetricDefinition(ctx, raw.metric, "$.metric");
      const v = readValue(ctx, raw.value, "$.value");
      const text = str(raw.text, "$.text");
      const derived = renderValue(metric, v);
      if (text !== derived) refuse("rendering-mismatch", `$.text: states '${text}', rule ${RENDERING_RULE} gives '${derived}'`);
      value = { rule: raw.rule, metric, value: v, text };
      tree = renderedValueTree(value);
      break;
    }
    case "claimTree":
      value = readClaimTreeRecord(ctx, raw, "$");
      tree = claimTreeValueTree(value);
      break;
    case "claimCertificate":
      value = readClaimCertificateRecord(ctx, raw, "$");
      tree = claimCertificateValueTree(value);
      break;
  }
  if (ctx.nonCanonical !== null) refuse("not-canonical", ctx.nonCanonical);
  if (ctx.unknown.length === 0 && encode(tree) !== text)
    refuse("not-canonical", "the bytes are not the canonical encoding of the document they read as");
  return { kind, value, tree, unknown: ctx.unknown };
}

/**
 * Read a document's bytes. Returns { kind, value, tree, unknown } or throws a Refusal. `tree` is
 * the canonical value tree of what was read; for a document with no unknown member its encoding
 * must equal the bytes (§3.2), and is checked here.
 */
export const readDocument = (bytes) => readDocumentAs(bytes, null);
/** Read a document that MUST be an observed `fact` (§5, §11.6). Refuses any other kind with `kind-unknown`. */
export const readFactDocument = (bytes) => readDocumentAs(bytes, "fact");
/** Read a document that MUST be a `modelled-fact` (§11, §11.6). Refuses any other kind with `kind-unknown`. */
export const readModelledFactDocument = (bytes) => readDocumentAs(bytes, "modelled-fact");
/** Read a document that MUST be a `claimTree` (§12.3, §12.6). Refuses any other kind with `kind-unknown`. */
export const readClaimTreeDocument = (bytes) => readDocumentAs(bytes, "claimTree");
/** Read a document that MUST be a `claimCertificate` (§12.5, §12.6). Refuses any other kind with `kind-unknown`. */
export const readClaimCertificateDocument = (bytes) => readDocumentAs(bytes, "claimCertificate");

export const historyTree = (facts) => new Rec([["kind", "factHistory"], ["wireVersion", WIRE_VERSION], ["facts", facts.map(factValueTree)]]);
export function statusTree(s) {
  const st = s.staleness;
  const staleness = st.kind === "freshFor" ? new Rec([["kind", "freshFor"], ["windowSeconds", st.windowSeconds]]) : new Rec([["kind", st.kind]]);
  return new Rec([
    ["kind", "factStatus"],
    ["wireVersion", WIRE_VERSION],
    ["fact", factValueTree(s.fact)],
    ["staleness", staleness],
    ["current", s.current],
    ["at", s.at.text],
    ["forecast", s.forecast],
    ["fresh", s.fresh],
  ]);
}

/** §7.5 the definition digest: `sha256:` over a definition or registry document's canonical bytes. */
export const definitionDigest = (bytes) => "sha256:" + sha256HexOfBytes(bytes);

// ── §7.2 unit text: Core's canonical unit text, checked by a second reader ───────────────────
// This answers one question — is this text the canonical text of a unit in Core's algebra? — so
// that a host's unit reader and this one agreeing on the corpus is evidence, not a shared accident.
const UNIT_ATOMS = new Map([
  ...["m", "g", "s", "A", "K", "mol", "cd", "rad", "sr", "Hz", "N", "Pa", "J", "W", "C", "V", "F", "Ohm", "S", "Wb", "T", "H", "lm", "lx", "Bq", "Gy", "Sv", "kat", "L", "t", "bar"].map((a) => [a, true]),
  ...["min", "h", "d", "wk", "a", "%", "[ppm]", "[ppb]", "[in_i]", "[ft_i]", "[yd_i]", "[mi_i]", "[lb_av]", "[oz_av]"].map((a) => [a, false]),
]);
const UNIT_ALIASES = new Map([["l", "L"]]);
const UNIT_PREFIXES = ["da", "Y", "Z", "E", "P", "T", "G", "M", "k", "h", "d", "c", "m", "u", "n", "p", "f", "a", "z", "y"];
const NOT_CURRENCIES = new Set(["[CFU]", "[PFU]", "[FFU]", "[BAU]", "[PNU]", "[FEU]", "[ELU]"]);
const isCurrencyAtom = (s) => /^\[[A-Z]{3}\]$/.test(s) && !NOT_CURRENCIES.has(s);

function unitAtom(token) {
  const whole = UNIT_ALIASES.get(token) ?? token;
  if (UNIT_ATOMS.has(whole)) return [whole, ""];
  if (isCurrencyAtom(token)) return [token, ""];
  for (const prefix of UNIT_PREFIXES) {
    if (!token.startsWith(prefix) || token.length === prefix.length) continue;
    const rest = UNIT_ALIASES.get(token.slice(prefix.length)) ?? token.slice(prefix.length);
    const metric = UNIT_ATOMS.has(rest) ? UNIT_ATOMS.get(rest) : isCurrencyAtom(rest);
    if (metric) return [rest, prefix];
    if (UNIT_ATOMS.has(rest)) return null;
  }
  return null;
}

export function parseUnit(text) {
  let pos = 0;
  const add = (into, key, e) => into.set(key, (into.get(key) ?? 0) + e);
  const term = (closing) => {
    const acc = new Map();
    let sign = 1;
    if (text[pos] === "/") {
      sign = -1;
      pos += 1;
    }
    for (;;) {
      for (const [k, e] of component()) add(acc, k, sign * e);
      if (pos === text.length || text[pos] === closing) return acc;
      if (text[pos] === ".") sign = 1;
      else if (text[pos] === "/") sign = -1;
      else throw new Error(`unexpected '${text[pos]}' at ${pos}`);
      pos += 1;
    }
  };
  const component = () => {
    if (text[pos] === "(") {
      pos += 1;
      const inner = term(")");
      if (text[pos] !== ")") throw new Error(`unclosed '(' at ${pos}`);
      pos += 1;
      return inner;
    }
    if (/[0-9]/.test(text[pos] ?? "")) {
      const start = pos;
      while (/[0-9*^]/.test(text[pos] ?? "")) pos += 1;
      if (text.slice(start, pos) !== "1") throw new Error(`a numeric factor at ${start}`);
      return new Map();
    }
    const start = pos;
    while (pos < text.length) {
      if (text[pos] === "[") {
        const close = text.indexOf("]", pos);
        if (close < 0) throw new Error(`unclosed '[' at ${pos}`);
        pos = close + 1;
      } else if (/[A-Za-z%]/.test(text[pos])) pos += 1;
      else break;
    }
    const token = text.slice(start, pos);
    if (token === "") throw new Error(`expected a unit at ${pos}`);
    const atom = unitAtom(token);
    if (!atom) throw new Error(`'${token}' is not an admitted unit`);
    const expStart = pos;
    if (text[pos] === "+" || text[pos] === "-") pos += 1;
    const digitsStart = pos;
    while (/[0-9]/.test(text[pos] ?? "")) pos += 1;
    let e = 1;
    if (pos > expStart) {
      if (pos === digitsStart) throw new Error(`a sign with no exponent at ${expStart}`);
      e = Number(text.slice(expStart, pos));
      if (!Number.isSafeInteger(e) || Math.abs(e) > 2147483647) throw new Error(`exponent out of range at ${expStart}`);
    }
    return new Map(e === 0 ? [] : [[atom[0] + "|" + atom[1], e]]);
  };
  if (text.length === 0) throw new Error("empty");
  const factors = new Map();
  for (const [k, e] of term(undefined)) add(factors, k, e);
  if (pos !== text.length) throw new Error(`unexpected '${text[pos]}' at ${pos}`);
  return factors;
}

export function renderUnit(factors) {
  const ordered = [...factors]
    .filter(([, e]) => e !== 0)
    .map(([k, e]) => [...k.split("|"), e])
    .sort((a, b) => ordinal(a[0], b[0]) || ordinal(a[1], b[1]));
  const text = ([symbol, prefix, e]) => prefix + symbol + (Math.abs(e) === 1 ? "" : String(Math.abs(e)));
  const up = ordered.filter(([, , e]) => e > 0).map(text);
  const down = ordered.filter(([, , e]) => e < 0).map(text);
  return up.length === 0 && down.length === 0 ? "1" : up.join(".") + down.map((t) => "/" + t).join("");
}

export function unitTextViolation(text) {
  let factors;
  try {
    factors = parseUnit(text);
  } catch (error) {
    return `'${text}' is not a unit: ${error.message}`;
  }
  const canonical = renderUnit(factors);
  return canonical === text ? null : `'${text}' is not canonical unit text; the unit is written '${canonical}'`;
}

/** The currency a unit is, when it is exactly one currency factor (optionally prefixed) to the first power. */
export function currencyOf(unitText) {
  let factors;
  try {
    factors = [...parseUnit(unitText)].filter(([, e]) => e !== 0);
  } catch {
    return null;
  }
  if (factors.length !== 1 || factors[0][1] !== 1) return null;
  const [symbol] = factors[0][0].split("|");
  return isCurrencyAtom(symbol) ? symbol : null;
}

// ── §10 the rendering standard, rule 1 ───────────────────────────────────────────────────────
export const RENDERING_RULE = 1;
/** §10.4 the currency prefixes — the whole table; any other code is written as itself and a space. */
export const CURRENCY_SYMBOLS = new Map([
  ["AUD", "A$"], ["BRL", "R$"], ["CAD", "CA$"], ["CNY", "CN¥"], ["EUR", "€"], ["GBP", "£"], ["HKD", "HK$"], ["ILS", "₪"],
  ["INR", "₹"], ["JPY", "¥"], ["KRW", "₩"], ["MXN", "MX$"], ["NZD", "NZ$"], ["PHP", "₱"], ["TWD", "NT$"], ["USD", "$"], ["VND", "₫"],
]);
const currencyPrefix = (code) => CURRENCY_SYMBOLS.get(code) ?? code + " ";

/** The currency a unit is, as { code, prefix } (`k[GBP]` is { code: "GBP", prefix: "k" }), or null. */
export function currencyParts(unitText) {
  let factors;
  try {
    factors = [...parseUnit(unitText)].filter(([, e]) => e !== 0);
  } catch {
    return null;
  }
  if (factors.length !== 1 || factors[0][1] !== 1) return null;
  const [symbol, prefix] = factors[0][0].split("|");
  return isCurrencyAtom(symbol) ? { code: symbol.slice(1, 4), prefix } : null;
}

/** §10.2 the value moved `shiftLeft` places left, rounded half away from zero to `digits` places. */
function rounded(text, shiftLeft, digits) {
  const { coefficient, scale } = parseDecimal(text, "value");
  const negative = coefficient < 0n;
  const magnitude = negative ? -coefficient : coefficient;
  const e = digits + shiftLeft - scale;
  let q;
  if (e >= 0) q = magnitude * 10n ** BigInt(e);
  else {
    const divisor = 10n ** BigInt(-e);
    q = magnitude / divisor;
    if ((magnitude % divisor) * 2n >= divisor) q += 1n;
  }
  return { negative: negative && q !== 0n, q };
}

/** §10.2 the digits of `q` at `digits` places: `.` before the fraction, `,` between groups of three. */
function digitsText(q, digits, grouping) {
  const t = q.toString().padStart(digits + 1, "0");
  let whole = t.slice(0, t.length - digits);
  const fraction = t.slice(t.length - digits);
  if (grouping && whole.length > 3) {
    const first = whole.length % 3;
    const parts = first > 0 ? [whole.slice(0, first)] : [];
    for (let i = first; i < whole.length; i += 3) parts.push(whole.slice(i, i + 3));
    whole = parts.join(",");
  }
  return digits === 0 ? whole : whole + "." + fraction;
}

/** §10.3 one quantity under a display format, for a metric in `unitText`. */
export function renderQuantity(text, format, unitText) {
  const { style, fractionDigits: n, grouping } = format;
  switch (style) {
    case "verbatim":
      return text;
    case "number": {
      const r = rounded(text, 0, n);
      return (r.negative ? "-" : "") + digitsText(r.q, n, grouping);
    }
    case "percent": {
      const r = rounded(text, 2, n);
      return (r.negative ? "-" : "") + digitsText(r.q, n, grouping) + "%";
    }
    case "currency": {
      const r = rounded(text, 0, n);
      const c = currencyParts(unitText);
      return (r.negative ? "-" : "") + currencyPrefix(c.code) + digitsText(r.q, n, grouping) + c.prefix;
    }
  }
}

/** §10.5 a value shown as its metric declares, or every quantity verbatim with no metric. */
export function renderValue(metric, v) {
  const q = (t) => (metric === null ? t : renderQuantity(t, metric.displayFormat, metric.unit));
  switch (v.kind) {
    case "scalar":
      return q(v.value);
    case "interval":
      return `${q(v.low)} to ${q(v.high)}`;
    case "series":
      return `series ${v.address}`;
    case "distribution":
      return [...v.buckets.keys()].sort(ordinal).map((k) => `${k}: ${q(v.buckets.get(k))}`).join("; ");
    case "categorical":
      return v.value;
    case "absent":
      return `absent (${v.reason})`;
  }
}

export const renderedValueTree = (r) =>
  new Rec([
    ["kind", "renderedValue"],
    ["wireVersion", WIRE_VERSION],
    ["rule", r.rule],
    ["metric", r.metric === null ? null : metricDefinitionTree(r.metric)],
    ["value", valueTree(r.value)],
    ["text", r.text],
  ]);

// ── §12 epistemic claims and claim certificates ──────────────────────────────────────────────
export const CLAIM_CERTIFICATE_SCHEME = "claim-certificate-sha256-v1";
export const EPISTEMIC_RUNGS = ["observation", "comparison", "association", "quasiExperimental", "causal"];
export const CLAIM_VERB_CLASSES = [
  "observed",
  "compared",
  "associated",
  "attributedQuasiExperimental",
  "caused",
  "drove",
  "lifted",
];
export const WINDOW_COMPLETENESS = ["complete", "partialWtd", "partialMtd", "partialQtd", "partialYtd"];
export const ROLLUP_AXIS_LAWS = ["additive", "nonAdditive"];
export const CLAIM_QUALIFIERS = ["partialWindow", "fxConverted", "weighted"];
export const RENDERED_SIGNS = ["unsigned", "explicitPlus", "minus", "accountingParens"];
export const COMPARISON_SCALES = ["absoluteDifference", "relativePercent", "percentagePoints", "basisPoints"];
export const COMPARISON_DIRECTIONS = ["increase", "decrease", "unchanged"];
export const AGGREGATION_AXES = ["acrossSubjects", "overTime"];
export const AGGREGATION_OPERATORS = ["unweightedSum", "unweightedMean", "denominatorWeighted"];

export const epistemicRungRank = (rung) => EPISTEMIC_RUNGS.indexOf(rung);
export const effectiveSourceMethodRung = (rungOrNull) => (rungOrNull === null ? "observation" : rungOrNull);
export function claimVerbRung(verbClass) {
  switch (verbClass) {
    case "observed":
      return "observation";
    case "compared":
      return "comparison";
    case "associated":
      return "association";
    case "attributedQuasiExperimental":
      return "quasiExperimental";
    case "caused":
    case "drove":
    case "lifted":
      return "causal";
  }
}
const minRung = (a, b) => (epistemicRungRank(a) <= epistemicRungRank(b) ? a : b);
const maxRung = (a, b) => (epistemicRungRank(a) >= epistemicRungRank(b) ? a : b);

// Exact rational arithmetic (BigInt numerator and positive BigInt denominator, reduced by gcd).
function gcdBig(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}
function rat(num, den = 1n) {
  if (den === 0n) throw new Error("internal: division by zero");
  let n = num;
  let d = den;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  if (n === 0n) return { num: 0n, den: 1n };
  const g = gcdBig(n, d);
  return { num: n / g, den: d / g };
}
const ratOfDecimal = (text, at = "decimal") => {
  const { coefficient, scale } = parseDecimal(text, at);
  return rat(coefficient, 10n ** BigInt(scale));
};
const ratAdd = (a, b) => rat(a.num * b.den + b.num * a.den, a.den * b.den);
const ratSub = (a, b) => rat(a.num * b.den - b.num * a.den, a.den * b.den);
const ratMul = (a, b) => rat(a.num * b.num, a.den * b.den);
const ratDiv = (a, b) => rat(a.num * b.den, a.den * b.num);
const ratAbs = (a) => ({ num: a.num < 0n ? -a.num : a.num, den: a.den });
const ratEq = (a, b) => a.num === b.num && a.den === b.den;
const ratSign = (a) => (a.num < 0n ? -1 : a.num > 0n ? 1 : 0);

// Exact Fuaran.Core.Unit dimension and scale algebra (§7.2, §12.4).
const UNIT_ATOM_DEFS = new Map([
  ["m", [1n, 1n, [1, 0, 0, 0, 0, 0, 0]]],
  ["g", [1n, 1n, [0, 1, 0, 0, 0, 0, 0]]],
  ["s", [1n, 1n, [0, 0, 1, 0, 0, 0, 0]]],
  ["A", [1n, 1n, [0, 0, 0, 1, 0, 0, 0]]],
  ["K", [1n, 1n, [0, 0, 0, 0, 1, 0, 0]]],
  ["mol", [1n, 1n, [0, 0, 0, 0, 0, 1, 0]]],
  ["cd", [1n, 1n, [0, 0, 0, 0, 0, 0, 1]]],
  ["rad", [1n, 1n, [0, 0, 0, 0, 0, 0, 0]]],
  ["sr", [1n, 1n, [0, 0, 0, 0, 0, 0, 0]]],
  ["Hz", [1n, 1n, [0, 0, -1, 0, 0, 0, 0]]],
  ["N", [1000n, 1n, [1, 1, -2, 0, 0, 0, 0]]],
  ["Pa", [1000n, 1n, [-1, 1, -2, 0, 0, 0, 0]]],
  ["J", [1000n, 1n, [2, 1, -2, 0, 0, 0, 0]]],
  ["W", [1000n, 1n, [2, 1, -3, 0, 0, 0, 0]]],
  ["C", [1n, 1n, [0, 0, 1, 1, 0, 0, 0]]],
  ["V", [1000n, 1n, [2, 1, -3, -1, 0, 0, 0]]],
  ["F", [1n, 1000n, [-2, -1, 4, 2, 0, 0, 0]]],
  ["Ohm", [1000n, 1n, [2, 1, -3, -2, 0, 0, 0]]],
  ["S", [1n, 1000n, [-2, -1, 3, 2, 0, 0, 0]]],
  ["Wb", [1000n, 1n, [2, 1, -2, -1, 0, 0, 0]]],
  ["T", [1000n, 1n, [0, 1, -2, -1, 0, 0, 0]]],
  ["H", [1000n, 1n, [2, 1, -2, -2, 0, 0, 0]]],
  ["lm", [1n, 1n, [0, 0, 0, 0, 0, 0, 1]]],
  ["lx", [1n, 1n, [-2, 0, 0, 0, 0, 0, 1]]],
  ["Bq", [1n, 1n, [0, 0, -1, 0, 0, 0, 0]]],
  ["Gy", [1n, 1n, [2, 0, -2, 0, 0, 0, 0]]],
  ["Sv", [1n, 1n, [2, 0, -2, 0, 0, 0, 0]]],
  ["kat", [1n, 1n, [0, 0, -1, 0, 0, 1, 0]]],
  ["L", [1n, 1000n, [3, 0, 0, 0, 0, 0, 0]]],
  ["t", [1000000n, 1n, [0, 1, 0, 0, 0, 0, 0]]],
  ["bar", [100000000n, 1n, [-1, 1, -2, 0, 0, 0, 0]]],
  ["min", [60n, 1n, [0, 0, 1, 0, 0, 0, 0]]],
  ["h", [3600n, 1n, [0, 0, 1, 0, 0, 0, 0]]],
  ["d", [86400n, 1n, [0, 0, 1, 0, 0, 0, 0]]],
  ["wk", [604800n, 1n, [0, 0, 1, 0, 0, 0, 0]]],
  ["a", [31557600n, 1n, [0, 0, 1, 0, 0, 0, 0]]],
  ["%", [1n, 100n, [0, 0, 0, 0, 0, 0, 0]]],
  ["[ppm]", [1n, 1000000n, [0, 0, 0, 0, 0, 0, 0]]],
  ["[ppb]", [1n, 1000000000n, [0, 0, 0, 0, 0, 0, 0]]],
  ["[in_i]", [127n, 5000n, [1, 0, 0, 0, 0, 0, 0]]],
  ["[ft_i]", [381n, 1250n, [1, 0, 0, 0, 0, 0, 0]]],
  ["[yd_i]", [1143n, 1250n, [1, 0, 0, 0, 0, 0, 0]]],
  ["[mi_i]", [201168n, 125n, [1, 0, 0, 0, 0, 0, 0]]],
  ["[lb_av]", [45359237n, 100000n, [0, 1, 0, 0, 0, 0, 0]]],
  ["[oz_av]", [45359237n, 1600000n, [0, 1, 0, 0, 0, 0, 0]]],
]);
const UNIT_PREFIX_POWERS = new Map([
  ["", 0], ["da", 1], ["Y", 24], ["Z", 21], ["E", 18], ["P", 15], ["T", 12],
  ["G", 9], ["M", 6], ["k", 3], ["h", 2], ["d", -1], ["c", -2], ["m", -3],
  ["u", -6], ["n", -9], ["p", -12], ["f", -15], ["a", -18], ["z", -21], ["y", -24],
]);

function unitSignatureAndScale(unitText) {
  const factors = [...parseUnit(unitText)].filter(([, e]) => e !== 0);
  const dims = new Map();
  const addDim = (k, delta) => {
    const next = (dims.get(k) ?? 0n) + delta;
    if (next === 0n) dims.delete(k);
    else dims.set(k, next);
  };
  let num = 1n;
  let den = 1n;
  let ten = 0n;
  for (const [key, expNum] of factors) {
    const [symbol, prefix] = key.split("|");
    const e = BigInt(expNum);
    ten += BigInt(UNIT_PREFIX_POWERS.get(prefix) ?? 0) * e;
    if (isCurrencyAtom(symbol)) {
      addDim(`cur:${symbol}`, e);
    } else {
      const [aNum, aDen, aDims] = UNIT_ATOM_DEFS.get(symbol);
      for (let i = 0; i < 7; i++) if (aDims[i] !== 0) addDim(`base:${i}`, BigInt(aDims[i]) * e);
      if (e > 0n) {
        num *= aNum ** e;
        den *= aDen ** e;
      } else {
        num *= aDen ** -e;
        den *= aNum ** -e;
      }
    }
  }
  if (ten > 0n) num *= 10n ** ten;
  else if (ten < 0n) den *= 10n ** -ten;
  const sig = [...dims.entries()].sort(([a], [b]) => ordinal(a, b)).map(([k, v]) => `${k}=${v}`).join(";");
  return { sig, scale: rat(num, den) };
}

export function unitCompatible(aText, bText) {
  return unitSignatureAndScale(aText).sig === unitSignatureAndScale(bText).sig;
}

export function unitConversionFactor(sourceText, targetText) {
  const s = unitSignatureAndScale(sourceText);
  const t = unitSignatureAndScale(targetText);
  if (s.sig !== t.sig) return null;
  return ratDiv(s.scale, t.scale);
}

function readClosedEnum(v, at, allowed) {
  const s = str(v, at);
  if (!allowed.includes(s)) refuse("shape-invalid", `${at}: '${s}' is not one of ${allowed.join(", ")}`);
  return s;
}

function readCanonicalUnit(v, at) {
  const u = str(v, at);
  const why = unitTextViolation(u);
  if (why) refuse("unit-invalid", `${at}: ${why}`);
  return u;
}

function readFactIdRef(v, at) {
  const s = str(v, at);
  if (!FACT_ID.test(s)) refuse("shape-invalid", `${at}: '${s}' is not 64 lower-case hex digits`);
  return s;
}

function readTemporalWindow(ctx, v, at) {
  obj(v, at);
  members(ctx, v, at, ["period", "completeness"]);
  return {
    period: readPeriod(ctx, v.period, `${at}.period`),
    completeness: readClosedEnum(v.completeness, `${at}.completeness`, WINDOW_COMPLETENESS),
  };
}
const temporalWindowTree = (w) => new Rec([["period", periodTree(w.period)], ["completeness", w.completeness]]);

function readRollUpAxisLaw(v, at) {
  if (v === null) return null;
  return readClosedEnum(v, at, ROLLUP_AXIS_LAWS);
}

function readClaimRollUpLaw(ctx, v, at) {
  obj(v, at);
  members(ctx, v, at, ["acrossSubjects", "overTime"]);
  return {
    acrossSubjects: readRollUpAxisLaw(v.acrossSubjects, `${at}.acrossSubjects`),
    overTime: readRollUpAxisLaw(v.overTime, `${at}.overTime`),
  };
}
const claimRollUpLawTree = (r) => new Rec([["acrossSubjects", r.acrossSubjects], ["overTime", r.overTime]]);

function readClaimBinding(ctx, v, at) {
  obj(v, at);
  members(ctx, v, at, ["subject", "metric", "temporalWindow", "unit", "rollUpLaw", "epistemicRung"]);
  return {
    subject: readSubject(ctx, v.subject, `${at}.subject`),
    metric: readMetricId(v.metric, `${at}.metric`),
    temporalWindow: readTemporalWindow(ctx, v.temporalWindow, `${at}.temporalWindow`),
    unit: readCanonicalUnit(v.unit, `${at}.unit`),
    rollUpLaw: readClaimRollUpLaw(ctx, v.rollUpLaw, `${at}.rollUpLaw`),
    epistemicRung: readClosedEnum(v.epistemicRung, `${at}.epistemicRung`, EPISTEMIC_RUNGS),
  };
}
const claimBindingTree = (b) =>
  new Rec([
    ["subject", subjectTree(b.subject)],
    ["metric", b.metric],
    ["temporalWindow", temporalWindowTree(b.temporalWindow)],
    ["unit", b.unit],
    ["rollUpLaw", claimRollUpLawTree(b.rollUpLaw)],
    ["epistemicRung", b.epistemicRung],
  ]);

function readClaimForm(ctx, v, at) {
  const kind = kindOf(v, at, ["point", "comparison", "aggregation", "composite"]);
  switch (kind) {
    case "point": {
      members(ctx, v, at, ["kind", "sourceFactId", "statedValue", "renderedSign"]);
      const sourceFactId = readFactIdRef(v.sourceFactId, `${at}.sourceFactId`);
      parseDecimal(v.statedValue, `${at}.statedValue`);
      const renderedSign = readClosedEnum(v.renderedSign, `${at}.renderedSign`, RENDERED_SIGNS);
      return { kind, sourceFactId, statedValue: v.statedValue, renderedSign };
    }
    case "comparison": {
      members(ctx, v, at, [
        "kind",
        "focalFactId",
        "baselineFactId",
        "baselineSubject",
        "baselineWindow",
        "comparisonScale",
        "direction",
        "statedDelta",
        "renderedSign",
      ]);
      const focalFactId = readFactIdRef(v.focalFactId, `${at}.focalFactId`);
      const baselineFactId = readFactIdRef(v.baselineFactId, `${at}.baselineFactId`);
      const baselineSubject = readSubject(ctx, v.baselineSubject, `${at}.baselineSubject`);
      const baselineWindow = readTemporalWindow(ctx, v.baselineWindow, `${at}.baselineWindow`);
      const comparisonScale = readClosedEnum(v.comparisonScale, `${at}.comparisonScale`, COMPARISON_SCALES);
      const direction = readClosedEnum(v.direction, `${at}.direction`, COMPARISON_DIRECTIONS);
      parseDecimal(v.statedDelta, `${at}.statedDelta`);
      const renderedSign = readClosedEnum(v.renderedSign, `${at}.renderedSign`, RENDERED_SIGNS);
      return {
        kind,
        focalFactId,
        baselineFactId,
        baselineSubject,
        baselineWindow,
        comparisonScale,
        direction,
        statedDelta: v.statedDelta,
        renderedSign,
      };
    }
    case "aggregation": {
      members(ctx, v, at, ["kind", "axis", "operator", "operandFactIds", "weights", "statedValue", "renderedSign"]);
      const axis = readClosedEnum(v.axis, `${at}.axis`, AGGREGATION_AXES);
      const operator = readClosedEnum(v.operator, `${at}.operator`, AGGREGATION_OPERATORS);
      const operandFactIds = arr(v.operandFactIds, `${at}.operandFactIds`).map((x, i) =>
        readFactIdRef(x, `${at}.operandFactIds[${i}]`),
      );
      if (operandFactIds.length === 0) refuse("shape-invalid", `${at}.operandFactIds: must contain at least one fact id`);
      let weights = null;
      if (operator === "denominatorWeighted") {
        if (v.weights === null) refuse("shape-invalid", `${at}.weights: denominatorWeighted requires weights`);
        weights = arr(v.weights, `${at}.weights`).map((w, i) => {
          const parsed = parseDecimal(w, `${at}.weights[${i}]`);
          if (parsed.coefficient <= 0n) refuse("decimal-invalid", `${at}.weights[${i}]: weights must be strictly positive`);
          return w;
        });
        if (weights.length !== operandFactIds.length)
          refuse("shape-invalid", `${at}.weights: length ${weights.length} does not match operandFactIds length ${operandFactIds.length}`);
      } else if (v.weights !== null) {
        refuse("shape-invalid", `${at}.weights: '${operator}' carries null weights`);
      }
      parseDecimal(v.statedValue, `${at}.statedValue`);
      const renderedSign = readClosedEnum(v.renderedSign, `${at}.renderedSign`, RENDERED_SIGNS);
      return { kind, axis, operator, operandFactIds, weights, statedValue: v.statedValue, renderedSign };
    }
    case "composite": {
      members(ctx, v, at, ["kind", "children"]);
      const children = arr(v.children, `${at}.children`).map((c, i) => readClaimNode(ctx, c, `${at}.children[${i}]`));
      if (children.length === 0) refuse("shape-invalid", `${at}.children: composite node requires at least one child`);
      return { kind, children };
    }
  }
}

function claimFormTree(f) {
  switch (f.kind) {
    case "point":
      return new Rec([
        ["kind", "point"],
        ["sourceFactId", f.sourceFactId],
        ["statedValue", f.statedValue],
        ["renderedSign", f.renderedSign],
      ]);
    case "comparison":
      return new Rec([
        ["kind", "comparison"],
        ["focalFactId", f.focalFactId],
        ["baselineFactId", f.baselineFactId],
        ["baselineSubject", subjectTree(f.baselineSubject)],
        ["baselineWindow", temporalWindowTree(f.baselineWindow)],
        ["comparisonScale", f.comparisonScale],
        ["direction", f.direction],
        ["statedDelta", f.statedDelta],
        ["renderedSign", f.renderedSign],
      ]);
    case "aggregation":
      return new Rec([
        ["kind", "aggregation"],
        ["axis", f.axis],
        ["operator", f.operator],
        ["operandFactIds", f.operandFactIds],
        ["weights", f.weights],
        ["statedValue", f.statedValue],
        ["renderedSign", f.renderedSign],
      ]);
    case "composite":
      return new Rec([["kind", "composite"], ["children", f.children.map(claimNodeTree)]]);
  }
}

function readClaimNode(ctx, v, at) {
  obj(v, at);
  members(ctx, v, at, ["binding", "verbClass", "qualifiers", "form"]);
  const binding = readClaimBinding(ctx, v.binding, `${at}.binding`);
  const verbClass = readClosedEnum(v.verbClass, `${at}.verbClass`, CLAIM_VERB_CLASSES);
  const qualifiers = arr(v.qualifiers, `${at}.qualifiers`).map((q, i) =>
    readClosedEnum(q, `${at}.qualifiers[${i}]`, CLAIM_QUALIFIERS),
  );
  for (let i = 1; i < qualifiers.length; i++)
    if (ordinal(qualifiers[i - 1], qualifiers[i]) >= 0)
      refuse("registry-unordered", `${at}.qualifiers: '${qualifiers[i - 1]}' then '${qualifiers[i]}' — qualifiers are unique and ascend ordinally`);
  const form = readClaimForm(ctx, v.form, `${at}.form`);
  return { binding, verbClass, qualifiers, form };
}
const claimNodeTree = (n) =>
  new Rec([
    ["binding", claimBindingTree(n.binding)],
    ["verbClass", n.verbClass],
    ["qualifiers", n.qualifiers],
    ["form", claimFormTree(n.form)],
  ]);

function readClaimTreeRecord(ctx, v, at) {
  obj(v, at);
  head(ctx, v, at, "claimTree");
  members(ctx, v, at, ["kind", "wireVersion", "claimId", "root"]);
  return {
    claimId: readDefinitionId(v.claimId, `${at}.claimId`),
    root: readClaimNode(ctx, v.root, `${at}.root`),
  };
}
export const claimTreeValueTree = (c) =>
  new Rec([["kind", "claimTree"], ["wireVersion", WIRE_VERSION], ["claimId", c.claimId], ["root", claimNodeTree(c.root)]]);

function readClaimSource(ctx, v, at) {
  obj(v, at);
  members(ctx, v, at, [
    "factId",
    "subject",
    "metric",
    "temporalWindow",
    "unit",
    "rollUpLaw",
    "value",
    "methodId",
    "sourceMethodRung",
  ]);
  const factId = readFactIdRef(v.factId, `${at}.factId`);
  const subject = readSubject(ctx, v.subject, `${at}.subject`);
  const metric = readMetricId(v.metric, `${at}.metric`);
  const temporalWindow = readTemporalWindow(ctx, v.temporalWindow, `${at}.temporalWindow`);
  const unit = readCanonicalUnit(v.unit, `${at}.unit`);
  const rollUpLaw = readClaimRollUpLaw(ctx, v.rollUpLaw, `${at}.rollUpLaw`);
  parseDecimal(v.value, `${at}.value`);
  const methodId = readModelToken(v.methodId, `${at}.methodId`);
  const sourceMethodRung =
    v.sourceMethodRung === null ? null : readClosedEnum(v.sourceMethodRung, `${at}.sourceMethodRung`, EPISTEMIC_RUNGS);
  return { factId, subject, metric, temporalWindow, unit, rollUpLaw, value: v.value, methodId, sourceMethodRung };
}
export const claimSourceTree = (s) =>
  new Rec([
    ["factId", s.factId],
    ["subject", subjectTree(s.subject)],
    ["metric", s.metric],
    ["temporalWindow", temporalWindowTree(s.temporalWindow)],
    ["unit", s.unit],
    ["rollUpLaw", claimRollUpLawTree(s.rollUpLaw)],
    ["value", s.value],
    ["methodId", s.methodId],
    ["sourceMethodRung", s.sourceMethodRung],
  ]);

const sameSubject = (a, b) => a.hierarchy === b.hierarchy && a.path.length === b.path.length && a.path.every((p, i) => p === b.path[i]);
const samePeriod = (a, b) => a.from.ticks === b.from.ticks && a.to.ticks === b.to.ticks;
const isPartialCompleteness = (c) => c !== "complete";

function renderedSignConsistent(renderedSign, statedRat) {
  const s = ratSign(statedRat);
  switch (renderedSign) {
    case "accountingParens":
    case "minus":
      return s < 0;
    case "explicitPlus":
      return s > 0;
    case "unsigned":
      return s >= 0;
  }
}

function checkSignAndMagnitude(renderedSign, statedRat, trueRat, at) {
  if (!renderedSignConsistent(renderedSign, statedRat))
    refuseClaim("E2", `${at}: renderedSign '${renderedSign}' contradicts numeric sign of stated figure`);
  const stSign = ratSign(statedRat);
  const trSign = ratSign(trueRat);
  if ((trSign < 0 && stSign >= 0) || (trSign > 0 && stSign <= 0))
    refuseClaim("E2", `${at}: stated sign inverts ground-truth sign`);
  if (!ratEq(statedRat, trueRat))
    refuseClaim("E3", `${at}: stated magnitude differs from unit-converted ground-truth quantity`);
}

function checkRollUpConsistency(bindingLaw, citedSources, at) {
  for (const s of citedSources) {
    if (bindingLaw.acrossSubjects === "additive" && s.rollUpLaw.acrossSubjects !== "additive")
      refuseClaim("E6", `${at}: binding claims additive subject roll-up over non-additive or undeclared source ${s.factId}`);
    if (bindingLaw.overTime === "additive" && s.rollUpLaw.overTime !== "additive")
      refuseClaim("E6", `${at}: binding claims additive temporal roll-up over non-additive or undeclared source ${s.factId}`);
  }
}

function checkEpistemicMonotonicity(node, citedSources, at) {
  const reqRung = claimVerbRung(node.verbClass);
  if (epistemicRungRank(reqRung) > epistemicRungRank(node.binding.epistemicRung))
    refuseClaim("epistemicOverclaim", `${at}: verbClass '${node.verbClass}' requires rung '${reqRung}', above declared '${node.binding.epistemicRung}'`);
  let minSrc = "causal";
  if (citedSources.length === 0) minSrc = "observation";
  else for (const s of citedSources) minSrc = minRung(minSrc, effectiveSourceMethodRung(s.sourceMethodRung));
  const effClaim = maxRung(reqRung, node.binding.epistemicRung);
  if (epistemicRungRank(effClaim) > epistemicRungRank(minSrc))
    refuseClaim("epistemicOverclaim", `${at}: claim rung '${effClaim}' exceeds min source method rung '${minSrc}'`);
  return { minSrc, effClaim };
}

/** §12.4 semantic claim verification. Returns { minSourceMethodRung, maxClaimRung } or throws ClaimRefusal. */
export function verifyClaimTree(claimTree, sources) {
  const byId = new Map();
  for (const s of sources) byId.set(s.factId, s);
  const citedIds = new Set();

  const resolveSource = (id, at) => {
    const s = byId.get(id);
    if (!s) refuseClaim("E1", `${at}: source fact '${id}' is not in sources`);
    citedIds.add(id);
    return s;
  };

  function verifyNode(node, at) {
    const { binding, form } = node;
    let citedSources = [];
    let subtreeMaxClaim = maxRung(claimVerbRung(node.verbClass), binding.epistemicRung);

    switch (form.kind) {
      case "point": {
        const src = resolveSource(form.sourceFactId, `${at}.form.sourceFactId`);
        citedSources = [src];
        // Stage 1: E1
        if (!sameSubject(src.subject, binding.subject))
          refuseClaim("E1", `${at}: subject does not match source ${src.factId}`);
        if (src.metric !== binding.metric)
          refuseClaim("E1", `${at}: metric '${binding.metric}' does not match source '${src.metric}'`);
        if (!samePeriod(src.temporalWindow.period, binding.temporalWindow.period))
          refuseClaim("E1", `${at}: temporalWindow.period does not match source ${src.factId}`);
        // Stage 2: E7
        if (src.temporalWindow.completeness !== binding.temporalWindow.completeness)
          refuseClaim("E7", `${at}: window completeness '${binding.temporalWindow.completeness}' mismatches source '${src.temporalWindow.completeness}'`);
        // Stage 3: E6
        checkRollUpConsistency(binding.rollUpLaw, citedSources, at);
        // Stage 4: E3 / E2
        const conv = unitConversionFactor(src.unit, binding.unit);
        if (!conv) refuseClaim("E3", `${at}: source unit '${src.unit}' is incompatible with claim unit '${binding.unit}'`);
        const trueRat = ratMul(ratOfDecimal(src.value), conv);
        const statedRat = ratOfDecimal(form.statedValue);
        checkSignAndMagnitude(form.renderedSign, statedRat, trueRat, at);
        break;
      }
      case "comparison": {
        const focal = resolveSource(form.focalFactId, `${at}.form.focalFactId`);
        const base = resolveSource(form.baselineFactId, `${at}.form.baselineFactId`);
        citedSources = [focal, base];
        // Stage 1: E1
        if (!sameSubject(focal.subject, binding.subject) || focal.metric !== binding.metric || !samePeriod(focal.temporalWindow.period, binding.temporalWindow.period))
          refuseClaim("E1", `${at}: focal source ${focal.factId} does not match claim focal binding`);
        if (!sameSubject(base.subject, form.baselineSubject) || base.metric !== binding.metric || !samePeriod(base.temporalWindow.period, form.baselineWindow.period))
          refuseClaim("E1", `${at}: baseline source ${base.factId} does not match claim baseline binding`);
        // Stage 2: E7
        if (focal.temporalWindow.completeness !== binding.temporalWindow.completeness || base.temporalWindow.completeness !== form.baselineWindow.completeness)
          refuseClaim("E7", `${at}: window completeness disagrees with cited focal/baseline source`);
        if (
          (isPartialCompleteness(binding.temporalWindow.completeness) || isPartialCompleteness(form.baselineWindow.completeness)) &&
          !node.qualifiers.includes("partialWindow")
        )
          refuseClaim("E7", `${at}: partial window comparison requires 'partialWindow' qualifier`);
        // Stage 3: E6
        checkRollUpConsistency(binding.rollUpLaw, citedSources, at);
        // Stage 4a: E3 unit & comparisonScale admissibility
        if (!unitCompatible(focal.unit, base.unit))
          refuseClaim("E3", `${at}: focal unit '${focal.unit}' and baseline unit '${base.unit}' are incompatible`);
        let trueDelta;
        const focalRat = ratOfDecimal(focal.value);
        const baseRat = ratOfDecimal(base.value);
        if (form.comparisonScale === "absoluteDifference") {
          if (focal.unit === "%" || base.unit === "%")
            refuseClaim("E3", `${at}: comparisons over '%' metrics must declare percentagePoints, basisPoints, or relativePercent`);
          const fConv = unitConversionFactor(focal.unit, binding.unit);
          const bConv = unitConversionFactor(base.unit, binding.unit);
          if (!fConv || !bConv)
            refuseClaim("E3", `${at}: claim unit '${binding.unit}' is incompatible with source unit '${focal.unit}'`);
          trueDelta = ratSub(ratMul(focalRat, fConv), ratMul(baseRat, bConv));
        } else if (form.comparisonScale === "relativePercent") {
          if (binding.unit !== "%")
            refuseClaim("E3", `${at}: relativePercent requires binding.unit '%' (got '${binding.unit}')`);
          const bToFocal = unitConversionFactor(base.unit, focal.unit);
          const bInFocal = ratMul(baseRat, bToFocal);
          if (ratSign(bInFocal) === 0)
            refuseClaim("E3", `${at}: relativePercent over a zero baseline is undefined`);
          trueDelta = ratDiv(ratMul(ratSub(focalRat, bInFocal), rat(100n, 1n)), ratAbs(bInFocal));
        } else if (form.comparisonScale === "percentagePoints" || form.comparisonScale === "basisPoints") {
          const fToOne = unitConversionFactor(focal.unit, "1");
          const bToOne = unitConversionFactor(base.unit, "1");
          const bindToOne = unitConversionFactor(binding.unit, "1");
          if (!fToOne || !bToOne || !bindToOne)
            refuseClaim("E3", `${at}: '${form.comparisonScale}' requires dimensionless ratio/percent units`);
          const diffOne = ratSub(ratMul(focalRat, fToOne), ratMul(baseRat, bToOne));
          const mult = form.comparisonScale === "percentagePoints" ? rat(100n, 1n) : rat(10000n, 1n);
          trueDelta = ratMul(diffOne, mult);
        }
        // Stage 4b: E2 chronological order, renderedSign, direction & sign
        if (sameSubject(form.baselineSubject, binding.subject) && !samePeriod(form.baselineWindow.period, binding.temporalWindow.period)) {
          if (
            !(
              form.baselineWindow.period.from.ticks < binding.temporalWindow.period.from.ticks &&
              form.baselineWindow.period.to.ticks <= binding.temporalWindow.period.to.ticks
            )
          )
            refuseClaim("E2", `${at}: chronological direction reversal — focal period does not follow baseline period`);
        }
        const statedDelta = ratOfDecimal(form.statedDelta);
        if (!renderedSignConsistent(form.renderedSign, statedDelta))
          refuseClaim("E2", `${at}: renderedSign '${form.renderedSign}' contradicts numeric sign of statedDelta`);
        const trSign = ratSign(trueDelta);
        const stSign = ratSign(statedDelta);
        if (
          (trSign > 0 && (form.direction !== "increase" || stSign <= 0)) ||
          (trSign < 0 && (form.direction !== "decrease" || stSign >= 0)) ||
          (trSign === 0 && (form.direction !== "unchanged" || stSign !== 0))
        )
          refuseClaim("E2", `${at}: direction '${form.direction}' or statedDelta sign disagrees with focal - baseline`);
        // Stage 4c: E3 magnitude
        if (!ratEq(statedDelta, trueDelta))
          refuseClaim("E3", `${at}: statedDelta '${form.statedDelta}' differs in magnitude from '${trueDelta.num}/${trueDelta.den}'`);
        break;
      }
      case "aggregation": {
        const operands = form.operandFactIds.map((id, i) => resolveSource(id, `${at}.form.operandFactIds[${i}]`));
        citedSources = operands;
        // Stage 1: E1
        for (const op of operands) {
          if (op.metric !== binding.metric)
            refuseClaim("E1", `${at}: operand ${op.factId} metric '${op.metric}' mismatches '${binding.metric}'`);
          if (form.axis === "acrossSubjects") {
            if (!samePeriod(op.temporalWindow.period, binding.temporalWindow.period))
              refuseClaim("E1", `${at}: operand ${op.factId} period mismatches acrossSubjects binding period`);
          } else {
            if (!sameSubject(op.subject, binding.subject))
              refuseClaim("E1", `${at}: operand ${op.factId} subject mismatches overTime binding subject`);
            if (
              op.temporalWindow.period.from.ticks < binding.temporalWindow.period.from.ticks ||
              op.temporalWindow.period.to.ticks > binding.temporalWindow.period.to.ticks
            )
              refuseClaim("E1", `${at}: operand ${op.factId} period lies outside overTime binding period`);
          }
        }
        // Stage 2: E7
        for (const op of operands) {
          if (form.axis === "acrossSubjects" && op.temporalWindow.completeness !== binding.temporalWindow.completeness)
            refuseClaim("E7", `${at}: operand ${op.factId} completeness mismatches acrossSubjects binding completeness`);
          if (isPartialCompleteness(op.temporalWindow.completeness) && !isPartialCompleteness(binding.temporalWindow.completeness))
            refuseClaim("E7", `${at}: partial operand ${op.factId} cannot roll up into a 'complete' window`);
        }
        // Stage 3: E6
        checkRollUpConsistency(binding.rollUpLaw, citedSources, at);
        const axisLaw = form.axis === "acrossSubjects" ? binding.rollUpLaw.acrossSubjects : binding.rollUpLaw.overTime;
        const allSourcesAdditive = operands.every(
          (op) => (form.axis === "acrossSubjects" ? op.rollUpLaw.acrossSubjects : op.rollUpLaw.overTime) === "additive",
        );
        if ((form.operator === "unweightedSum" || form.operator === "unweightedMean") && (axisLaw !== "additive" || !allSourcesAdditive))
          refuseClaim("E6", `${at}: '${form.operator}' is inadmissible across non-additive or undeclared '${form.axis}' roll-up`);
        // Stage 4: E3 / E2
        const converted = operands.map((op) => {
          const conv = unitConversionFactor(op.unit, binding.unit);
          if (!conv) refuseClaim("E3", `${at}: operand ${op.factId} unit '${op.unit}' is incompatible with '${binding.unit}'`);
          return ratMul(ratOfDecimal(op.value), conv);
        });
        let trueVal;
        if (form.operator === "unweightedSum") {
          trueVal = converted.reduce((acc, x) => ratAdd(acc, x), rat(0n, 1n));
        } else if (form.operator === "unweightedMean") {
          const sum = converted.reduce((acc, x) => ratAdd(acc, x), rat(0n, 1n));
          trueVal = ratDiv(sum, rat(BigInt(converted.length), 1n));
        } else {
          const ws = form.weights.map((w) => ratOfDecimal(w));
          let numSum = rat(0n, 1n);
          let denSum = rat(0n, 1n);
          for (let i = 0; i < converted.length; i++) {
            numSum = ratAdd(numSum, ratMul(ws[i], converted[i]));
            denSum = ratAdd(denSum, ws[i]);
          }
          trueVal = ratDiv(numSum, denSum);
        }
        const statedRat = ratOfDecimal(form.statedValue);
        checkSignAndMagnitude(form.renderedSign, statedRat, trueVal, at);
        break;
      }
      case "composite": {
        for (let i = 0; i < form.children.length; i++) {
          const childRes = verifyNode(form.children[i], `${at}.form.children[${i}]`);
          citedSources.push(...childRes.citedSources);
          subtreeMaxClaim = maxRung(subtreeMaxClaim, childRes.subtreeMaxClaim);
        }
        for (const c of form.children) {
          if (
            samePeriod(c.binding.temporalWindow.period, binding.temporalWindow.period) &&
            isPartialCompleteness(c.binding.temporalWindow.completeness) &&
            !isPartialCompleteness(binding.temporalWindow.completeness)
          )
            refuseClaim("E7", `${at}: composite binding erases child partial window completeness`);
        }
        checkRollUpConsistency(binding.rollUpLaw, citedSources, at);
        break;
      }
    }

    const { effClaim } = checkEpistemicMonotonicity(node, citedSources, at);
    subtreeMaxClaim = maxRung(subtreeMaxClaim, effClaim);
    return { citedSources, subtreeMaxClaim };
  }

  const rootRes = verifyNode(claimTree.root, "$.claim.root");
  for (const s of sources) {
    if (!citedIds.has(s.factId))
      refuseClaim("E1", `$.sources: source '${s.factId}' is not cited by claim '${claimTree.claimId}'`);
  }
  let minSourceMethodRung = "causal";
  for (const s of sources) minSourceMethodRung = minRung(minSourceMethodRung, effectiveSourceMethodRung(s.sourceMethodRung));
  return { minSourceMethodRung, maxClaimRung: rootRes.subtreeMaxClaim };
}

export function claimCertificateFields(cert) {
  const claimJson = encode(claimTreeValueTree(cert.claim));
  const sourcesJson = encode(cert.sources.map(claimSourceTree));
  return [
    CLAIM_CERTIFICATE_SCHEME,
    claimJson,
    sourcesJson,
    cert.minSourceMethodRung,
    cert.maxClaimRung,
  ];
}
export const claimCertificateId = (cert) => "sha256:" + sha256Hex(frameText(claimCertificateFields(cert)));

function readClaimCertificateRecord(ctx, v, at) {
  obj(v, at);
  head(ctx, v, at, "claimCertificate");
  members(ctx, v, at, [
    "kind",
    "wireVersion",
    "scheme",
    "certificateId",
    "claim",
    "sources",
    "minSourceMethodRung",
    "maxClaimRung",
  ]);
  const scheme = str(v.scheme, `${at}.scheme`);
  if (scheme !== CLAIM_CERTIFICATE_SCHEME)
    refuse("shape-invalid", `${at}.scheme: '${scheme}' is not '${CLAIM_CERTIFICATE_SCHEME}'`);
  const certificateId = readContentAddress(v.certificateId, `${at}.certificateId`);
  const claim = readClaimTreeRecord(ctx, v.claim, `${at}.claim`);
  const sources = arr(v.sources, `${at}.sources`).map((s, i) => readClaimSource(ctx, s, `${at}.sources[${i}]`));
  if (sources.length === 0) refuse("shape-invalid", `${at}.sources: must contain at least one source`);
  for (let i = 1; i < sources.length; i++)
    if (ordinal(sources[i - 1].factId, sources[i].factId) >= 0)
      refuse("registry-unordered", `${at}.sources: '${sources[i - 1].factId}' then '${sources[i].factId}' — source factIds are unique and ascend ordinally`);
  const minSourceMethodRung = readClosedEnum(v.minSourceMethodRung, `${at}.minSourceMethodRung`, EPISTEMIC_RUNGS);
  const maxClaimRung = readClosedEnum(v.maxClaimRung, `${at}.maxClaimRung`, EPISTEMIC_RUNGS);

  const derived = verifyClaimTree(claim, sources);
  if (minSourceMethodRung !== derived.minSourceMethodRung)
    refuse("shape-invalid", `${at}.minSourceMethodRung: states '${minSourceMethodRung}', sources give '${derived.minSourceMethodRung}'`);
  if (maxClaimRung !== derived.maxClaimRung)
    refuse("shape-invalid", `${at}.maxClaimRung: states '${maxClaimRung}', claim gives '${derived.maxClaimRung}'`);

  const cert = {
    scheme,
    certificateId,
    claim,
    sources,
    minSourceMethodRung,
    maxClaimRung,
  };
  const computed = claimCertificateId(cert);
  if (computed !== certificateId)
    refuse("fact-id-mismatch", `${at}.certificateId: states ${certificateId}, the frame gives ${computed}`);
  return cert;
}

export const claimCertificateValueTree = (c) =>
  new Rec([
    ["kind", "claimCertificate"],
    ["wireVersion", WIRE_VERSION],
    ["scheme", c.scheme],
    ["certificateId", c.certificateId],
    ["claim", claimTreeValueTree(c.claim)],
    ["sources", c.sources.map(claimSourceTree)],
    ["minSourceMethodRung", c.minSourceMethodRung],
    ["maxClaimRung", c.maxClaimRung],
  ]);
