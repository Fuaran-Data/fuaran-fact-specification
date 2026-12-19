// The resident emitter: builds every corpus document from unsorted, unstamped input models, using
// only FACT_WIRE.md's rules (through fact.mjs), and compares the bytes with the committed corpus.
//
//   node emit.mjs              compare every document and manifest.json with the emitter's output
//   node emit.mjs --write      rewrite them (then re-run without --write, and read the diff)
//   node emit.mjs --self-test  prove the comparison goes red, against a scratch copy
//
// A disagreement is a specification defect until the text is shown to be right (FACT_WIRE.md §9.4).

import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import * as F from "./fact.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

// ── input-model helpers ──────────────────────────────────────────────────────────────────────
const I = (text) => F.parseInstant(text, "model");
const hex = (seed) => F.sha256Hex(seed); // a stand-in 64-hex digest, minted from a readable seed
const addr = (seed) => "sha256:" + hex(seed);

/** A fact from a model: ids and supersedes are minted, never supplied (supersedes is per history). */
function fact(m) {
  const f = {
    id: "",
    subject: m.subject ?? { hierarchy: "product", path: ["acme", "widget-x"] },
    metric: m.metric ?? "revenue",
    value: m.value,
    period: {
      from: I(m.from ?? "2026-04-01T00:00:00Z"),
      to: I(m.to ?? "2026-07-01T00:00:00Z"),
      label: m.label === undefined ? "Q2-2026" : m.label,
    },
    asOf: I(m.asOf ?? "2026-07-02T06:00:00Z"),
    method: m.method ?? computed(),
    evidence: {
      resultRef: m.resultRef ?? null,
      inputHashes: m.inputs ?? [addr("orders-2026-q2"), addr("refunds-2026-q2"), "run:2026-07-02"],
      triggerRef: m.triggerRef ?? null,
    },
    confidence: m.confidence ?? null,
    supersedes: m.supersedes ?? null,
    disclosure: m.disclosure ?? { kind: "surfaceable" },
  };
  f.id = F.factId(f);
  return f;
}
const computed = (operation = "rollup", version = "2", paramHash = addr("rollup-params")) => ({ kind: "computed", operation, version, paramHash });
const asserted = (principal = "finance-lead") => ({ kind: "humanAsserted", principal });
const imported = (certificate = "cert:peer-a/2026-07-02/17") => ({ kind: "imported", certificate });
const scalar = (value) => ({ kind: "scalar", value });
const buckets = (pairs) => ({ kind: "distribution", buckets: new Map(pairs) });

/** Chain facts into a history: each takes its lineage's head as `supersedes`, re-minting nothing. */
function chain(...facts) {
  const heads = new Map();
  return facts.map((f) => {
    const key = F.lineageKey(f);
    const g = { ...f, supersedes: heads.has(key) ? heads.get(key).id : null };
    heads.set(key, g);
    return g;
  });
}

// ── the corpus ───────────────────────────────────────────────────────────────────────────────
const vectors = [];
const enc = (tree) => Buffer.from(F.encode(tree), "utf8");
function add(family, name, kind, bytes, extra = {}) {
  vectors.push({ id: `${family}/${name}`, family, kind, file: `${family}/${name}.json`, bytes, ...extra });
}
/** A reject vector: a valid document's text, mutated by `edit`, refused for `cls`. */
function reject(family, name, baseText, edit, cls, extra = {}) {
  const text = edit(baseText);
  if (text === baseText) throw new Error(`reject ${family}/${name}: the edit changed nothing`);
  add(family, name, "reject", Buffer.from(text, "utf8"), { rejectClass: cls, ...extra });
}
const factBytes = (f) => enc(F.factValueTree(f));

// identity — L2: the id is the frame's digest; what is in the frame and what is not.
const base = fact({ value: scalar("412000.00") });
add("identity", "computed-scalar", "hash", factBytes(base), { law: "L2" });
const computedOtherValue = fact({ value: scalar("398500.00") });
add("identity", "computed-value-differs", "hash", factBytes(computedOtherValue), { law: "L2" });
const rerun = fact({ value: scalar("412000.00"), asOf: "2026-07-09T06:00:00Z", triggerRef: "schedule:daily", resultRef: "result:run-0709" });
add("identity", "computed-rerun-converges", "hash", factBytes(rerun), { law: "L2" });
const permuted = fact({ value: scalar("412000.00"), inputs: ["run:2026-07-02", addr("refunds-2026-q2"), addr("orders-2026-q2")] });
add("identity", "computed-inputs-permuted", "hash", factBytes(permuted), { law: "L2" });
const outsideFrame = fact({
  value: scalar("412000.00"),
  label: null,
  asOf: "2026-08-15T12:30:00Z",
  confidence: { value: "0.9", basis: "fit diagnostic r2" },
  disclosure: { kind: "restricted", policy: "licensed-panel-terms" },
});
add("identity", "computed-outside-frame-differs", "hash", factBytes(outsideFrame), { law: "L2" });
const versionBump = fact({ value: scalar("412000.00"), method: computed("rollup", "3") });
add("identity", "computed-version-bump", "hash", factBytes(versionBump), { law: "L2" });
const inputChanged = fact({ value: scalar("412000.00"), inputs: [addr("orders-2026-q2-restated"), addr("refunds-2026-q2"), "run:2026-07-02"] });
add("identity", "computed-input-changed", "hash", factBytes(inputChanged), { law: "L2" });
const assertedBase = fact({ value: scalar("412000.00"), method: asserted(), inputs: [] });
add("identity", "asserted-scalar", "hash", factBytes(assertedBase), { law: "L2" });
const assertedOther = fact({ value: scalar("398500.00"), method: asserted(), inputs: [] });
add("identity", "asserted-value-differs", "hash", factBytes(assertedOther), { law: "L2" });
const assertedScale = fact({ value: scalar("412000.0"), method: asserted(), inputs: [] });
add("identity", "asserted-scale-differs", "hash", factBytes(assertedScale), { law: "L2" });
const assertedPrincipal = fact({ value: scalar("412000.00"), method: asserted("regional-controller"), inputs: [] });
add("identity", "asserted-principal-differs", "hash", factBytes(assertedPrincipal), { law: "L2" });
const assertedWithInputs = fact({ value: buckets([["p90", "455000"], ["p10", "371000"], ["p50", "410000"]]), metric: "revenue_forecast", method: asserted(), inputs: [addr("board-pack-2026-06")], from: "2026-10-01T00:00:00Z", to: "2027-01-01T00:00:00Z", label: "Q4-2026" });
add("identity", "asserted-distribution", "hash", factBytes(assertedWithInputs), { law: "L2" });
const seriesNoHint = fact({ value: { kind: "series", address: addr("weekly-revenue-2026-q2"), locator: null }, metric: "revenue_weekly", method: asserted(), inputs: [] });
add("identity", "asserted-series", "hash", factBytes(seriesNoHint), { law: "L2" });
const seriesHint = fact({ value: { kind: "series", address: addr("weekly-revenue-2026-q2"), locator: "objects/weekly-revenue@v14" }, metric: "revenue_weekly", method: asserted(), inputs: [] });
add("identity", "asserted-series-locator", "hash", factBytes(seriesHint), { law: "L2" });
const seriesHostKey = fact({ value: { kind: "series", address: "objects/weekly-revenue@v14", locator: null }, metric: "revenue_weekly", method: asserted(), inputs: [] });
add("identity", "asserted-series-host-key", "hash", factBytes(seriesHostKey), { law: "L2" });
const intervalFact = fact({ value: { kind: "interval", low: "0.42", high: "0.57" }, metric: "share_of_voice", method: asserted("analyst-panel"), inputs: [] });
add("identity", "asserted-interval", "hash", factBytes(intervalFact), { law: "L2" });
const categoricalFact = fact({ value: { kind: "categorical", value: "at risk" }, metric: "account_status", subject: { hierarchy: "customer", path: ["northwind"] }, method: asserted(), inputs: [] });
add("identity", "asserted-categorical", "hash", factBytes(categoricalFact), { law: "L2" });
const importedFact = fact({ value: scalar("-1.25"), metric: "price_elasticity", method: imported(), inputs: [addr("peer-a-panel-2026-q2")] });
add("identity", "imported-scalar", "hash", factBytes(importedFact), { law: "L2" });
const absentFact = fact({ value: { kind: "absent", reason: "no data loaded for this period" }, subject: { hierarchy: "product", path: [] }, inputs: [], label: null });
add("identity", "computed-absent-root-subject", "hash", factBytes(absentFact), { law: "L2" });
const unicodeFact = fact({ value: scalar("17"), subject: { hierarchy: "store", path: ["zürich", "café-😀"] }, metric: "visits", inputs: ["token:ü😀"] });
add("identity", "computed-non-ascii", "hash", factBytes(unicodeFact), { law: "L2" });
const fractionalFact = fact({ value: scalar("0.0000001"), metric: "latency_drift", from: "2026-07-01T09:30:00.5Z", to: "2026-07-01T09:31:00.0000001Z", asOf: "2026-07-01T09:30:01.25Z", inputs: [addr("trace-a"), addr("trace-a")] });
add("identity", "computed-fractional-instants", "hash", factBytes(fractionalFact), { law: "L2" });
const forecastFact = fact({ value: scalar("520000"), metric: "revenue_forecast", from: "2026-10-01T00:00:00Z", to: "2027-01-01T00:00:00Z", label: "Q4-2026", method: computed("forecast.ets", "1", addr("ets-params")), disclosure: { kind: "internal" } });
add("identity", "computed-forecast", "hash", factBytes(forecastFact), { law: "L2" });
// A fact naming camelCase definition ids (§7.1, revision 1.3): its id is the frame over the ids as declared,
// exactly the id it had before upper case was admitted, since no fact was ever held to the grammar.
const camelRegion = { hierarchy: "salesRegion", path: ["north", "storeA"] };
const camelFact = fact({ value: scalar("12.50"), subject: camelRegion, metric: "minOrderValue" });
add("identity", "computed-camel-case-ids", "hash", factBytes(camelFact), { law: "L2" });
const camelAsserted = fact({ value: scalar("41.20"), subject: camelRegion, metric: "revenuePerShopper", method: asserted(), inputs: [] });
add("identity", "asserted-camel-case-ids", "hash", factBytes(camelAsserted), { law: "L2" });
const foldedFact = fact({ value: scalar("12.50"), subject: { hierarchy: "salesregion", path: ["north", "storeA"] }, metric: "minordervalue" });
add("identity", "computed-case-folded-ids-differ", "hash", factBytes(foldedFact), { law: "L2" });

const relations = [
  { ids: "equal", vectors: ["identity/computed-scalar", "identity/computed-value-differs"], why: "a Computed fact's value is outside the frame" },
  { ids: "equal", vectors: ["identity/computed-scalar", "identity/computed-rerun-converges"], why: "a re-run over the same inputs converges (L2): asOf, resultRef and triggerRef are outside the frame" },
  { ids: "equal", vectors: ["identity/computed-scalar", "identity/computed-inputs-permuted"], why: "input hashes are sorted into the frame" },
  { ids: "equal", vectors: ["identity/computed-scalar", "identity/computed-outside-frame-differs"], why: "label, asOf, confidence and disclosure are outside the frame" },
  { ids: "distinct", vectors: ["identity/computed-scalar", "identity/computed-version-bump"], why: "the method identity is in the frame" },
  { ids: "distinct", vectors: ["identity/computed-scalar", "identity/computed-input-changed"], why: "the input hashes are in the frame" },
  { ids: "distinct", vectors: ["identity/asserted-scalar", "identity/asserted-value-differs"], why: "a HumanAsserted fact folds its value's hash into the frame" },
  { ids: "distinct", vectors: ["identity/asserted-scalar", "identity/asserted-scale-differs"], why: "decimal text is the value: 412000.0 and 412000.00 hash differently" },
  { ids: "distinct", vectors: ["identity/asserted-scalar", "identity/asserted-principal-differs"], why: "the principal is the method identity" },
  { ids: "equal", vectors: ["identity/asserted-series", "identity/asserted-series-locator"], why: "a series locator is a hint, never identity" },
  { ids: "distinct", vectors: ["identity/asserted-series", "identity/asserted-series-host-key"], why: "a series address, content address or host key, is the asserted value (§4.4)" },
  { ids: "distinct", vectors: ["identity/computed-camel-case-ids", "identity/computed-case-folded-ids-differ"], why: "a definition id is case-sensitive and never folded (§7.1): minOrderValue and minordervalue are two metrics" },
];

// lineage — §6.1 the lineage key, one fact of each value kind and method; the digest is what a store
// indexes a lineage by: the SHA-256 of the key's UTF-8 bytes.
const lineageFact = (m) =>
  fact({ subject: { hierarchy: "area", path: ["west", "harbour"] }, metric: "throughput", from: "2026-01-01T00:00:00Z", to: "2026-04-01T00:00:00Z", label: "Q1-2026", asOf: "2026-04-02T00:00:00Z", ...m });
const lineageCases = [
  ["computed-scalar", { value: scalar("1234.50"), method: computed("op.sum", "v1", "p0"), inputs: [addr("orders-2026-q1"), "run:7"] }],
  ["asserted-scalar", { value: scalar("-0.125"), method: asserted("analyst-a"), inputs: [] }],
  ["asserted-interval", { value: { kind: "interval", low: "1.0", high: "2.50" }, method: asserted("analyst-a"), inputs: ["x"] }],
  ["asserted-distribution", { value: buckets([["p90", "3"], ["p10", "1.10"]]), method: asserted("analyst-b"), inputs: [] }],
  ["asserted-series-host-key", { value: { kind: "series", address: "objects/throughput@v12", locator: null }, method: asserted("analyst-b"), inputs: [] }],
  ["computed-series-host-key", { value: { kind: "series", address: "objects/throughput@v12", locator: null }, method: computed("op", "1", "h"), inputs: [] }],
  ["imported-categorical", { value: { kind: "categorical", value: "red" }, method: imported("cert:9"), inputs: [] }],
];
for (const [name, m] of lineageCases) {
  const f = lineageFact(m);
  add("lineage", name, "hash", factBytes(f), { law: "L3", lineageKey: F.lineageKey(f) });
}

// record — the encoding and the reader's refusals, on the base fact's canonical text.
const baseText = F.encode(F.factValueTree(base));
reject("record", "reject-whitespace", baseText, (t) => t.replace('"metric":', '"metric": '), "not-canonical");
reject("record", "reject-member-order", baseText, (t) => t.replace(/"kind":"fact","wireVersion":1/, '"wireVersion":1,"kind":"fact"'), "not-canonical");
reject("record", "reject-optional-omitted", baseText, (t) => t.replace(',"confidence":null', ""), "shape-invalid");
reject("record", "reject-trailing-newline", baseText, (t) => t + "\n", "not-canonical");
reject("record", "reject-unknown-document-kind", baseText, (t) => t.replace('"kind":"fact"', '"kind":"facts"'), "kind-unknown");
reject("record", "reject-unknown-value-kind", baseText, (t) => t.replace('"kind":"scalar"', '"kind":"matrix"'), "kind-unknown");
reject("record", "reject-wire-version-2", baseText, (t) => t.replace('"wireVersion":1', '"wireVersion":2'), "version-unsupported");
reject("record", "reject-decimal-exponent", baseText, (t) => t.replace('"412000.00"', '"4.12e5"'), "decimal-invalid");
reject("record", "reject-decimal-number", baseText, (t) => t.replace('"value":"412000.00"', '"value":412000.00'), "shape-invalid");
reject("record", "reject-decimal-leading-zero", baseText, (t) => t.replace('"412000.00"', '"0412000.00"'), "decimal-invalid");
reject("record", "reject-decimal-negative-zero", baseText, (t) => t.replace('"412000.00"', '"-0.00"'), "decimal-invalid");
reject("record", "reject-decimal-plus-sign", baseText, (t) => t.replace('"412000.00"', '"+412000.00"'), "decimal-invalid");
reject("record", "reject-decimal-coefficient-range", baseText, (t) => t.replace('"412000.00"', '"79228162514264337593543950336"'), "decimal-invalid");
reject("record", "reject-decimal-scale-range", baseText, (t) => t.replace('"412000.00"', '"0.' + "1".repeat(29) + '"'), "decimal-invalid");
reject("record", "reject-instant-offset", baseText, (t) => t.replace('"asOf":"2026-07-02T06:00:00Z"', '"asOf":"2026-07-02T06:00:00+00:00"'), "instant-invalid");
reject("record", "reject-instant-no-zone", baseText, (t) => t.replace('"asOf":"2026-07-02T06:00:00Z"', '"asOf":"2026-07-02T06:00:00"'), "instant-invalid");
reject("record", "reject-instant-calendar", baseText, (t) => t.replace('"asOf":"2026-07-02T06:00:00Z"', '"asOf":"2026-02-30T06:00:00Z"'), "instant-invalid");
reject("record", "reject-instant-trailing-zero", baseText, (t) => t.replace('"asOf":"2026-07-02T06:00:00Z"', '"asOf":"2026-07-02T06:00:00.500Z"'), "instant-invalid");
reject("record", "reject-instant-finer-than-tick", baseText, (t) => t.replace('"asOf":"2026-07-02T06:00:00Z"', '"asOf":"2026-07-02T06:00:00.12345678Z"'), "instant-invalid");
reject("record", "reject-instant-hour-24", baseText, (t) => t.replace('"asOf":"2026-07-02T06:00:00Z"', '"asOf":"2026-07-02T24:00:00Z"'), "instant-invalid");
reject("record", "reject-hierarchy-slash", baseText, (t) => t.replace('"hierarchy":"product"', '"hierarchy":"product/line"'), "token-invalid");
reject("record", "reject-path-angle", baseText, (t) => t.replace('"widget-x"', '"widget>x"'), "token-invalid");
reject("record", "reject-hierarchy-pipe", baseText, (t) => t.replace('"hierarchy":"product"', '"hierarchy":"product|line"'), "token-invalid");
reject("record", "reject-path-pipe", baseText, (t) => t.replace('"widget-x"', '"widget|x"'), "token-invalid");
reject("record", "reject-metric-pipe", baseText, (t) => t.replace('"metric":"revenue"', '"metric":"revenue|net"'), "token-invalid");
reject("record", "reject-path-empty-member", baseText, (t) => t.replace('"widget-x"', '""'), "shape-invalid");
reject("record", "reject-operation-colon", baseText, (t) => t.replace('"operation":"rollup"', '"operation":"rollup:sum"'), "token-invalid");
reject("record", "reject-version-colon", baseText, (t) => t.replace('"version":"2"', '"version":"2:1"'), "token-invalid");
reject("record", "reject-period-inverted", baseText, (t) => t.replace('"from":"2026-04-01T00:00:00Z"', '"from":"2026-07-02T00:00:00Z"'), "period-inverted");
reject("record", "reject-id-mismatch", baseText, (t) => t.replace(base.id, hex("not-this-fact")), "fact-id-mismatch", { law: "L2" });
reject("record", "reject-id-uppercase", baseText, (t) => t.replace(base.id, base.id.toUpperCase()), "shape-invalid");
reject("record", "reject-series-address", F.encode(F.factValueTree(seriesNoHint)), (t) => t.replace('"address":"sha256:', '"address":"sha1:'), "shape-invalid");
reject("record", "reject-series-address-truncated", F.encode(F.factValueTree(seriesNoHint)), (t) => t.replace(seriesNoHint.value.address, "sha256:" + hex("weekly-revenue-2026-q2").slice(0, 63)), "shape-invalid");
reject("record", "reject-interval-inverted", F.encode(F.factValueTree(intervalFact)), (t) => t.replace('"low":"0.42","high":"0.57"', '"low":"0.57","high":"0.42"'), "interval-inverted");
reject("record", "reject-bucket-key", F.encode(F.factValueTree(assertedWithInputs)), (t) => t.replace('"p10":', '"p=10":'), "token-invalid");
reject("record", "reject-bucket-key-semicolon", F.encode(F.factValueTree(assertedWithInputs)), (t) => t.replace('"p10":', '"p;10":'), "token-invalid");
reject("record", "reject-escape-uppercase-hex", F.encode(F.factValueTree(fact({ value: { kind: "categorical", value: "a\u001fb" }, metric: "account_status", method: asserted(), inputs: [] }))), (t) => t.replace("\\u001f", "\\u001F"), "not-canonical");
reject("record", "reject-duplicate-key", baseText, (t) => t.replace('"metric":"revenue"', '"metric":"revenue","metric":"revenue"'), "shape-invalid");
reject("record", "reject-duplicate-key-with-unknown-member", baseText, (t) => t.replace('"metric":"revenue"', '"metric":"revenue","metric":"revenue"').slice(0, -1) + ',"_ext":1}', "shape-invalid");
reject("record", "reject-member-order-with-unknown-member", baseText, (t) => t.replace(/"kind":"fact","wireVersion":1/, '"wireVersion":1,"kind":"fact"').slice(0, -1) + ',"_ext":1}', "not-canonical");
reject("record", "reject-buckets-order-with-unknown-member", F.encode(F.factValueTree(assertedWithInputs)), (t) => t.replace('"p10":"371000","p50":"410000","p90":"455000"', '"p90":"455000","p10":"371000","p50":"410000"').slice(0, -1) + ',"_ext":1}', "not-canonical");
reject("record", "reject-nesting-depth", baseText, (t) => t.slice(0, -1) + ',"_ext":' + "[".repeat(64) + "1" + "]".repeat(64) + "}", "shape-invalid");
// accept — forward compatibility: a member a reader does not know is ignored.
add("record", "accept-unknown-member", "accept", Buffer.from(baseText.slice(0, -1) + ',"annotation":{"note":"added by a later version"}}', "utf8"), {
  interpretation: `reads as identity/computed-scalar, id ${base.id}: the unknown member is ignored`,
  sameAs: "identity/computed-scalar",
});

// definition — metric and subject definitions as data (§7).
function metricDef(m) {
  return {
    id: m.id,
    name: m.name,
    unit: m.unit,
    dimensionality: m.dimensionality,
    direction: m.direction ?? "higherIsBetter",
    displayFormat: m.displayFormat ?? { style: "number", fractionDigits: 0, grouping: true },
    staleness: m.staleness ?? { kind: "untilSuperseded" },
    producingOperation: m.producingOperation ?? null,
    canonicalMethod: m.canonicalMethod ?? null,
    rollUp: m.rollUp ?? null,
    context: m.context ?? null,
    temporalRollUp: m.temporalRollUp ?? null,
  };
}
const revenueDef = metricDef({
  id: "revenue",
  name: "Revenue",
  unit: "[GBP]",
  dimensionality: "currency",
  displayFormat: { style: "currency", fractionDigits: 0, grouping: true },
  producingOperation: "rollup",
  canonicalMethod: "computed:rollup",
  rollUp: { kind: "additive", tolerance: "0.50" },
  context: "Net invoiced revenue after refunds, recognised in the period the order shipped.",
});
const shareDef = metricDef({ id: "share_of_voice", name: "Share of voice", unit: "%", dimensionality: "ratio", direction: "neutral", displayFormat: { style: "percent", fractionDigits: 1, grouping: false }, rollUp: { kind: "nonAdditive" } });
const latencyDef = metricDef({ id: "latency.p95", name: "Latency (p95)", unit: "ms", dimensionality: "duration", direction: "lowerIsBetter", displayFormat: { style: "number", fractionDigits: 2, grouping: true }, staleness: { kind: "freshFor", windowSeconds: 86400 } });
const visitsDef = metricDef({ id: "visits", name: "Visits", unit: "1", dimensionality: "count", displayFormat: { style: "verbatim", fractionDigits: null, grouping: false }, staleness: { kind: "untilUpstreamChange" }, rollUp: { kind: "additive", tolerance: "0" } });
const speedDef = metricDef({ id: "throughput", name: "Throughput", unit: "kg/h", dimensionality: "mass-rate", staleness: { kind: "freshFor", windowSeconds: 3600 } });
for (const [name, d] of [["metric-revenue", revenueDef], ["metric-share", shareDef], ["metric-latency", latencyDef], ["metric-visits", visitsDef], ["metric-throughput", speedDef]])
  add("definition", name, "hash", enc(F.metricDefinitionTree(d)));
const productDef = { id: "product", name: "Product hierarchy", levels: ["brand", "sku"], calendar: null };
const storeDef = { id: "store", name: "Stores", levels: ["city", "store"], calendar: "retail-4-4-5" };
const customerDef = { id: "customer", name: "Customers", levels: ["account"], calendar: null };
for (const [name, d] of [["subject-product", productDef], ["subject-store", storeDef], ["subject-customer", customerDef]])
  add("definition", name, "hash", enc(F.subjectDefinitionTree(d)));
// camelCase definition ids (§7.1, revision 1.3): read and written as declared, never folded.
const camelMetric = (id, name) =>
  metricDef({ id, name, unit: "[GBP]", dimensionality: "currency", direction: "neutral", displayFormat: { style: "currency", fractionDigits: 2, grouping: true }, rollUp: { kind: "nonAdditive" } });
const minOrderValueDef = camelMetric("minOrderValue", "Minimum order value");
add("definition", "metric-camel-case", "hash", enc(F.metricDefinitionTree(minOrderValueDef)));
const salesRegionDef = { id: "salesRegion", name: "Sales regions", levels: ["region", "storeType"], calendar: null };
add("definition", "subject-camel-case", "hash", enc(F.subjectDefinitionTree(salesRegionDef)));
const camelText = F.encode(F.metricDefinitionTree(minOrderValueDef));
reject("definition", "reject-id-empty", camelText, (t) => t.replace('"id":"minOrderValue"', '"id":""'), "shape-invalid");
reject("definition", "reject-id-leading-dot", camelText, (t) => t.replace('"id":"minOrderValue"', '"id":".minOrderValue"'), "token-invalid");
reject("definition", "reject-id-space", camelText, (t) => t.replace('"id":"minOrderValue"', '"id":"min OrderValue"'), "token-invalid");
reject("definition", "reject-id-non-ascii", camelText, (t) => t.replace('"id":"minOrderValue"', '"id":"minÖrderValue"'), "token-invalid");
reject("definition", "reject-subject-id-leading-dash", F.encode(F.subjectDefinitionTree(salesRegionDef)), (t) => t.replace('"id":"salesRegion"', '"id":"-salesRegion"'), "token-invalid");
const revenueText = F.encode(F.metricDefinitionTree(revenueDef));
reject("definition", "reject-unit-not-a-unit", revenueText, (t) => t.replace('"unit":"[GBP]"', '"unit":"GBP"'), "unit-invalid");
reject("definition", "reject-unit-non-canonical", F.encode(F.metricDefinitionTree(speedDef)), (t) => t.replace('"unit":"kg/h"', '"unit":"kg.h-1"'), "unit-invalid");
reject("definition", "reject-currency-format-without-currency", F.encode(F.metricDefinitionTree(shareDef)), (t) => t.replace('"style":"percent"', '"style":"currency"'), "display-format-invalid");
reject("definition", "reject-verbatim-with-digits", F.encode(F.metricDefinitionTree(visitsDef)), (t) => t.replace('"fractionDigits":null', '"fractionDigits":2'), "display-format-invalid");
reject("definition", "reject-window-zero", F.encode(F.metricDefinitionTree(latencyDef)), (t) => t.replace('"windowSeconds":86400', '"windowSeconds":0'), "shape-invalid");
reject("definition", "reject-negative-tolerance", revenueText, (t) => t.replace('"tolerance":"0.50"', '"tolerance":"-0.50"'), "decimal-invalid");
reject("definition", "reject-subject-no-levels", F.encode(F.subjectDefinitionTree(customerDef)), (t) => t.replace('"levels":["account"]', '"levels":[]'), "shape-invalid");
// temporalRollUp (§7.1, revision 1.6): omitted when undeclared, independent of subject rollUp.
const ordersDef = metricDef({
  id: "orders",
  name: "Orders",
  unit: "1",
  dimensionality: "count",
  rollUp: { kind: "additive", tolerance: "0" },
  context: "Completed orders placed in the period.",
  temporalRollUp: { kind: "additive" },
});
const inventoryDef = metricDef({
  id: "inventory_level",
  name: "Inventory level",
  unit: "1",
  dimensionality: "count",
  direction: "neutral",
  rollUp: { kind: "additive", tolerance: "0" },
  context: "Units on hand at the close of the period; adds across sites, does not add across periods.",
  temporalRollUp: { kind: "nonAdditive" },
});
const outageDef = metricDef({
  id: "outage_seconds",
  name: "Outage duration",
  unit: "s",
  dimensionality: "duration",
  direction: "lowerIsBetter",
  rollUp: { kind: "nonAdditive" },
  context: "Seconds of service outage in the period; service tiers overlap so subjects do not sum, while disjoint periods sum.",
  temporalRollUp: { kind: "additive" },
});
const headcountDef = metricDef({
  id: "headcount",
  name: "Headcount",
  unit: "1",
  dimensionality: "count",
  direction: "neutral",
  rollUp: { kind: "additive", tolerance: "0" },
  context: "Active headcount; temporal aggregation is undeclared and must not be inferred from subject rollUp.",
});
const revenueTemporalDef = metricDef({ ...revenueDef, temporalRollUp: { kind: "additive" } });
for (const [name, d] of [
  ["metric-temporal-additive", ordersDef],
  ["metric-temporal-stock", inventoryDef],
  ["metric-temporal-non-additive-subject-flow", outageDef],
  ["metric-temporal-undeclared", headcountDef],
  ["metric-revenue-temporal-additive", revenueTemporalDef],
])
  add("definition", name, "hash", enc(F.metricDefinitionTree(d)));
add("definition", "accept-unknown-member", "accept", Buffer.from(revenueText.slice(0, -1) + ',"annotation":{"note":"added by a later version"}}', "utf8"), {
  interpretation: "reads as definition/metric-revenue: the unknown member is ignored",
  sameAs: "definition/metric-revenue",
});
const ordersText = F.encode(F.metricDefinitionTree(ordersDef));
reject("definition", "reject-temporal-rollup-unknown-kind", ordersText, (t) => t.replace('"temporalRollUp":{"kind":"additive"}', '"temporalRollUp":{"kind":"last"}'), "kind-unknown");
reject("definition", "reject-temporal-rollup-null", ordersText, (t) => t.replace('"temporalRollUp":{"kind":"additive"}', '"temporalRollUp":null'), "shape-invalid");
reject("definition", "reject-temporal-rollup-string", ordersText, (t) => t.replace('"temporalRollUp":{"kind":"additive"}', '"temporalRollUp":"additive"'), "shape-invalid");
reject("definition", "reject-temporal-rollup-missing-kind", ordersText, (t) => t.replace('"temporalRollUp":{"kind":"additive"}', '"temporalRollUp":{}'), "shape-invalid");
reject(
  "definition",
  "reject-temporal-rollup-member-order",
  ordersText,
  (t) => t.replace('"context":"Completed orders placed in the period.","temporalRollUp":{"kind":"additive"}', '"temporalRollUp":{"kind":"additive"},"context":"Completed orders placed in the period."'),
  "not-canonical",
);
reject(
  "definition",
  "reject-temporal-rollup-order-with-unknown-member",
  ordersText,
  (t) => t.replace('"context":"Completed orders placed in the period.","temporalRollUp":{"kind":"additive"}', '"temporalRollUp":{"kind":"additive"},"context":"Completed orders placed in the period."').slice(0, -1) + ',"_ext":1}',
  "not-canonical",
);

// registry — the documents two deployments compare before exchanging facts (§7.4).
const metricRegistry = [revenueDef, latencyDef, shareDef, speedDef, visitsDef].sort((a, b) => F.ordinal(a.id, b.id));
const metricRegistryTree = (defs) => new F.Rec([["kind", "metricRegistry"], ["wireVersion", F.WIRE_VERSION], ["metrics", defs.map(F.metricDefinitionTree)]]);
add("registry", "metrics", "hash", enc(metricRegistryTree(metricRegistry)));
const subjectRegistry = [storeDef, productDef, customerDef].sort((a, b) => F.ordinal(a.id, b.id));
add("registry", "subjects", "hash", enc(new F.Rec([["kind", "subjectRegistry"], ["wireVersion", F.WIRE_VERSION], ["subjects", subjectRegistry.map(F.subjectDefinitionTree)]])));
add("registry", "metrics-empty", "hash", enc(metricRegistryTree([])));
reject("registry", "reject-unordered", F.encode(metricRegistryTree(metricRegistry)), () => F.encode(metricRegistryTree([...metricRegistry].reverse())), "registry-unordered");
reject("registry", "reject-duplicate-id", F.encode(metricRegistryTree([revenueDef])), () => F.encode(metricRegistryTree([revenueDef, revenueDef])), "registry-unordered");
// Ids that differ by case are two ids, ordered ordinally: upper case before lower, never a culture's collation.
const caseRegistry = [camelMetric("minorder", "Minimum order"), minOrderValueDef, camelMetric("minordervalue", "Minimum order value, net")].sort((a, b) => F.ordinal(a.id, b.id));
add("registry", "metrics-case-ordinal", "hash", enc(metricRegistryTree(caseRegistry)));
// A case-blind order (lower-cased first, lower case before upper on a tie), as a culture's collation gives it.
const collated = [...caseRegistry].sort((a, b) => F.ordinal(a.id.toLowerCase(), b.id.toLowerCase()) || F.ordinal(b.id, a.id));
reject("registry", "reject-case-collated", F.encode(metricRegistryTree(caseRegistry)), () => F.encode(metricRegistryTree(collated)), "registry-unordered");
const temporalRegistry = [headcountDef, inventoryDef, ordersDef, outageDef].sort((a, b) => F.ordinal(a.id, b.id));
add("registry", "metrics-temporal", "hash", enc(metricRegistryTree(temporalRegistry)));

// rendering — §10, the rendering standard, rule 1: a value shown as its metric declares.
const fmt = (style, fractionDigits, grouping) => ({ style, fractionDigits, grouping });
const renderMetric = (id, unit, displayFormat, dimensionality = "any") => metricDef({ id, name: id, unit, dimensionality, displayFormat });
const gbp0 = renderMetric("gbp0", "[GBP]", fmt("currency", 0, true), "currency");
const gbp2 = renderMetric("gbp2", "[GBP]", fmt("currency", 2, true), "currency");
const chf0 = renderMetric("chf0", "[CHF]", fmt("currency", 0, true), "currency");
const kgbp2 = renderMetric("kgbp2", "k[GBP]", fmt("currency", 2, true), "currency");
const n2 = renderMetric("n2", "1", fmt("number", 2, true));
const n0 = renderMetric("n0", "1", fmt("number", 0, true));
const f0 = renderMetric("f0", "1", fmt("number", 0, false));
const p1 = renderMetric("p1", "1", fmt("percent", 1, true));
const verbatimGbp = renderMetric("verbatim", "[GBP]", fmt("verbatim", null, false), "currency");
const renderedTree = (metric, value, text) => F.renderedValueTree({ rule: F.RENDERING_RULE, metric, value, text });
const rendered = (name, metric, value) => add("rendering", name, "round-trip", enc(renderedTree(metric, value, F.renderValue(metric, value))));
rendered("currency-grouped", gbp0, scalar("21240.00"));
rendered("currency-negative", gbp0, scalar("-1234.5"));
rendered("currency-rounds-to-zero-unsigned", gbp0, scalar("-0.4"));
rendered("currency-fraction-digits", gbp2, scalar("412380"));
rendered("currency-code-not-in-table", chf0, scalar("1299"));
rendered("currency-prefixed-unit", kgbp2, scalar("12.5"));
rendered("number-half-away-from-zero", n2, scalar("2.345"));
rendered("number-half-away-from-zero-negative", n2, scalar("-2.345"));
rendered("number-below-the-half", n2, scalar("2.344999"));
rendered("number-grouped", n2, scalar("1234567.891"));
rendered("number-rounding-opens-a-group", n0, scalar("999.5"));
rendered("number-padded", n2, scalar("7"));
rendered("number-ungrouped", f0, scalar("1234.5"));
rendered("number-96-bit-bound", n2, scalar("79228162514264337593543950335"));
rendered("number-28-places", n2, scalar("0.0000000000000000000000000001"));
rendered("percent", p1, scalar("0.12345"));
rendered("percent-negative", p1, scalar("-0.0456"));
rendered("percent-grouped", p1, scalar("12.5"));
rendered("verbatim-keeps-scale", verbatimGbp, scalar("412000.00"));
rendered("no-metric-is-verbatim", null, scalar("412000.0"));
rendered("interval", n2, { kind: "interval", low: "1.005", high: "2" });
rendered("distribution-ordinal-order", n2, buckets([["b", "1"], ["B", "2"], ["a", "3"]]));
rendered("categorical", n2, { kind: "categorical", value: "gold" });
rendered("absent", n2, { kind: "absent", reason: "no data loaded" });
rendered("series-content-address", n2, { kind: "series", address: addr("weekly-revenue-2026-q2"), locator: "objects/weekly-revenue@v14" });
rendered("series-host-key", n2, { kind: "series", address: "objects/weekly-revenue@v14", locator: null });
const renderedText = (metric, value) => F.encode(renderedTree(metric, value, F.renderValue(metric, value)));
reject("rendering", "reject-currency-parentheses", renderedText(gbp0, scalar("-1234.5")), (t) => t.replace('"text":"-£1,235"', '"text":"(£1,235)"'), "rendering-mismatch");
reject("rendering", "reject-generic-currency-sign", renderedText(gbp0, scalar("-1234.5")), (t) => t.replace('"text":"-£1,235"', '"text":"-¤1,235"'), "rendering-mismatch");
reject("rendering", "reject-percent-space", renderedText(p1, scalar("0.12345")), (t) => t.replace('"text":"12.3%"', '"text":"12.3 %"'), "rendering-mismatch");
reject("rendering", "reject-locale-glyphs", renderedText(n2, scalar("1234567.891")), (t) => t.replace('"text":"1,234,567.89"', '"text":"1.234.567,89"'), "rendering-mismatch");
reject("rendering", "reject-half-to-even", renderedText(n2, scalar("2.345")), (t) => t.replace('"text":"2.35"', '"text":"2.34"'), "rendering-mismatch");
reject("rendering", "reject-rule-2", renderedText(n2, scalar("2.345")), (t) => t.replace('"rule":1', '"rule":2'), "version-unsupported");

// history — L1 append-only, L2 inside a history, L3 supersession shape.
const t = (day, hour = "06") => `2026-07-${day}T${hour}:00:00Z`;
const a1 = fact({ value: scalar("412000.00"), asOf: t("02") });
const a2 = fact({ value: scalar("409800.00"), asOf: t("09"), inputs: [addr("orders-2026-q2-restated"), addr("refunds-2026-q2"), "run:2026-07-09"] });
const a3 = fact({ value: scalar("410150.00"), asOf: t("16"), inputs: [addr("orders-2026-q2-restated-2"), addr("refunds-2026-q2"), "run:2026-07-16"] });
const b1 = fact({ value: scalar("415000.00"), asOf: t("05"), method: asserted(), inputs: [] });
const c1 = fact({ value: scalar("411000.00"), asOf: t("03"), method: computed("rollup-alt", "1", addr("alt-params")) });
const hDoc = (facts) => F.historyTree(facts);
const lineage = chain(a1, b1, c1, a2, a3);
add("history", "lineage-and-competitors", "round-trip", enc(hDoc(lineage)), { law: "L3" });
const assertedRevision = chain(b1, fact({ value: scalar("416500.00"), asOf: t("12"), method: asserted(), inputs: [] }));
add("history", "asserted-revision-supersedes", "round-trip", enc(hDoc(assertedRevision)), { law: "L3" });
add("history", "empty", "round-trip", enc(hDoc([])), { law: "L1" });
const histText = F.encode(hDoc(lineage));
const [l1, l2, l3, l4, l5] = lineage;
const rawHistory = (facts) => F.encode(hDoc(facts));
reject("history", "reject-id-repeated", histText, () => rawHistory([l1, l2, l3, l4, l5, l1]), "history-id-repeated", { law: "L1" });
reject("history", "reject-id-repeated-mutated", histText, () => rawHistory([l1, l2, l3, l4, l5, { ...l1, value: scalar("412500.00") }]), "history-id-repeated", { law: "L1" });
// L1 across two snapshots of one store: a later history extends an earlier one, fact for fact.
add("history", "lineage-prefix", "round-trip", enc(hDoc(lineage.slice(0, 3))), { law: "L1" });
add("history", "lineage-rewritten", "round-trip", enc(hDoc([{ ...l1, value: scalar("412500.00") }, l2, l3, l4, l5])), { law: "L1" });
relations.push(
  { history: "extends", vectors: ["history/lineage-prefix", "history/lineage-and-competitors"], why: "a later snapshot keeps every earlier fact, byte for byte, in order (L1)" },
  { history: "doesNotExtend", vectors: ["history/lineage-prefix", "history/lineage-rewritten"], why: "a fact's value was changed in place: each snapshot is valid alone, and together they break L1" },
);
reject("history", "reject-supersedes-unknown", histText, () => rawHistory([l1, l2, l3, { ...l4, supersedes: hex("never-accepted") }, l5]), "supersedes-unknown", { law: "L3" });
reject("history", "reject-supersedes-cross-lineage", histText, () => rawHistory([l1, l2, { ...l3, supersedes: l1.id }]), "supersedes-cross-lineage", { law: "L3" });
reject("history", "reject-supersedes-not-later", histText, () => rawHistory([l1, l2, l3, { ...l4, asOf: I("2026-07-02T06:00:00Z") }]), "supersedes-not-later", { law: "L3" });
reject("history", "reject-supersedes-fork", histText, () => rawHistory([l1, l2, l3, l4, { ...l5, supersedes: l1.id }]), "supersedes-not-head", { law: "L3" });
reject("history", "reject-supersedes-missing", histText, () => rawHistory([l1, l2, l3, l4, { ...l5, supersedes: null }]), "supersedes-missing", { law: "L3" });
reject("history", "reject-id-mismatch-inside", histText, () => rawHistory([l1, { ...l2, id: hex("a stated id") }, l3]), "fact-id-mismatch", { law: "L2" });

// view — L4 as-of visibility.
const viewTree = (at, facts, visible) =>
  new F.Rec([["kind", "asOfView"], ["wireVersion", F.WIRE_VERSION], ["at", at], ["history", hDoc(facts)], ["visible", visible]]);
const view = (name, at) => add("view", name, "round-trip", enc(viewTree(at, lineage, F.visibleAt(lineage, I(at).ticks))), { law: "L4" });
view("before-any", "2026-07-01T00:00:00Z");
view("at-first-assert", "2026-07-02T06:00:00Z");
view("before-revision", "2026-07-08T23:59:59.9999999Z");
view("after-revision", "2026-07-09T06:00:00Z");
view("latest", "2026-08-01T00:00:00Z");
const viewText = (at, visible) => F.encode(viewTree(at, lineage, visible));
const atRev = "2026-07-09T06:00:00Z";
const correct = F.visibleAt(lineage, I(atRev).ticks);
reject("view", "reject-shows-superseded", viewText(atRev, correct), () => viewText(atRev, [...correct, l1.id].sort(F.ordinal)), "view-mismatch", { law: "L4" });
reject("view", "reject-hides-current", viewText(atRev, correct), () => viewText(atRev, correct.filter((x) => x !== l2.id)), "view-mismatch", { law: "L4" });
const early = "2026-07-04T00:00:00Z";
const earlyVisible = F.visibleAt(lineage, I(early).ticks);
reject("view", "reject-shows-future", viewText(early, earlyVisible), () => viewText(early, [...earlyVisible, l4.id].sort(F.ordinal)), "view-mismatch", { law: "L4" });
reject("view", "reject-unsorted", viewText(atRev, correct), () => viewText(atRev, [...correct].reverse()), "view-mismatch", { law: "L4" });

// status — forecastness (§6.5) and freshness (§6.6), derived, never declared.
const statusTreeOf = (f, staleness, current, at, forecast, fresh) => F.statusTree({ fact: f, staleness, current, at: I(at), forecast, fresh });
const status = (name, f, staleness, current, at) =>
  add("status", name, "round-trip", enc(statusTreeOf(f, staleness, current, at, F.isForecast(f), F.isFresh(staleness, f, current, I(at).ticks))));
const fresh24 = { kind: "freshFor", windowSeconds: 86400 };
status("actual-fresh-for-window", base, fresh24, true, "2026-07-03T06:00:00Z");
status("actual-stale-after-window", base, fresh24, true, "2026-07-03T06:00:00.0000001Z");
status("forecast-until-superseded", forecastFact, { kind: "untilSuperseded" }, true, "2026-07-20T00:00:00Z");
status("superseded-is-stale", l1, { kind: "untilSuperseded" }, false, "2026-07-20T00:00:00Z");
status("upstream-changed-is-stale", l4, { kind: "untilUpstreamChange" }, false, "2026-07-20T00:00:00Z");
const statusText = (f, st, cur, at, fc, fr) => F.encode(statusTreeOf(f, st, cur, at, fc, fr));
reject("status", "reject-forecast-declared", statusText(base, fresh24, true, "2026-07-03T06:00:00Z", false, true), (x) => x.replace('"forecast":false', '"forecast":true'), "status-mismatch");
reject("status", "reject-fresh-past-window", statusText(base, fresh24, true, "2026-07-04T00:00:00Z", false, false), (x) => x.replace('"fresh":false', '"fresh":true'), "status-mismatch");
reject("status", "reject-superseded-fresh", statusText(l1, { kind: "untilSuperseded" }, false, "2026-07-20T00:00:00Z", false, false), (x) => x.replace('"fresh":false', '"fresh":true'), "status-mismatch");

// modelled-fact — §11: domain-neutral model outputs, structurally and cryptographically separated from observed Facts.
function modelledFact(m) {
  const mf = {
    id: "",
    subject: m.subject ?? { hierarchy: "product", path: ["acme", "widget-x"] },
    metric: m.metric ?? "revenue",
    value: m.value,
    period: {
      from: I(m.from ?? "2026-04-01T00:00:00Z"),
      to: I(m.to ?? "2026-07-01T00:00:00Z"),
      label: m.label === undefined ? "Q2-2026" : m.label,
    },
    asOf: I(m.asOf ?? "2026-07-02T06:00:00Z"),
    model: {
      modelId: m.model?.modelId ?? "elasticity-panel-v1",
      modelVersion: m.model?.modelVersion ?? "2026-q2-v1",
      specHash: m.model?.specHash ?? addr("model-spec-v1"),
      datasetVintageHash: m.model?.datasetVintageHash ?? addr("dataset-vintage-2026-q2"),
      providerId: m.model?.providerId ?? "ridge-ols",
      runMode: m.model?.runMode ?? "frozen",
    },
    uncertainty: m.uncertainty ?? null,
    evidence: {
      resultRef: m.resultRef ?? null,
      inputHashes: m.inputs ?? [addr("orders-2026-q2"), addr("refunds-2026-q2"), "run:2026-07-02"],
      triggerRef: m.triggerRef ?? null,
    },
    disclosure: m.disclosure ?? { kind: "surfaceable" },
  };
  mf.id = F.modelledFactId(mf);
  return mf;
}
const mfBytes = (mf) => enc(F.modelledFactValueTree(mf));

const mfBase = modelledFact({ value: scalar("412000.00") });
add("modelled-fact", "frozen-scalar", "hash", mfBytes(mfBase), { law: "L2" });
const mfNoInputs = modelledFact({ value: scalar("412000.00"), inputs: [] });
add("modelled-fact", "frozen-scalar-no-inputs", "hash", mfBytes(mfNoInputs), { law: "L2" });
const mfExtended = modelledFact({
  value: { kind: "interval", low: "390000.00", high: "435000.00" },
  model: { runMode: "extendedPreview" },
  uncertainty: {
    standardError: "11479.59",
    lower: "390000.00",
    upper: "435000.00",
    confidenceLevel: "0.95",
    distributionSummary: null,
    method: "analytic",
  },
});
add("modelled-fact", "extended-preview-interval", "hash", mfBytes(mfExtended), { law: "L2" });
const mfRefit = modelledFact({
  value: buckets([["p90", "455000.00"], ["p10", "371000.00"], ["p50", "412000.00"]]),
  model: { runMode: "refitPreview", providerId: "hierarchical-bayes" },
  uncertainty: {
    standardError: "21500.00",
    lower: "371000.00",
    upper: "455000.00",
    confidenceLevel: "0.90",
    distributionSummary: new Map([["p95", "462000.00"], ["p05", "364000.00"], ["p50", "412000.00"]]),
    method: "posterior-draws",
  },
});
add("modelled-fact", "refit-preview-distribution", "hash", mfBytes(mfRefit), { law: "L2" });
const mfPromotedSeries = modelledFact({
  value: { kind: "series", address: addr("modelled-weekly-2026-q2"), locator: null },
  metric: "revenue_weekly",
  model: { runMode: "promoted" },
  uncertainty: {
    standardError: "1420.50",
    lower: null,
    upper: null,
    confidenceLevel: null,
    distributionSummary: null,
    method: "bootstrap",
  },
});
add("modelled-fact", "promoted-series", "hash", mfBytes(mfPromotedSeries), { law: "L2" });
const mfOutsideFrame = modelledFact({
  value: scalar("412000.00"),
  label: null,
  asOf: "2026-08-15T12:30:00Z",
  resultRef: "result:model-run-0815",
  triggerRef: "schedule:weekly-model",
  uncertainty: {
    standardError: "8500.00",
    lower: "395000.00",
    upper: "429000.00",
    confidenceLevel: "0.95",
    distributionSummary: null,
    method: "analytic",
  },
  disclosure: { kind: "restricted", policy: "licensed-panel-terms" },
});
add("modelled-fact", "outside-frame-differs", "hash", mfBytes(mfOutsideFrame), { law: "L2" });
const mfPermuted = modelledFact({
  value: scalar("412000.00"),
  inputs: ["run:2026-07-02", addr("refunds-2026-q2"), addr("orders-2026-q2")],
});
add("modelled-fact", "inputs-permuted", "hash", mfBytes(mfPermuted), { law: "L2" });
const mfModeDiffers = modelledFact({ value: scalar("412000.00"), model: { runMode: "promoted" } });
add("modelled-fact", "run-mode-differs", "hash", mfBytes(mfModeDiffers), { law: "L2" });
const mfSpecDiffers = modelledFact({ value: scalar("412000.00"), model: { specHash: addr("model-spec-v2") } });
add("modelled-fact", "spec-hash-differs", "hash", mfBytes(mfSpecDiffers), { law: "L2" });
const mfVintageDiffers = modelledFact({ value: scalar("412000.00"), model: { datasetVintageHash: addr("dataset-vintage-2026-q2-restated") } });
add("modelled-fact", "vintage-hash-differs", "hash", mfBytes(mfVintageDiffers), { law: "L2" });
const mfValueDiffers = modelledFact({ value: scalar("398500.00") });
add("modelled-fact", "value-differs", "hash", mfBytes(mfValueDiffers), { law: "L2" });
const mfScaleDiffers = modelledFact({ value: scalar("412000.0") });
add("modelled-fact", "scale-differs", "hash", mfBytes(mfScaleDiffers), { law: "L2" });
const mfNonAscii = modelledFact({
  value: scalar("17"),
  subject: { hierarchy: "store", path: ["zürich", "café-😀"] },
  metric: "visits",
  model: { modelId: "demand-café-😀", modelVersion: "v1-ü" },
  inputs: ["token:ü😀"],
});
add("modelled-fact", "non-ascii", "hash", mfBytes(mfNonAscii), { law: "L2" });

relations.push(
  { ids: "distinct", vectors: ["identity/computed-scalar", "modelled-fact/frozen-scalar"], why: "a modelled-fact id uses the 'modelled-fact' frame label and model provenance (§11.5), so it never collides with an observed fact over the same subject, metric, period, value and inputs" },
  { ids: "distinct", vectors: ["identity/asserted-scalar", "modelled-fact/frozen-scalar-no-inputs"], why: "even over identical subject, metric, period, value and empty inputs, a modelled-fact id never collides with a humanAsserted fact id (§11.5)" },
  { ids: "equal", vectors: ["modelled-fact/frozen-scalar", "modelled-fact/outside-frame-differs"], why: "asOf, period label, uncertainty, resultRef, triggerRef and disclosure are outside a modelled-fact's identity frame (§11.5)" },
  { ids: "equal", vectors: ["modelled-fact/frozen-scalar", "modelled-fact/inputs-permuted"], why: "input hashes are sorted ordinally into the modelled-fact identity frame (§11.5)" },
  { ids: "distinct", vectors: ["modelled-fact/frozen-scalar", "modelled-fact/run-mode-differs"], why: "runMode is inside the modelled-fact identity frame (§11.5)" },
  { ids: "distinct", vectors: ["modelled-fact/frozen-scalar", "modelled-fact/spec-hash-differs"], why: "specHash is inside the modelled-fact identity frame (§11.5)" },
  { ids: "distinct", vectors: ["modelled-fact/frozen-scalar", "modelled-fact/vintage-hash-differs"], why: "datasetVintageHash is inside the modelled-fact identity frame (§11.5)" },
  { ids: "distinct", vectors: ["modelled-fact/frozen-scalar", "modelled-fact/value-differs"], why: "valueHash is inside the modelled-fact identity frame (§11.5)" },
  { ids: "distinct", vectors: ["modelled-fact/frozen-scalar", "modelled-fact/scale-differs"], why: "decimal text scale enters valueHash in the modelled-fact identity frame (§3.3, §11.5)" },
);

const mfBaseText = F.encode(F.modelledFactValueTree(mfBase));
const mfExtendedText = F.encode(F.modelledFactValueTree(mfExtended));
const mfRefitText = F.encode(F.modelledFactValueTree(mfRefit));
add("modelled-fact", "accept-unknown-member", "accept", Buffer.from(mfBaseText.slice(0, -1) + ',"annotation":{"note":"added by a later version"}}', "utf8"), {
  interpretation: `reads as modelled-fact/frozen-scalar, id ${mfBase.id}: the unknown member is ignored`,
  sameAs: "modelled-fact/frozen-scalar",
});

// Cross-type refusals (§11.6): observed Fact <-> ModelledFact can never cross-parse or enter Fact histories/statuses.
reject("modelled-fact", "reject-fact-as-modelled-fact", baseText, (x) => x.replace('"kind":"fact"', '"kind":"modelled-fact"'), "shape-invalid");
reject("modelled-fact", "reject-modelled-fact-as-fact", mfBaseText, (x) => x.replace('"kind":"modelled-fact"', '"kind":"fact"'), "shape-invalid");
const mfInHistoryTree = new F.Rec([["kind", "factHistory"], ["wireVersion", F.WIRE_VERSION], ["facts", [F.modelledFactValueTree(mfBase)]]]);
add("modelled-fact", "reject-modelled-fact-in-fact-history", "reject", enc(mfInHistoryTree), { rejectClass: "kind-unknown" });
const mfInStatusTree = new F.Rec([
  ["kind", "factStatus"],
  ["wireVersion", F.WIRE_VERSION],
  ["fact", F.modelledFactValueTree(mfBase)],
  ["staleness", new F.Rec([["kind", "untilSuperseded"]])],
  ["current", true],
  ["at", "2026-07-03T06:00:00Z"],
  ["forecast", false],
  ["fresh", true],
]);
add("modelled-fact", "reject-modelled-fact-in-fact-status", "reject", enc(mfInStatusTree), { rejectClass: "kind-unknown" });

// ModelledFact identity, provenance, uncertainty, instant and encoding refusals.
reject("modelled-fact", "reject-id-mismatch", mfBaseText, (x) => x.replace(mfBase.id, hex("not-this-modelled-fact")), "fact-id-mismatch", { law: "L2" });
reject("modelled-fact", "reject-run-mode-unknown", mfBaseText, (x) => x.replace('"runMode":"frozen"', '"runMode":"exploratory"'), "shape-invalid");
reject("modelled-fact", "reject-spec-hash-invalid", mfBaseText, (x) => x.replace(`"specHash":"${mfBase.model.specHash}"`, '"specHash":"sha1:0123456789abcdef0123456789abcdef"'), "shape-invalid");
reject("modelled-fact", "reject-vintage-hash-invalid", mfBaseText, (x) => x.replace(`"datasetVintageHash":"${mfBase.model.datasetVintageHash}"`, '"datasetVintageHash":"not-a-hash"'), "shape-invalid");
reject("modelled-fact", "reject-model-id-pipe", mfBaseText, (x) => x.replace('"modelId":"elasticity-panel-v1"', '"modelId":"elasticity|panel"'), "token-invalid");
reject("modelled-fact", "reject-model-version-pipe", mfBaseText, (x) => x.replace('"modelVersion":"2026-q2-v1"', '"modelVersion":"2026|q2"'), "token-invalid");
reject("modelled-fact", "reject-provider-id-pipe", mfBaseText, (x) => x.replace('"providerId":"ridge-ols"', '"providerId":"ridge|ols"'), "token-invalid");
reject("modelled-fact", "reject-uncertainty-omitted", mfBaseText, (x) => x.replace(',"uncertainty":null', ""), "shape-invalid");
reject("modelled-fact", "reject-uncertainty-se-negative", mfExtendedText, (x) => x.replace('"standardError":"11479.59"', '"standardError":"-11479.59"'), "decimal-invalid");
reject("modelled-fact", "reject-uncertainty-interval-inverted", mfExtendedText, (x) => x.replace('"lower":"390000.00","upper":"435000.00"', '"lower":"435000.00","upper":"390000.00"'), "interval-inverted");
reject("modelled-fact", "reject-uncertainty-half-interval", mfExtendedText, (x) => x.replace('"upper":"435000.00"', '"upper":null'), "shape-invalid");
reject("modelled-fact", "reject-uncertainty-confidence-range", mfExtendedText, (x) => x.replace('"confidenceLevel":"0.95"', '"confidenceLevel":"1.0"'), "decimal-invalid");
reject("modelled-fact", "reject-uncertainty-confidence-without-interval", mfExtendedText, (x) => x.replace('"lower":"390000.00","upper":"435000.00"', '"lower":null,"upper":null'), "shape-invalid");
reject("modelled-fact", "reject-uncertainty-summary-empty", mfRefitText, (x) => x.replace('"distributionSummary":{"p05":"364000.00","p50":"412000.00","p95":"462000.00"}', '"distributionSummary":{}'), "shape-invalid");
reject("modelled-fact", "reject-uncertainty-summary-key-token", mfRefitText, (x) => x.replace('"p05":', '"p=05":'), "token-invalid");
reject("modelled-fact", "reject-as-of-invalid", mfBaseText, (x) => x.replace('"asOf":"2026-07-02T06:00:00Z"', '"asOf":"2026-07-02T06:00:00+00:00"'), "instant-invalid");
reject("modelled-fact", "reject-member-order", mfBaseText, (x) => x.replace('"kind":"modelled-fact","wireVersion":1', '"wireVersion":1,"kind":"modelled-fact"'), "not-canonical");
reject("modelled-fact", "reject-duplicate-key-with-unknown-member", mfBaseText, (x) => x.replace('"metric":"revenue"', '"metric":"revenue","metric":"revenue"').slice(0, -1) + ',"_ext":1}', "shape-invalid");
reject("modelled-fact", "reject-member-order-with-unknown-member", mfBaseText, (x) => x.replace('"kind":"modelled-fact","wireVersion":1', '"wireVersion":1,"kind":"modelled-fact"').slice(0, -1) + ',"_ext":1}', "not-canonical");
reject("modelled-fact", "reject-uncertainty-summary-order-with-unknown-member", mfRefitText, (x) => x.replace('"p05":"364000.00","p50":"412000.00","p95":"462000.00"', '"p95":"462000.00","p50":"412000.00","p05":"364000.00"').slice(0, -1) + ',"_ext":1}', "not-canonical");

// ── §12 epistemic claims and claim certificates ──────────────────────────────────────────────
const SUBJ_WIDGET = { hierarchy: "product", path: ["acme", "widget-x"] };
const SUBJ_GADGET = { hierarchy: "product", path: ["acme", "gadget-y"] };
const SUBJ_ACME = { hierarchy: "product", path: ["acme"] };
const WIN_Q1 = {
  period: { from: I("2026-01-01T00:00:00Z"), to: I("2026-04-01T00:00:00Z"), label: "Q1-2026" },
  completeness: "complete",
};
const WIN_Q2 = {
  period: { from: I("2026-04-01T00:00:00Z"), to: I("2026-07-01T00:00:00Z"), label: "Q2-2026" },
  completeness: "complete",
};
const WIN_JUL_MTD = {
  period: { from: I("2026-07-01T00:00:00Z"), to: I("2026-07-15T00:00:00Z"), label: "Jul-2026-MTD" },
  completeness: "partialMtd",
};
const WIN_JUN_FULL = {
  period: { from: I("2026-06-01T00:00:00Z"), to: I("2026-07-01T00:00:00Z"), label: "Jun-2026" },
  completeness: "complete",
};
const WIN_W28_WTD = {
  period: { from: I("2026-07-06T00:00:00Z"), to: I("2026-07-09T00:00:00Z"), label: "W28-2026-WTD" },
  completeness: "partialWtd",
};
const LAW_ADD_BOTH = { acrossSubjects: "additive", overTime: "additive" };
const LAW_NON_ADD_RATIO = { acrossSubjects: "nonAdditive", overTime: "nonAdditive" };

function claimSource(m) {
  return {
    factId: m.factId,
    subject: m.subject ?? SUBJ_WIDGET,
    metric: m.metric ?? "revenue",
    temporalWindow: m.temporalWindow ?? WIN_Q2,
    unit: m.unit ?? "[GBP]",
    rollUpLaw: m.rollUpLaw ?? LAW_ADD_BOTH,
    value: m.value,
    methodId: m.methodId ?? "rollup.v2",
    sourceMethodRung: m.sourceMethodRung === undefined ? "observation" : m.sourceMethodRung,
  };
}

function mintCertificate(claim, rawSources, overrides = {}) {
  const sources = [...rawSources].sort((a, b) => F.ordinal(a.factId, b.factId));
  let minSrc = overrides.minSourceMethodRung;
  let maxClm = overrides.maxClaimRung;
  if (minSrc === undefined || maxClm === undefined) {
    try {
      const derived = F.verifyClaimTree(claim, sources);
      if (minSrc === undefined) minSrc = derived.minSourceMethodRung;
      if (maxClm === undefined) maxClm = derived.maxClaimRung;
    } catch {
      minSrc = minSrc ?? "observation";
      maxClm = maxClm ?? claim.root.binding.epistemicRung;
    }
  }
  const cert = {
    scheme: overrides.scheme ?? F.CLAIM_CERTIFICATE_SCHEME,
    certificateId: "",
    claim,
    sources,
    minSourceMethodRung: minSrc,
    maxClaimRung: maxClm,
  };
  cert.certificateId = overrides.certificateId ?? F.claimCertificateId(cert);
  return cert;
}

const certBytes = (c) => enc(F.claimCertificateValueTree(c));
const claimTreeBytes = (t) => enc(F.claimTreeValueTree(t));

// Shared source records for claim vectors.
const srcRevQ1 = claimSource({
  factId: hex("claim-src-rev-q1"),
  temporalWindow: WIN_Q1,
  unit: "k[GBP]",
  value: "400.00",
  methodId: "ledger.close",
  sourceMethodRung: "comparison",
});
const srcRevQ2 = claimSource({
  factId: hex("claim-src-rev-q2"),
  temporalWindow: WIN_Q2,
  unit: "k[GBP]",
  value: "500.00",
  methodId: "ledger.close",
  sourceMethodRung: "comparison",
});
const srcRevGadgetQ2 = claimSource({
  factId: hex("claim-src-rev-gadget-q2"),
  subject: SUBJ_GADGET,
  temporalWindow: WIN_Q2,
  unit: "k[GBP]",
  value: "300.00",
  methodId: "ledger.close",
  sourceMethodRung: "observation",
});
const srcNetLossQ2 = claimSource({
  factId: hex("claim-src-net-loss-q2"),
  metric: "operating_margin_amount",
  temporalWindow: WIN_Q2,
  unit: "[GBP]",
  value: "-12500.00",
  methodId: "ledger.close",
  sourceMethodRung: null, // unannotated -> fail-safe "observation"
});
const srcShareQ1 = claimSource({
  factId: hex("claim-src-share-q1"),
  metric: "conversion_rate",
  temporalWindow: WIN_Q1,
  unit: "%",
  rollUpLaw: LAW_NON_ADD_RATIO,
  value: "10.0",
  methodId: "funnel.summary",
  sourceMethodRung: "comparison",
});
const srcShareQ2 = claimSource({
  factId: hex("claim-src-share-q2"),
  metric: "conversion_rate",
  temporalWindow: WIN_Q2,
  unit: "%",
  rollUpLaw: LAW_NON_ADD_RATIO,
  value: "12.0",
  methodId: "funnel.summary",
  sourceMethodRung: "comparison",
});
const srcShareGadgetQ2 = claimSource({
  factId: hex("claim-src-share-gadget-q2"),
  subject: SUBJ_GADGET,
  metric: "conversion_rate",
  temporalWindow: WIN_Q2,
  unit: "%",
  rollUpLaw: LAW_NON_ADD_RATIO,
  value: "20.0",
  methodId: "funnel.summary",
  sourceMethodRung: "observation",
});
const srcRevJunFull = claimSource({
  factId: hex("claim-src-rev-jun-full"),
  temporalWindow: WIN_JUN_FULL,
  unit: "[GBP]",
  value: "160000.00",
  methodId: "ledger.daily",
  sourceMethodRung: "comparison",
});
const srcRevJulMtd = claimSource({
  factId: hex("claim-src-rev-jul-mtd"),
  temporalWindow: WIN_JUL_MTD,
  unit: "[GBP]",
  value: "80000.00",
  methodId: "ledger.daily",
  sourceMethodRung: "comparison",
});
const srcRevW28Wtd = claimSource({
  factId: hex("claim-src-rev-w28-wtd"),
  temporalWindow: WIN_W28_WTD,
  unit: "[GBP]",
  value: "35000.00",
  methodId: "ledger.daily",
  sourceMethodRung: "observation",
});
const srcOlsQ2 = claimSource({
  factId: hex("claim-src-ols-q2"),
  temporalWindow: WIN_Q2,
  unit: "[GBP]",
  value: "500000.00",
  methodId: "ols.panel",
  sourceMethodRung: "association",
});
const srcOlsQ1 = claimSource({
  factId: hex("claim-src-ols-q1"),
  temporalWindow: WIN_Q1,
  unit: "[GBP]",
  value: "400000.00",
  methodId: "ols.panel",
  sourceMethodRung: "association",
});
const srcRctControl = claimSource({
  factId: hex("claim-src-rct-control"),
  subject: SUBJ_GADGET,
  temporalWindow: WIN_Q2,
  unit: "[GBP]",
  value: "200000.00",
  methodId: "rct.holdout",
  sourceMethodRung: "causal",
});
const srcRctTreated = claimSource({
  factId: hex("claim-src-rct-treated"),
  subject: SUBJ_WIDGET,
  temporalWindow: WIN_Q2,
  unit: "[GBP]",
  value: "230000.00",
  methodId: "rct.holdout",
  sourceMethodRung: "causal",
});

// 1-2. Standalone ClaimTree round-trip vectors
const treePointObs = {
  claimId: "claim.rev.q2.point",
  root: {
    binding: {
      subject: SUBJ_WIDGET,
      metric: "revenue",
      temporalWindow: WIN_Q2,
      unit: "[GBP]",
      rollUpLaw: LAW_ADD_BOTH,
      epistemicRung: "observation",
    },
    verbClass: "observed",
    qualifiers: [],
    form: {
      kind: "point",
      sourceFactId: srcRevQ2.factId,
      statedValue: "500000.00",
      renderedSign: "unsigned",
    },
  },
};
add("claims", "tree-point-observation", "round-trip", claimTreeBytes(treePointObs));

const treeComposite = {
  claimId: "claim.q2.composite",
  root: {
    binding: {
      subject: SUBJ_WIDGET,
      metric: "revenue",
      temporalWindow: WIN_Q2,
      unit: "[GBP]",
      rollUpLaw: LAW_ADD_BOTH,
      epistemicRung: "observation",
    },
    verbClass: "observed",
    qualifiers: [],
    form: {
      kind: "composite",
      children: [
        treePointObs.root,
        {
          binding: {
            subject: SUBJ_WIDGET,
            metric: "revenue",
            temporalWindow: WIN_Q2,
            unit: "[GBP]",
            rollUpLaw: LAW_ADD_BOTH,
            epistemicRung: "causal",
          },
          verbClass: "lifted",
          qualifiers: [],
          form: {
            kind: "comparison",
            focalFactId: srcRctTreated.factId,
            baselineFactId: srcRctControl.factId,
            baselineSubject: SUBJ_GADGET,
            baselineWindow: WIN_Q2,
            comparisonScale: "absoluteDifference",
            direction: "increase",
            statedDelta: "30000.00",
            renderedSign: "explicitPlus",
          },
        },
      ],
    },
  },
};
add("claims", "tree-composite-multi-rung", "round-trip", claimTreeBytes(treeComposite));

// 3-12. Positive ClaimCertificate hash vectors (claim-certificate-sha256-v1)
const certPointObs = mintCertificate(treePointObs, [srcRevQ2]);
add("claims", "cert-point-observation", "hash", certBytes(certPointObs));

const certAccountingParens = mintCertificate(
  {
    claimId: "claim.margin.loss.q2",
    root: {
      binding: {
        subject: SUBJ_WIDGET,
        metric: "operating_margin_amount",
        temporalWindow: WIN_Q2,
        unit: "[GBP]",
        rollUpLaw: LAW_ADD_BOTH,
        epistemicRung: "observation",
      },
      verbClass: "observed",
      qualifiers: [],
      form: {
        kind: "point",
        sourceFactId: srcNetLossQ2.factId,
        statedValue: "-12500.00",
        renderedSign: "accountingParens",
      },
    },
  },
  [srcNetLossQ2],
);
add("claims", "cert-point-accounting-parens", "hash", certBytes(certAccountingParens));

const certCompRelPct = mintCertificate(
  {
    claimId: "claim.rev.q2.vs.q1.rel",
    root: {
      binding: {
        subject: SUBJ_WIDGET,
        metric: "revenue",
        temporalWindow: WIN_Q2,
        unit: "%",
        rollUpLaw: LAW_ADD_BOTH,
        epistemicRung: "comparison",
      },
      verbClass: "compared",
      qualifiers: [],
      form: {
        kind: "comparison",
        focalFactId: srcRevQ2.factId,
        baselineFactId: srcRevQ1.factId,
        baselineSubject: SUBJ_WIDGET,
        baselineWindow: WIN_Q1,
        comparisonScale: "relativePercent",
        direction: "increase",
        statedDelta: "25",
        renderedSign: "explicitPlus",
      },
    },
  },
  [srcRevQ2, srcRevQ1],
);
add("claims", "cert-comparison-relative-percent", "hash", certBytes(certCompRelPct));

const certCompPp = mintCertificate(
  {
    claimId: "claim.conv.q2.vs.q1.pp",
    root: {
      binding: {
        subject: SUBJ_WIDGET,
        metric: "conversion_rate",
        temporalWindow: WIN_Q2,
        unit: "%",
        rollUpLaw: LAW_NON_ADD_RATIO,
        epistemicRung: "comparison",
      },
      verbClass: "compared",
      qualifiers: [],
      form: {
        kind: "comparison",
        focalFactId: srcShareQ2.factId,
        baselineFactId: srcShareQ1.factId,
        baselineSubject: SUBJ_WIDGET,
        baselineWindow: WIN_Q1,
        comparisonScale: "percentagePoints",
        direction: "increase",
        statedDelta: "2.0",
        renderedSign: "explicitPlus",
      },
    },
  },
  [srcShareQ2, srcShareQ1],
);
add("claims", "cert-comparison-percentage-points", "hash", certBytes(certCompPp));

const certCompBps = mintCertificate(
  {
    claimId: "claim.conv.q2.vs.q1.bps",
    root: {
      binding: {
        subject: SUBJ_WIDGET,
        metric: "conversion_rate",
        temporalWindow: WIN_Q2,
        unit: "1",
        rollUpLaw: LAW_NON_ADD_RATIO,
        epistemicRung: "comparison",
      },
      verbClass: "compared",
      qualifiers: [],
      form: {
        kind: "comparison",
        focalFactId: srcShareQ2.factId,
        baselineFactId: srcShareQ1.factId,
        baselineSubject: SUBJ_WIDGET,
        baselineWindow: WIN_Q1,
        comparisonScale: "basisPoints",
        direction: "increase",
        statedDelta: "200",
        renderedSign: "explicitPlus",
      },
    },
  },
  [srcShareQ2, srcShareQ1],
);
add("claims", "cert-comparison-basis-points", "hash", certBytes(certCompBps));

const certPartialMtdQualified = mintCertificate(
  {
    claimId: "claim.rev.jul.mtd.vs.jun",
    root: {
      binding: {
        subject: SUBJ_WIDGET,
        metric: "revenue",
        temporalWindow: WIN_JUL_MTD,
        unit: "[GBP]",
        rollUpLaw: LAW_ADD_BOTH,
        epistemicRung: "comparison",
      },
      verbClass: "compared",
      qualifiers: ["partialWindow"],
      form: {
        kind: "comparison",
        focalFactId: srcRevJulMtd.factId,
        baselineFactId: srcRevJunFull.factId,
        baselineSubject: SUBJ_WIDGET,
        baselineWindow: WIN_JUN_FULL,
        comparisonScale: "absoluteDifference",
        direction: "decrease",
        statedDelta: "-80000.00",
        renderedSign: "minus",
      },
    },
  },
  [srcRevJulMtd, srcRevJunFull],
);
add("claims", "cert-comparison-partial-mtd-qualified", "hash", certBytes(certPartialMtdQualified));

const certAggAdditiveSum = mintCertificate(
  {
    claimId: "claim.rev.acme.q2.sum",
    root: {
      binding: {
        subject: SUBJ_ACME,
        metric: "revenue",
        temporalWindow: WIN_Q2,
        unit: "[GBP]",
        rollUpLaw: LAW_ADD_BOTH,
        epistemicRung: "observation",
      },
      verbClass: "observed",
      qualifiers: [],
      form: {
        kind: "aggregation",
        axis: "acrossSubjects",
        operator: "unweightedSum",
        operandFactIds: [srcRevQ2.factId, srcRevGadgetQ2.factId],
        weights: null,
        statedValue: "800000.00",
        renderedSign: "unsigned",
      },
    },
  },
  [srcRevQ2, srcRevGadgetQ2],
);
add("claims", "cert-aggregation-additive-sum", "hash", certBytes(certAggAdditiveSum));

const certAggWeightedRatio = mintCertificate(
  {
    claimId: "claim.conv.acme.q2.weighted",
    root: {
      binding: {
        subject: SUBJ_ACME,
        metric: "conversion_rate",
        temporalWindow: WIN_Q2,
        unit: "%",
        rollUpLaw: LAW_NON_ADD_RATIO,
        epistemicRung: "observation",
      },
      verbClass: "observed",
      qualifiers: ["weighted"],
      form: {
        kind: "aggregation",
        axis: "acrossSubjects",
        operator: "denominatorWeighted",
        operandFactIds: [srcShareQ2.factId, srcShareGadgetQ2.factId],
        weights: ["300", "100"], // (300*12 + 100*20)/400 = 5600/400 = 14
        statedValue: "14.0",
        renderedSign: "unsigned",
      },
    },
  },
  [srcShareQ2, srcShareGadgetQ2],
);
add("claims", "cert-aggregation-non-additive-weighted", "hash", certBytes(certAggWeightedRatio));

const certCausalRct = mintCertificate(
  {
    claimId: "claim.rev.rct.lift",
    root: {
      binding: {
        subject: SUBJ_WIDGET,
        metric: "revenue",
        temporalWindow: WIN_Q2,
        unit: "[GBP]",
        rollUpLaw: LAW_ADD_BOTH,
        epistemicRung: "causal",
      },
      verbClass: "lifted",
      qualifiers: [],
      form: {
        kind: "comparison",
        focalFactId: srcRctTreated.factId,
        baselineFactId: srcRctControl.factId,
        baselineSubject: SUBJ_GADGET,
        baselineWindow: WIN_Q2,
        comparisonScale: "absoluteDifference",
        direction: "increase",
        statedDelta: "30000.00",
        renderedSign: "explicitPlus",
      },
    },
  },
  [srcRctTreated, srcRctControl],
);
add("claims", "cert-causal-rct-lift", "hash", certBytes(certCausalRct));

const certComposite = mintCertificate(treeComposite, [srcRevQ2, srcRctTreated, srcRctControl]);
add("claims", "cert-composite-multi-rung", "hash", certBytes(certComposite));

// 13. Forward-compatibility accept vector
const certPointObsText = F.encode(F.claimCertificateValueTree(certPointObs));
add(
  "claims",
  "accept-unknown-member",
  "accept",
  Buffer.from(certPointObsText.slice(0, -1) + ',"auditNote":{"reviewer":"verifier-v2"}}', "utf8"),
  {
    interpretation: `reads as claims/cert-point-observation, certificateId ${certPointObs.certificateId}: the unknown member is ignored`,
    sameAs: "claims/cert-point-observation",
  },
);

// 14-27. Semantic ClaimRefusal reject vectors (E1, E2, E3, E6, E7, epistemicOverclaim)
// E1: entity swap (binding names gadget-y while citing widget-x's fact)
add(
  "claims",
  "reject-e1-entity-swap",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e1.entity.swap",
        root: {
          ...treePointObs.root,
          binding: { ...treePointObs.root.binding, subject: SUBJ_GADGET },
        },
      },
      [srcRevQ2],
    ),
  ),
  { rejectClass: "E1" },
);

// E1: temporal-window swap on comparison (focalFactId and baselineFactId swapped relative to Q2 vs Q1 windows)
add(
  "claims",
  "reject-e1-temporal-window-swap",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e1.window.swap",
        root: {
          ...certCompRelPct.claim.root,
          form: {
            ...certCompRelPct.claim.root.form,
            focalFactId: srcRevQ1.factId,
            baselineFactId: srcRevQ2.factId,
          },
        },
      },
      [srcRevQ1, srcRevQ2],
    ),
  ),
  { rejectClass: "E1" },
);

// E2: accounting parentheses sign inversion — source is -12500.00 "(12,500.00)", claim states +12500.00
add(
  "claims",
  "reject-e2-accounting-parens-sign-inversion",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e2.accounting.sign",
        root: {
          ...certAccountingParens.claim.root,
          form: {
            ...certAccountingParens.claim.root.form,
            statedValue: "12500.00",
            renderedSign: "explicitPlus",
          },
        },
      },
      [srcNetLossQ2],
    ),
  ),
  { rejectClass: "E2" },
);

// E2: chronological direction reversal — earlier Q1 placed as focal and later Q2 placed as baseline
add(
  "claims",
  "reject-e2-chronological-direction-reversal",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e2.chronological.reversal",
        root: {
          binding: {
            subject: SUBJ_WIDGET,
            metric: "revenue",
            temporalWindow: WIN_Q1,
            unit: "%",
            rollUpLaw: LAW_ADD_BOTH,
            epistemicRung: "comparison",
          },
          verbClass: "compared",
          qualifiers: [],
          form: {
            kind: "comparison",
            focalFactId: srcRevQ1.factId,
            baselineFactId: srcRevQ2.factId,
            baselineSubject: SUBJ_WIDGET,
            baselineWindow: WIN_Q2,
            comparisonScale: "relativePercent",
            direction: "decrease",
            statedDelta: "-20",
            renderedSign: "minus",
          },
        },
      },
      [srcRevQ1, srcRevQ2],
    ),
  ),
  { rejectClass: "E2" },
);

// E3: currency erasure — k[GBP] source claimed in dimensionless unit "1"
add(
  "claims",
  "reject-e3-currency-erasure",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e3.currency.erasure",
        root: {
          ...treePointObs.root,
          binding: { ...treePointObs.root.binding, unit: "1" },
        },
      },
      [srcRevQ2],
    ),
  ),
  { rejectClass: "E3" },
);

// E3: relative % vs absolute percentage points mismatch — 10% -> 12% (+20% relative, +2 pp) stated as +2 under relativePercent
add(
  "claims",
  "reject-e3-relative-percent-vs-pp",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e3.pct.vs.pp",
        root: {
          ...certCompPp.claim.root,
          form: {
            ...certCompPp.claim.root.form,
            comparisonScale: "relativePercent",
            statedDelta: "2.0",
          },
        },
      },
      [srcShareQ2, srcShareQ1],
    ),
  ),
  { rejectClass: "E3" },
);

// E3: basis points applied to a currency metric ([GBP])
add(
  "claims",
  "reject-e3-bps-on-currency",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e3.bps.currency",
        root: {
          binding: {
            subject: SUBJ_WIDGET,
            metric: "revenue",
            temporalWindow: WIN_Q2,
            unit: "[GBP]",
            rollUpLaw: LAW_ADD_BOTH,
            epistemicRung: "comparison",
          },
          verbClass: "compared",
          qualifiers: [],
          form: {
            kind: "comparison",
            focalFactId: srcRevQ2.factId,
            baselineFactId: srcRevQ1.factId,
            baselineSubject: SUBJ_WIDGET,
            baselineWindow: WIN_Q1,
            comparisonScale: "basisPoints",
            direction: "increase",
            statedDelta: "100000",
            renderedSign: "explicitPlus",
          },
        },
      },
      [srcRevQ2, srcRevQ1],
    ),
  ),
  { rejectClass: "E3" },
);

// E6: unweighted summation across nonAdditive conversion_rate (%)
add(
  "claims",
  "reject-e6-non-additive-unweighted-sum",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e6.nonadditive.sum",
        root: {
          binding: {
            subject: SUBJ_ACME,
            metric: "conversion_rate",
            temporalWindow: WIN_Q2,
            unit: "%",
            rollUpLaw: LAW_NON_ADD_RATIO,
            epistemicRung: "observation",
          },
          verbClass: "observed",
          qualifiers: [],
          form: {
            kind: "aggregation",
            axis: "acrossSubjects",
            operator: "unweightedSum",
            operandFactIds: [srcShareQ2.factId, srcShareGadgetQ2.factId],
            weights: null,
            statedValue: "32.0",
            renderedSign: "unsigned",
          },
        },
      },
      [srcShareQ2, srcShareGadgetQ2],
    ),
  ),
  { rejectClass: "E6" },
);

// E6: unweighted averaging across nonAdditive conversion_rate (%)
add(
  "claims",
  "reject-e6-non-additive-unweighted-mean",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e6.nonadditive.mean",
        root: {
          binding: {
            subject: SUBJ_ACME,
            metric: "conversion_rate",
            temporalWindow: WIN_Q2,
            unit: "%",
            rollUpLaw: LAW_NON_ADD_RATIO,
            epistemicRung: "observation",
          },
          verbClass: "observed",
          qualifiers: [],
          form: {
            kind: "aggregation",
            axis: "acrossSubjects",
            operator: "unweightedMean",
            operandFactIds: [srcShareQ2.factId, srcShareGadgetQ2.factId],
            weights: null,
            statedValue: "16.0",
            renderedSign: "unsigned",
          },
        },
      },
      [srcShareQ2, srcShareGadgetQ2],
    ),
  ),
  { rejectClass: "E6" },
);

// E7: incomplete MTD window compared against complete prior month without 'partialWindow' qualifier
add(
  "claims",
  "reject-e7-partial-mtd-unqualified",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e7.partial.mtd.unqualified",
        root: {
          ...certPartialMtdQualified.claim.root,
          qualifiers: [],
        },
      },
      [srcRevJulMtd, srcRevJunFull],
    ),
  ),
  { rejectClass: "E7" },
);

// E7: partial WTD window mislabelled as 'complete' in claim binding
add(
  "claims",
  "reject-e7-completeness-erasure",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.e7.wtd.erasure",
        root: {
          binding: {
            subject: SUBJ_WIDGET,
            metric: "revenue",
            temporalWindow: { period: WIN_W28_WTD.period, completeness: "complete" },
            unit: "[GBP]",
            rollUpLaw: LAW_ADD_BOTH,
            epistemicRung: "observation",
          },
          verbClass: "observed",
          qualifiers: [],
          form: {
            kind: "point",
            sourceFactId: srcRevW28Wtd.factId,
            statedValue: "35000.00",
            renderedSign: "unsigned",
          },
        },
      },
      [srcRevW28Wtd],
    ),
  ),
  { rejectClass: "E7" },
);

// epistemicOverclaim: 'caused' verb over 'association' OLS regression method
add(
  "claims",
  "reject-overclaim-causal-over-association",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.overclaim.caused.ols",
        root: {
          binding: {
            subject: SUBJ_WIDGET,
            metric: "revenue",
            temporalWindow: WIN_Q2,
            unit: "[GBP]",
            rollUpLaw: LAW_ADD_BOTH,
            epistemicRung: "causal",
          },
          verbClass: "caused",
          qualifiers: [],
          form: {
            kind: "comparison",
            focalFactId: srcOlsQ2.factId,
            baselineFactId: srcOlsQ1.factId,
            baselineSubject: SUBJ_WIDGET,
            baselineWindow: WIN_Q1,
            comparisonScale: "absoluteDifference",
            direction: "increase",
            statedDelta: "100000.00",
            renderedSign: "explicitPlus",
          },
        },
      },
      [srcOlsQ2, srcOlsQ1],
      { minSourceMethodRung: "association", maxClaimRung: "causal" },
    ),
  ),
  { rejectClass: "epistemicOverclaim" },
);

// epistemicOverclaim: 'drove' verb over 'comparison' descriptive ledger method (even when binding.epistemicRung tries to spoof 'comparison')
add(
  "claims",
  "reject-overclaim-drove-over-comparison",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.overclaim.drove.ledger",
        root: {
          ...certCompRelPct.claim.root,
          verbClass: "drove",
        },
      },
      [srcRevQ2, srcRevQ1],
      { minSourceMethodRung: "comparison", maxClaimRung: "causal" },
    ),
  ),
  { rejectClass: "epistemicOverclaim" },
);

// epistemicOverclaim: 'lifted' causal verb over unannotated (sourceMethodRung: null -> fail-safe 'observation') method
add(
  "claims",
  "reject-overclaim-lifted-over-unannotated-default",
  "reject",
  certBytes(
    mintCertificate(
      {
        claimId: "claim.overclaim.lifted.unannotated",
        root: {
          ...certAccountingParens.claim.root,
          binding: { ...certAccountingParens.claim.root.binding, epistemicRung: "causal" },
          verbClass: "lifted",
        },
      },
      [srcNetLossQ2],
      { minSourceMethodRung: "observation", maxClaimRung: "causal" },
    ),
  ),
  { rejectClass: "epistemicOverclaim" },
);

// 28-32. Wire / structural / digest reject vectors in claims/
reject(
  "claims",
  "reject-certificate-id-mismatch",
  certPointObsText,
  (x) => x.replace(certPointObs.certificateId, addr("not-this-claim-certificate")),
  "fact-id-mismatch",
);
reject(
  "claims",
  "reject-unknown-epistemic-rung",
  certPointObsText,
  (x) => x.replace('"epistemicRung":"observation"', '"epistemicRung":"speculative"'),
  "shape-invalid",
);
reject(
  "claims",
  "reject-unit-non-canonical",
  certPointObsText,
  (x) => x.replace('"unit":"[GBP]"', '"unit":"GBP"'),
  "unit-invalid",
);
const certTwoSourcesText = F.encode(F.claimCertificateValueTree(certCompRelPct));
const [srcFirst, srcSecond] = certCompRelPct.sources;
const srcFirstJson = F.encode(F.claimSourceTree(srcFirst));
const srcSecondJson = F.encode(F.claimSourceTree(srcSecond));
reject(
  "claims",
  "reject-sources-unordered",
  certTwoSourcesText,
  (x) => x.replace(`[${srcFirstJson},${srcSecondJson}]`, `[${srcSecondJson},${srcFirstJson}]`),
  "registry-unordered",
);
reject(
  "claims",
  "reject-member-order",
  certPointObsText,
  (x) => x.replace('"kind":"claimCertificate","wireVersion":1', '"wireVersion":1,"kind":"claimCertificate"'),
  "not-canonical",
);

// ── digests and the manifest ─────────────────────────────────────────────────────────────────
const DIGESTS = {
  identity: (bytes) => F.readDocument(bytes).value.id,
  "modelled-fact": (bytes) => F.readDocument(bytes).value.id,
  lineage: (bytes) => F.lineageDigest(F.readDocument(bytes).value),
  definition: F.definitionDigest,
  registry: F.definitionDigest,
  claims: (bytes) => F.readDocument(bytes).value.certificateId,
};

export const FAMILIES = [
  "identity",
  "lineage",
  "record",
  "definition",
  "registry",
  "rendering",
  "history",
  "view",
  "status",
  "modelled-fact",
  "claims",
];
const SCHEMAS = {
  fact: "../schemas/v1/fact.schema.json",
  "modelled-fact": "../schemas/v1/modelled-fact.schema.json",
  metricDefinition: "../schemas/v1/metric-definition.schema.json",
  subjectDefinition: "../schemas/v1/subject-definition.schema.json",
  metricRegistry: "../schemas/v1/metric-registry.schema.json",
  subjectRegistry: "../schemas/v1/subject-registry.schema.json",
  factHistory: "../schemas/v1/fact-history.schema.json",
  asOfView: "../schemas/v1/as-of-view.schema.json",
  factStatus: "../schemas/v1/fact-status.schema.json",
  renderedValue: "../schemas/v1/rendered-value.schema.json",
  claimTree: "../schemas/v1/claim-tree.schema.json",
  claimCertificate: "../schemas/v1/claim-certificate.schema.json",
};

function buildManifest() {
  const entries = vectors.map((v) => {
    const e = { id: v.id, family: v.family, kind: v.kind, file: v.file, sha256: F.sha256HexOfBytes(v.bytes) };
    if (v.kind === "hash") e.digest = DIGESTS[v.family](v.bytes);
    if (v.lineageKey) e.lineageKey = v.lineageKey;
    if (v.rejectClass) e.rejectClass = v.rejectClass;
    if (v.law) e.law = v.law;
    if (v.interpretation) e.interpretation = v.interpretation;
    if (v.sameAs) e.sameAs = v.sameAs;
    return e;
  });
  const manifest = {
    specification: "fact-wire",
    wireVersion: F.WIRE_VERSION,
    scope: "whole-corpus",
    families: FAMILIES,
    reservedFamilies: [],
    laws: {
      L1: ["history"],
      L2: ["identity", "record", "history", "modelled-fact"],
      L3: ["lineage", "history"],
      L4: ["view"],
    },
    digests: {
      identity: "the fact id (§4): lower-case hex SHA-256 over the identity frame, recomputed from the document's own members",
      "modelled-fact": "the modelled-fact id (§11.5): lower-case hex SHA-256 over the modelled-fact identity frame, recomputed from the document's own members",
      lineage: "the lineage digest (§6.1): lower-case hex SHA-256 over the UTF-8 bytes of the lineage key, recomputed from the document's own members; the vector's lineageKey is the key itself",
      definition: "the definition digest (§7.5): sha256: + lower-case hex SHA-256 over the document's bytes",
      registry: "the definition digest (§7.5): sha256: + lower-case hex SHA-256 over the document's bytes",
      claims: "the claim certificate id (§12.5): sha256: + lower-case hex SHA-256 over the claim-certificate-sha256-v1 frame, recomputed from the document's own members",
    },
    schemas: SCHEMAS,
    rejectClasses: F.REJECT_CLASSES,
    claimRefusalCodes: F.CLAIM_REFUSAL_CODES,
    relations,
    vectors: entries,
  };
  return Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8");
}

// ── compare or write ─────────────────────────────────────────────────────────────────────────
export function outputs() {
  const out = vectors.map((v) => [v.file, v.bytes]);
  out.push(["manifest.json", buildManifest()]);
  return out;
}

function compare(root) {
  const bad = [];
  for (const [file, bytes] of outputs()) {
    const path = join(root, file);
    if (!existsSync(path)) bad.push(`${file}: missing from the corpus`);
    else if (!readFileSync(path).equals(bytes)) bad.push(`${file}: the committed bytes differ from the emitter's`);
  }
  return bad;
}

const arg = process.argv[2];
if (arg === "--write") {
  for (const [file, bytes] of outputs()) {
    mkdirSync(dirname(join(HERE, file)), { recursive: true });
    writeFileSync(join(HERE, file), bytes);
  }
  console.log(`wrote ${vectors.length} vectors and manifest.json`);
} else if (arg === "--self-test") {
  const scratch = mkdtempSync(join(tmpdir(), "fact-emit-"));
  try {
    for (const [file] of outputs()) {
      mkdirSync(dirname(join(scratch, file)), { recursive: true });
      cpSync(join(HERE, file), join(scratch, file));
    }
    if (compare(scratch).length !== 0) throw new Error("self-test: the scratch copy should compare clean");
    const victim = join(scratch, "identity/computed-scalar.json");
    writeFileSync(victim, readFileSync(victim, "utf8").replace("412000.00", "412000.01"));
    if (compare(scratch).length === 0) throw new Error("self-test: a mutated document compared clean");
    rmSync(victim);
    if (compare(scratch).length === 0) throw new Error("self-test: a missing document compared clean");
    console.log("emit self-test: the comparison goes red on a mutated and on a missing document");
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
} else if (arg === undefined) {
  const bad = compare(HERE);
  if (bad.length) {
    for (const b of bad) console.error("  " + b);
    console.error(`emit: ${bad.length} difference(s)`);
    process.exit(1);
  }
  console.log(`emit: ${vectors.length} vectors and manifest.json reproduced byte for byte`);
} else {
  console.error(`unknown argument ${arg}`);
  process.exit(2);
}
