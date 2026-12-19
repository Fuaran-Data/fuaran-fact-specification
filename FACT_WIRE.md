# Fact wire specification

**Version 1, revision 1.7** (§8). A language-neutral statement of the **Fact**: a verified assertion that a metric of a subject
had a value over a period, as known at an instant, made by a stated method from stated inputs. This
document fixes the record, its encoding, the **identity frame** every host must reproduce byte for
byte, the four laws a history of facts obeys, the metric and subject **definitions** a host needs to
read a value, the one **rendering** of a value every host shows and compares, the distinct
**ModelledFact** document kind for published model outputs, and the **ClaimTree** and
**ClaimCertificate** document kinds for proof-carrying epistemic and dimensional claims. The executable half is [`wire-fixtures/`](wire-fixtures/README.md): an implementation
certifies by reading, re-encoding, re-hashing and refusing the documents it lists. Where this prose and
the corpus disagree, that is a defect in this document; the corpus is the tie-breaker until the text is
fixed.

**Shared conventions.** This specification is written under the conventions stated in
[`SPEC_CONVENTIONS.md`](https://github.com/fuaran-ui/fuaran-ui-specification/blob/main/SPEC_CONVENTIONS.md),
published with the tree wire specification: canonical bytes, the corpus as oracle, the manifest as the
authoritative enumeration, declared conformance scope, two emitters, forward coupling, and how a
specification in the family extends. They are normative here; where this document diverges from one, it
says so (§9.1).

**Key words.** MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used in the RFC 2119 sense.

**Section map.** §1 scope, §2 conformance scope, §3 canonical encoding, §4 identity, §5 the Fact
record, §6 the laws, §7 definitions and registries, §8 versioning, §9 certifying, §10 rendering, §11
modelled facts, §12 epistemic claims and claim certificates. Appendix A is the implementation checklist; Appendix B is non-normative.

---

## 1. Scope

**In scope.** The Fact record and its value, method, temporal extent, subject and metric references,
evidence, confidence and disclosure label (§5); the identity frame and the input-hash form (§4); the
lineage key, supersession, as-of visibility, forecastness and freshness (§6); metric and subject
definitions, and the registry documents that list them (§7); the rendering standard, the one text
a value is shown as under its metric's display format (§10); the ModelledFact document kind, its
model provenance, optional uncertainty, domain-separated identity frame and cross-type refusal rules
(§11); and the 5-rung `EpistemicRung` lattice, typed 6-tuple `ClaimTree`, closed `ClaimRefusal`
semantic verifier vocabulary (`E1`, `E2`, `E3`, `E6`, `E7`, `epistemicOverclaim`), and content-addressed
`ClaimCertificate` (`claim-certificate-sha256-v1`, §12).

**Out of scope, deliberately.** Where facts are stored and how; who may see a fact, and the enforcement
of any disclosure label; queries over populations of facts; signatures over a fact or a set of facts;
and how a value is laid out on a screen beyond its rendered text. A Fact is portable data. Storing it,
guarding it and showing it are a host's business, and nothing here constrains how a host does them,
except that what it exchanges as a Fact reads as one under this document, and that the text it renders
a value as, and compares a quoted value against, is §10's.

**Disclosure labels are data.** A fact carries a label (§5.8) from the moment it is made, and a host
that receives one MUST keep it with the fact. This specification states what the labels are and how
they are written. It states no rule about what any label permits, and a conformant reader neither
grants nor withholds anything because of one.

## 2. Conformance scope

**Whole-corpus.** Every family in `wire-fixtures/manifest.json` is a facet of one thing: a host that
can verify a fact's id must read the record, and a host that reads a history must apply the laws to the
same records. A partition would produce claims nobody needs, so there are no profiles, and a conformance
claim is a claim over the whole corpus (§9).

## 3. Canonical encoding

Every document is **canonical JSON**: given the same values, every conformant emitter produces the same
bytes. The rules are stated in full rather than delegated to a library.

### 3.1 Rules

1. **No insignificant whitespace**, and no trailing newline.
2. **UTF-8** with no byte-order mark. Every string is well-formed Unicode: a lone surrogate is refused.
3. **A record's members are written in declaration order**, as the tables in §5–§7 and §11 give it. Not
   sorted.
4. **A map's members are written in ascending ordinal order of key.** Ordinal means by UTF-16 code
   unit, compared one unit at a time, a shorter string first where one is a prefix of the other. A map
   is an object whose keys are data (a distribution's buckets, §5.3, and a modelled fact's uncertainty
   distribution summary, §11.4).
5. **Every declared member is present, unless its table in §5–§7 or §11 marks it omitted when
   undeclared.** Every other absent optional value is `null`; a member marked omitted when undeclared is
   absent from the JSON object and MUST NOT be written as `null` (`shape-invalid`). A list with no items
   is `[]`.
6. **Strings** escape `"` as `\"`, `\` as `\\`, U+0008 `\b`, U+0009 `\t`, U+000A `\n`, U+000C `\f`,
   U+000D `\r`, and every other character below U+0020 as `\u00` and two **lower-case** hex digits.
   Every other character, all of non-ASCII included, is written literally.
7. **Integers** are JSON numbers with no sign, fraction or exponent. Only four members are integers:
   `wireVersion`, `windowSeconds`, `fractionDigits` and a rendered value's `rule` (§10.6).
8. **No other number appears on the wire.** A quantity is decimal text (§3.3); an instant is text
   (§3.4).
9. **Booleans** are `true` and `false`.
10. **No duplicate object member names.** Every JSON object at every nesting depth — top-level records,
    nested records, maps, and unknown extension objects alike — MUST have unique member names. A
    duplicate member name is refused unconditionally (`shape-invalid`).
11. **Maximum container nesting depth: 64.** JSON containers (`{...}` and `[...]`) nested deeper than
    64 levels (`MaxDepth = 64`) MUST be refused (`shape-invalid`). Every valid document defined by
    this specification nests to depth at most 6; 64 leaves ample headroom for unknown extension
    members while preventing stack overflow on hostile input across all host runtimes.

### 3.2 Records, tagged shapes and unknown members

A **tagged shape** — a fact value, a method, a disclosure label, a staleness policy, a roll-up or
temporal roll-up — is a record whose first member is `kind`, a string naming the case, followed by that
case's members in declaration order. A reader that meets a `kind` it does not know refuses the document
(`kind-unknown`): every case is in identity or a law, so a guess would be wrong.

Every top-level document is a record whose first two members are `kind` (§9.6's document kinds) and
`wireVersion` (the integer `1`).

**Unknown members.** A reader MUST ignore a record member it does not know, and an emitter MUST NOT
write one. A document carrying one is read leniently with respect to whole-document byte equality: it
is not held to §3.1's byte-for-byte re-encoding comparison (since re-encoding drops the unknown
member), it reads as the document without the member, and re-encoding it drops the member. This is
what makes adding a member under §8 additive. Carrying an unknown member NEVER waives structural or
ordering invariants: a reader MUST still unconditionally refuse duplicate object member names
(§3.1 rule 10, `shape-invalid`), container nesting deeper than 64 (§3.1 rule 11, `shape-invalid`),
known record members written out of declaration order (§3.1 rule 3, `not-canonical`), and map keys in
`Distribution.buckets` or `ModelUncertainty.distributionSummary` written out of ascending ordinal
order (§3.1 rule 4, `not-canonical`).

### 3.3 Decimal text

Every quantity — a scalar, an interval's bounds, a distribution's bucket values, a confidence, a
roll-up tolerance — is **decimal text**: a JSON string matching

```
-?(0|[1-9][0-9]*)(\.[0-9]+)?
```

with no exponent, no leading `+`, no leading zero in the integer part, and no negative zero (`-0`,
`-0.00`). **The text is the value, and its scale is significant**: `412000.0` and `412000.00` are two
values, and §4.4 hashes them differently. A host MUST carry decimal text without normalising it. There
are at most 28 digits after the point, and the digits with the point removed, read as one integer (the
coefficient), are at most 79228162514264337593543950335 (2⁹⁶ − 1), so every fact value is exact in a
96-bit decimal. Text outside those bounds is refused (`decimal-invalid`). Comparison (an interval's
bounds, a tolerance's sign) is numeric: `1.5` equals `1.50`.

### 3.4 Instants

An instant is a UTC time of day on a proleptic Gregorian date, at a resolution of 100 nanoseconds (a
**tick**). Its wire text is

```
YYYY-MM-DDTHH:MM:SS[.F]Z
```

with a year from `0001` to `9999`, a valid calendar date, hours `00`–`23`, minutes and seconds
`00`–`59` (no leap second), and the letter `Z`. The fraction `F` is **omitted when the instant is a
whole second**, and otherwise has one to seven digits **with no trailing zero**. Any other spelling —
an offset (`+00:00`), no zone, a trailing zero (`.500`), an eighth fractional digit — is refused
(`instant-invalid`). Instants compare as points in time.

§4.3 renders an instant differently for identity: with exactly seven fractional digits.

### 3.5 Tokens inside identity

Five kinds of string are joined with separators inside the identity frame's renderings (§4.3) or the
lineage key (§6.1), so the separator cannot appear inside them:

| Member | MUST NOT contain | Else |
|---|---|---|
| `subject.hierarchy` | `/` or `\|` | `token-invalid` |
| each `subject.path` member | `>` or `\|` | `token-invalid` |
| `metric` (a fact's metric id) | `\|` | `token-invalid` |
| `method.operation`, `method.version` (Computed) | `:` | `token-invalid` |
| each distribution bucket key, or uncertainty `distributionSummary` key (§11.4) | `=` or `;` | `token-invalid` |
| `model.modelId`, `model.modelVersion`, `model.providerId` (§11.2) | `\|` | `token-invalid` |

The `|` rows are what make the lineage key unambiguous (§6.1) and keep modelled-fact provenance tokens
safe in any `|`-joined host index. A method's members may contain `|`: the method identity is the key's
last field. A `modelled-fact` document is new in revision 1.4 and carries no legacy tolerance at rest.

None of these may be empty, nor may a metric id, a principal, a certificate reference, an input hash,
a categorical value or an absence reason (`shape-invalid`). `paramHash` may be empty; it is the last
part of its rendering.

**Data at rest: a legacy reader's tolerance.** These rules bind every document and every writer: a
reader refuses a document that breaks one, and a writer MUST NOT produce one, so no new fact carries
such a token. A host may nevertheless hold facts written before the rules, in a shape of its own that
is not a document of this specification (`DECISIONS.md` D2 (3)). An implementation that reads that data
at rest for its host (a **legacy reader**) MAY accept the tokens below there, and only there, applying
every other rule a reader applies to a fact, the id verification (§4) included. It returns each such fact
as stored: its id and its lineage key are what the store already holds, recomputed by the frame and the
key unchanged. This is a reader's tolerance, not a change to the wire: no document that was refused is
now read, and the corpus's reject vectors for these tokens stand.

| Token at rest | Refused on write | Accepted by a legacy read | Two stored facts can then share |
|---|---|---|---|
| `>` in a path member | `token-invalid` | yes | the id and the lineage key: `["a>b"]` and `["a";"b"]` render alike |
| an empty path member | `shape-invalid` | yes | the id and the lineage key: `[""]` and `[]` render alike, as do `["a";""]` and `["a>"]` |
| `/` in a hierarchy | `token-invalid` | yes | the id and the lineage key: hierarchy `a/b` with path `["c"]` and hierarchy `a` with path `["b/c"]` |
| `\|` in a path member, a hierarchy or a metric id | `token-invalid` | yes | the lineage key only, between two facts that each carry one: metric `x\|y`, and path member `…\|x` with metric `y` |
| `:` in a computed method's operation or version | `token-invalid` | yes | the id and the lineage key: `("a:b", "c", "d")` and `("a", "b", "c:d")` give one method identity |
| `=` or `;` in a distribution bucket key | `token-invalid` | yes | the id of a `humanAsserted` fact (its value hash, §4.4): `{"a=1;b": 2}` and `{"a": 1, "b": 2}` give one value text; never the lineage key, which holds no value |

Where a row says the id is shared, the other fact can be one a writer accepts today (`["a";"b"]`, the
empty path, path member `b/c`, paramHash `c:d`, a clean distribution), so a new fact can arrive under
the id or the key of a stored one. **What a host does about it.** It reads every stored fact as stored and never
merges two because they render alike. Before it treats an id or a lineage key it holds as naming a fact
it is about to store (a replay, a supersession, one head per lineage), it compares the members when
either fact carries a tolerated token, and keeps two facts that differ as two. A host that wants the
ambiguity gone asserts the stored facts again under tokens this section admits: those are new facts in
new lineages, a migration of the host's own, which nothing here requires. The `|` rows cannot collide
with a fact a writer accepts today, because such a fact has no `|` in those members.

### 3.6 Refusals

A reader refuses a document **for one named class**, from this closed vocabulary. A corpus reject vector
names its class; refusing it for another is not a pass.

| Class | When |
|---|---|
| `not-canonical` | The bytes are not the canonical encoding of the document they read as (§3.1) — including out-of-order known record members or unsorted map keys, even when an unknown member is present (§3.2) — or are not UTF-8. |
| `shape-invalid` | Not JSON; a duplicate JSON object member name (§3.1 rule 10); JSON container nesting deeper than 64 (§3.1 rule 11); a member missing or of the wrong type; an empty string where §3.5, §7.1 or §11 forbids one; an id, address or enumeration outside its form; a relabelled cross-type document (§11.6); an incomplete uncertainty interval or empty `distributionSummary` (§11.4). |
| `kind-unknown` | A document or tagged-shape `kind` this version does not define, or a document whose `kind` does not match the kind a typed reader or containing document expects (§11.6). |
| `version-unsupported` | `wireVersion` is an integer other than `1`, or a rendered value names a rendering rule this version does not define (§10.1). |
| `decimal-invalid` | §3.3; also a negative roll-up tolerance, a negative `standardError`, or a `confidenceLevel` outside `(0, 1)` (§11.4). |
| `instant-invalid` | §3.4. |
| `token-invalid` | §3.5; a definition id outside §7.1's grammar. |
| `interval-inverted` | An interval's `low` exceeds its `high`, or an uncertainty interval's `lower` exceeds its `upper` (§11.4). |
| `period-inverted` | A period's `from` is after its `to`. |
| `fact-id-mismatch` | A `fact` or `modelled-fact` `id`, or a `claimCertificate`'s `certificateId`, is not the digest its own members frame to (§4, §11.5, §12.5). |
| `unit-invalid` | A metric's, claim binding's or claim source's `unit` is not canonical unit text (§7.2, §12.3, §12.5). |
| `display-format-invalid` | §7.1's display-format rules. |
| `registry-unordered` | A registry's ids, a claim node's `qualifiers` or a claim certificate's `sources` `factId`s are not unique and ascending (§7.4, §12.3, §12.5). |
| `history-id-repeated` | A history accepts one id twice (§6.3, L1). |
| `supersedes-unknown` | `supersedes` names no earlier fact of the history (§6.3, L3). |
| `supersedes-cross-lineage` | `supersedes` names a fact of another lineage (L3). |
| `supersedes-not-later` | A superseder's `asOf` does not exceed its predecessor's (L3). |
| `supersedes-not-head` | `supersedes` names a fact that is not its lineage's current head (L3). |
| `supersedes-missing` | A fact joins a lineage that has a head and supersedes nothing (L3). |
| `view-mismatch` | An as-of view's `visible` list is not the one §6.4 derives. |
| `status-mismatch` | A fact status states a forecastness or freshness §6.5–§6.6 do not derive. |
| `rendering-mismatch` | A rendered value's `text` is not the text §10 renders its value as (§10.6). |

Checks run in the order the record declares its members, each member's own form before the relations
between members, and a fact's id last; the corpus never needs more than one class to apply.

## 4. Identity

A fact's **id** names *this method over these inputs, for this subject, metric and period*. It does
not name the value: two runs of one computation over the same inputs are one fact, whatever they
computed, which is what lets a re-run converge (L2, §6.3). The one exception is a fact a person
asserts, whose value is all the input there is: a `humanAsserted` fact folds a hash of its value into
the frame (§4.4).

### 4.1 The frame

The **frame** of a list of strings is the concatenation, in order, of each string written as

```
<length>:<string>
```

where `<length>` is the string's length in **UTF-16 code units** (a code point above U+FFFF counts
two), in ASCII decimal digits with no leading zero (`0` for the empty string). The frame is encoded as
UTF-8, and the **digest** of the list is the SHA-256 of those bytes, written as 64 **lower-case** hex
digits with no prefix.

A length prefix, unlike a separator, cannot be imitated by a field's content: `["ab","c"]` frames to
`2:ab1:c` and `["a","bc"]` to `1:a2:bc`, so two different lists never share a frame.

### 4.2 The fields

A fact's id is the digest of exactly these fields, in this order:

| # | Field | §  |
|---|---|---|
| 1 | the literal `fact` | names the recipe, so a fact id never equals another kind of id over the same values |
| 2 | the subject rendering | §4.3 |
| 3 | the metric id, as written | §5.1 |
| 4 | the period rendering | §4.3 |
| 5 | the method identity | §4.3 |
| 6… | each **effective input hash**, sorted ascending ordinally (§3.1 rule 4); duplicates kept | §4.4 |

### 4.3 The renderings

- **Subject:** `hierarchy` + `/` + the path members joined by `>`. The root of a hierarchy (an empty
  path) renders as `hierarchy/`.
- **Period:** the identity rendering of `from`, then `..`, then the identity rendering of `to`. The
  **identity rendering** of an instant is `YYYY-MM-DDTHH:MM:SS.fffffffZ` — always seven fractional
  digits, zero-padded: `2026-04-01T00:00:00Z` renders `2026-04-01T00:00:00.0000000Z`, and
  `2026-07-01T09:30:00.5Z` renders `2026-07-01T09:30:00.5000000Z`. The period's `label` is not in it.
- **Method identity:** `computed:` + operation + `:` + version + `:` + paramHash; or `asserted:` +
  principal; or `imported:` + certificate.

### 4.4 Effective input hashes and the value hash

For a `computed` or `imported` fact the effective input hashes are `evidence.inputHashes`, exactly as
carried. For a `humanAsserted` fact they are the **value hash** followed by `evidence.inputHashes`.

The value hash is the digest — SHA-256 over UTF-8, 64 lower-case hex digits, no prefix — of the
value's **value text**:

| Case | Value text |
|---|---|
| scalar | `scalar:` + the decimal text |
| interval | `interval:` + low + `:` + high |
| series | `series:` + the address, a content address or a host key, as carried (the locator is not in it) |
| distribution | `dist:` + each bucket as key + `=` + decimal text, in ascending ordinal key order, joined by `;` |
| categorical | `cat:` + the value |
| absent | `absent:` + the reason |

Decimal text enters the value text as carried, so its scale is significant (§3.3).

### 4.5 The input-hash form

An input hash is any non-empty string, and the frame treats them all alike. A producer naming a body of
data a fact was computed from SHOULD write it in the **content-hash form**

```
<algorithm>:<hex>
```

— a non-empty algorithm name of lower-case letters and digits, one colon, and an even number of
lower-case hex digits, at least 32 of them — as in `sha256:1a68…adaa`. A reader tells the inputs that
name data apart from other entries in the list (a run token, a value hash) by that form alone. The
value hash §4.4 adds is bare hex, not in this form.

### 4.6 What is outside identity

Not in the frame, so a change to any of them leaves the id unchanged: the value (except for
`humanAsserted`), `asOf`, the period's `label`, `evidence.resultRef` and `evidence.triggerRef`,
`confidence`, `supersedes`, `disclosure`, and a series' `locator`. The corpus pins each of these as a
pair of facts with equal ids (`relations` in the manifest).

### 4.7 Worked examples

`identity/computed-scalar` is a computed fact about `product/acme>widget-x`. Its fields are

```
fact
product/acme>widget-x
revenue
2026-04-01T00:00:00.0000000Z..2026-07-01T00:00:00.0000000Z
computed:rollup:2:sha256:ffaf48da5032d34dffdd6cbd98f6190bfb534d309c233e434cfbf0c0b4314d51
run:2026-07-02
sha256:1a682bcc89e6417f401d90a50051940f24f2d52cd06efd117ec522a9bbf0adaa
sha256:24784b6201704fe16bf715429e781c2c6b0b8dfe138f68d3bd976eec0e72ad0c
```

— the three inputs sorted (`r` before `s`), whatever order the evidence lists them in. Its frame is the
single line

```
4:fact21:product/acme>widget-x7:revenue58:2026-04-01T00:00:00.0000000Z..2026-07-01T00:00:00.0000000Z89:computed:rollup:2:sha256:ffaf48da5032d34dffdd6cbd98f6190bfb534d309c233e434cfbf0c0b4314d5114:run:2026-07-0271:sha256:1a682bcc89e6417f401d90a50051940f24f2d52cd06efd117ec522a9bbf0adaa71:sha256:24784b6201704fe16bf715429e781c2c6b0b8dfe138f68d3bd976eec0e72ad0c
```

and its id is `10d2b0e4ad62672234d0e62f66b72499dbb5c240099318a7030884aa26caefeb`. The same fact with
another value (`identity/computed-value-differs`) has the same id.

`identity/asserted-scalar` is the same subject, metric and period, asserted by `finance-lead` with the
value `412000.00` and no declared inputs. The value text is `scalar:412000.00`, whose hash is
`3cf77e4b262892289e7360569bd52f0552c753dffab76d7ce4e7797222bd3a56`; the frame is

```
4:fact21:product/acme>widget-x7:revenue58:2026-04-01T00:00:00.0000000Z..2026-07-01T00:00:00.0000000Z21:asserted:finance-lead64:3cf77e4b262892289e7360569bd52f0552c753dffab76d7ce4e7797222bd3a56
```

and the id `6c651c140fb7b4ece1675691ff8b6f9f18af6739dd6728b540e9c719efef83b5`. Asserting `398500.00`
instead, or `412000.0`, gives another id.

**Lengths are UTF-16 code units, and the bytes are UTF-8.** In `identity/computed-non-ascii` the
subject renders as `store/zürich>café-😀`: 19 code points, of which `ü` and `é` are one code unit each
and `😀` (U+1F600) is two, so the field frames as `20:store/zürich>café-😀`. The frame of the list
`["é","😀"]` is `1:é2:😀`, whose UTF-8 bytes are `31 3a c3 a9 32 3a f0 9f 98 80`. A host counting
bytes, or code points, computes a different id for every fact with a character outside ASCII.

### 4.8 Relation to Core's content address

`Fuaran.Core` addresses a declared record as `sha256:` + the SHA-256 of its canonical JSON text under a
named encoding profile ([`docs/identity-rule.md`](https://github.com/Fuaran-Core/fuaran-core/blob/main/docs/identity-rule.md)).
The Fact frame is **not** that: it is the length-prefixed frame of §4.1 over a list of strings, and a
fact id is bare hex. Over the list `["ab","c"]` the Fact frame hashes `2:ab1:c` and a canonical JSON
rendering would hash `["ab","c"]`, so the two never agree. The Fact frame is specified here, in full,
because ids minted under it are already held by stores and cited by signed artefacts, and changing the
frame would re-mint every one of them (`DECISIONS.md` D1, ruling 2). Where this specification names a body of
data by its content — a series (§5.3) — it uses Core's form.

## 5. The Fact record

### 5.1 Members

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `kind` | `"fact"` | |
| 2 | `wireVersion` | integer `1` | |
| 3 | `id` | 64 lower-case hex digits | §4; verified, never trusted |
| 4 | `subject` | SubjectRef | §5.2 |
| 5 | `metric` | string, non-empty, without `\|` | a metric id; resolves against a metric registry where the host has one (§7.6) |
| 6 | `value` | FactValue | §5.3 |
| 7 | `period` | TemporalExtent | §5.4; **valid time** |
| 8 | `asOf` | instant | **transaction time**: when the fact was accepted (§6) |
| 9 | `method` | MethodRef | §5.5 |
| 10 | `evidence` | Evidence | §5.6 |
| 11 | `confidence` | Confidence or `null` | §5.7 |
| 12 | `supersedes` | fact id or `null` | §5.9 |
| 13 | `disclosure` | Disclosure | §5.8 |

### 5.2 SubjectRef

A node in a subject hierarchy (§7.3): `hierarchy`, the hierarchy's id, then `path`, the ordered member
ids from the root down to the node the fact is about. An empty `path` is the hierarchy's root — a
total over every member. §3.5 constrains both.

### 5.3 FactValue

| `kind` | Members, in order | Meaning |
|---|---|---|
| `scalar` | `value` (decimal) | one value |
| `interval` | `low`, `high` (decimal) | the bounds of a range, `low` ≤ `high` (`interval-inverted`); not a probabilistic claim |
| `series` | `address`, `locator` | a body of points held elsewhere, never inlined |
| `distribution` | `buckets` (a map, §3.1 rule 4) | named buckets or quantiles to decimal values; at least one |
| `categorical` | `value` (string) | a label |
| `absent` | `reason` (string) | the queryable absence of a value, and why |

**A series is named by its address, which is one of two forms, told apart by its text alone.**

- A **content address**: `sha256:` and 64 lower-case hex digits — the content-address form of
  `Fuaran.Core.ContentAddress` — over the bytes of the series as stored. Any host can resolve and verify
  it. A producer that can address its series by content SHOULD.
- A **host key**: any other non-empty string that is **not** in the content-hash form of §4.5 and does
  not begin with `sha256:` — a store's own version key for the data, such as `objects/weekly-revenue@v14`.
  It is opaque: only the host that minted it can resolve it, and nothing verifies what it names. It is
  how a store that keyed its series by version before content addresses existed keeps every fact it
  holds, and every id it minted, unchanged.

Text in a content-hash form that is not a sha256 content address (`sha1:…`, or `sha256:` with the wrong
number of digits) is neither, and is refused (`shape-invalid`), so a malformed address is never read as a
host key. Either form enters the value text as carried (§4.4). `locator` is an optional, host-specific
hint for where the series' bytes may be found (a store's own version key, a path); it is `null` or a
non-empty string, and it is **never part of identity** (§4.6). A reader that cannot use a locator
ignores it; a reader that fetches by it verifies what it fetched against a content address.

### 5.4 TemporalExtent

`from`, `to` (instants) and `label` (a non-empty string, or `null`). The extent is half-open,
`[from, to)`; `from` after `to` is refused (`period-inverted`), and `from` equal to `to` is an
instant-valued period. `label` is a human tag (`Q2-2026`) scoped to the subject's calendar (§7.3); it
is never compared across calendars and is not in identity.

### 5.5 MethodRef

| `kind` | Members, in order | Meaning |
|---|---|---|
| `computed` | `operation`, `version`, `paramHash` | produced by a deterministic operation at a version, with a hash over its parameters |
| `humanAsserted` | `principal` | asserted by a principal; the value is the input (§4.4) |
| `imported` | `certificate` | received from a peer, with a reference to the certificate it arrived under; the id is kept and re-derived, never re-minted |

### 5.6 Evidence

`resultRef` (a reference to the result the fact was computed from, or `null`), `inputHashes` (a list of
non-empty strings, §4.5, in the producer's order — the list is data, and §4.2 sorts its own copy) and
`triggerRef` (what caused the fact to be computed, or `null`).

### 5.7 Confidence

`null`, or `value` (decimal) and `basis` (a non-empty string or `null`): an attribution of how sure the
producer is, citing where the number came from. Confidence is carried, not propagated: nothing here
derives one fact's confidence from another's.

### 5.8 Disclosure labels

| `kind` | Members | The label says |
|---|---|---|
| `surfaceable` | — | the fact may be shown beyond the host that holds it |
| `internal` | — | the fact is for computation and internal audit only |
| `restricted` | `policy` | the fact is governed by the named policy |

A label is **data a host carries**. §1 applies: this specification does not say what any label permits,
and conformance is reading and preserving it.

### 5.9 Supersedes

The id of the fact this one replaced in its lineage (§6.1), or `null`. It is **derived by the host
that accepts the fact**, from the lineage's head at that moment (§6.3), and is never supplied by the
producer of a draft. It is outside identity, so the id a producer computes is the id the store keeps.

## 6. The laws

### 6.1 The lineage key

A fact's **lineage key** is its subject rendering, its metric id, its period rendering and its method
identity (§4.3), joined in that order by `|`:

```
<subject>|<metric>|<period>|<method>
```

Two facts are in **one lineage** exactly when their lineage keys are equal. The input hashes, the value
and everything §4.6 lists are not in the key. So a new input or a new value supersedes **within** a
lineage, while a method with another operation, version or parameter hash, or another principal, starts
a **competing** lineage: two methods computing one subject, metric and period are two current facts, and
are never merged.

**The key is text a store indexes.** A host that keeps one head per lineage MAY hold the **lineage
digest** — the SHA-256 of the key's UTF-8 bytes, as 64 lower-case hex digits with no prefix — and when it
holds one, it holds that digest, so two hosts index one lineage alike. `identity/computed-scalar`'s key is

```
product/acme>widget-x|revenue|2026-04-01T00:00:00.0000000Z..2026-07-01T00:00:00.0000000Z|computed:rollup:2:sha256:ffaf48da5032d34dffdd6cbd98f6190bfb534d309c233e434cfbf0c0b4314d51
```

and the corpus's `lineage` family pins the key and its digest for one fact of each value kind and
method.

**Why a separator is safe here.** The key is joined by a separator, not framed as §4.1 frames the id,
because the joined form is the one stores already hold. A separator is unambiguous only if it cannot
occur inside what it separates, so §3.5 refuses `|` in a hierarchy, a path member and a metric id. The
period rendering never contains `|` and has a fixed length, and the method identity is the last field,
so with those refused no two different lineages share a key. Without the rule, subject `area/west` with
metric `revenue|net` and subject `area/west|revenue` with metric `net` would share one key, and a store
indexing by it would let one supersede the other. Facts a host held before the rule, and reads through
a legacy reader (§3.5), can share a key this way; §3.5 says which, and what the host does.

### 6.2 The history document

A `factHistory` is the record a host exchanges to state what it accepted, and in what order:

| # | Member | Type |
|---|---|---|
| 1 | `kind` | `"factHistory"` |
| 2 | `wireVersion` | `1` |
| 3 | `facts` | a list of Fact records, in the order they were accepted |

A reader of a history applies L1–L3 and refuses a history that breaks one.

### 6.3 L1 – L3

- **L1, append-only.** No fact is changed or removed once accepted; a correction is a new fact that
  supersedes the old. Within one history an id appears once (`history-id-repeated`). Across two
  histories of one store, a later history **extends** an earlier one: the earlier history's facts are
  the later one's first facts, byte for byte, in order. The corpus pins both, the second as a pair of
  histories that each read and do not extend one another.
- **L2, identity determinism.** A fact's id is the digest of §4, so accepting a fact whose id is
  already present changes nothing: the history converges under replay and duplication. Every fact's
  `id` is recomputed and compared (`fact-id-mismatch`).
- **L3, supersession shape.** Reading the facts in order, with each lineage's **head** the last fact
  accepted into it:
  - a fact whose lineage has no head yet has `supersedes` `null`; one whose lineage has a head
    supersedes exactly that head (`supersedes-missing`, `supersedes-not-head`);
  - `supersedes` names an earlier fact of the history (`supersedes-unknown`) in the same lineage
    (`supersedes-cross-lineage`), and the superseder's `asOf` is strictly later
    (`supersedes-not-later`).

  A lineage is therefore one chain, acyclic by construction, with exactly one head.

### 6.4 L4, as-of visibility

The facts **visible at** an instant `t` are

```
visible(t) = { f | f.asOf ≤ t, and no g has g.supersedes = f.id and g.asOf ≤ t }
```

— what the host knew at `t`, superseded facts included until the moment they were superseded. An
`asOfView` states the visible set:

| # | Member | Type |
|---|---|---|
| 1 | `kind` | `"asOfView"` |
| 2 | `wireVersion` | `1` |
| 3 | `at` | instant |
| 4 | `history` | a `factHistory` |
| 5 | `visible` | the ids of `visible(at)`, ascending ordinally |

A reader derives the set and refuses a view that states another, or lists it in another order
(`view-mismatch`).

### 6.5 Forecastness

A fact is a **forecast** exactly when `period.to` is after `asOf`: its valid time runs past the moment
it was known. It is derived, never declared, and no member carries it on a Fact.

### 6.6 Freshness

Whether a fact is still **fresh** at an instant `at` follows from its metric's staleness policy (§7.1):

- `freshFor` with `windowSeconds` *w*: fresh while `at` ≤ `asOf` + *w* seconds, stale after;
- `untilSuperseded`: fresh while the fact is its lineage's head;
- `untilUpstreamChange`: fresh while the fact is its lineage's head and no input it names has changed.

For the two lineage-driven policies the host knows whether the fact is **current** — the head, and, for
`untilUpstreamChange`, with unchanged inputs — and this specification derives freshness from that. A
`factStatus` document states a fact's derived status:

| # | Member | Type |
|---|---|---|
| 1 | `kind` | `"factStatus"` |
| 2 | `wireVersion` | `1` |
| 3 | `fact` | a Fact |
| 4 | `staleness` | a staleness policy (§7.1) |
| 5 | `current` | boolean, as above |
| 6 | `at` | instant |
| 7 | `forecast` | boolean, §6.5 |
| 8 | `fresh` | boolean, this section |

A reader refuses a status whose `forecast` or `fresh` is not the derived one (`status-mismatch`).

## 7. Definitions and registries

Metric and subject **definitions** are data, so a host outside the one that registered a metric can
read a value in its unit and format, and two hosts can check that a metric id means the same thing on
both sides before they exchange facts. They are written to be referenced: a dataset model's measure, a
modelling result or a document cell names a metric definition **by id** (§7.6) rather than restating its
unit, currency and format.

### 7.1 Metric definition

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `kind` | `"metricDefinition"` | |
| 2 | `wireVersion` | `1` | |
| 3 | `id` | definition id | `[A-Za-z0-9][A-Za-z0-9._-]*`, below; empty is `shape-invalid`, else `token-invalid`. Stable; never a display name |
| 4 | `name` | string | display name; cosmetic |
| 5 | `unit` | unit text | §7.2 |
| 6 | `dimensionality` | string | a coarse label for grouping (`currency`, `count`, `ratio`, `duration`). Comparability is the unit's (§7.2), not this label's |
| 7 | `direction` | `higherIsBetter` \| `lowerIsBetter` \| `neutral` | which movement is better |
| 8 | `displayFormat` | record | below |
| 9 | `staleness` | tagged | `freshFor` (`windowSeconds`, an integer 1–2147483647) \| `untilSuperseded` \| `untilUpstreamChange`; §6.6 |
| 10 | `producingOperation` | string or `null` | the operation that produces the metric |
| 11 | `canonicalMethod` | string or `null` | a method-identity selector (§4.3) naming which lineage a method-less read prefers: a full identity, or a prefix of one ending at a `:` boundary (`computed:rollup` selects every version of `rollup`) |
| 12 | `rollUp` | tagged or `null` | across subjects — `additive` (`tolerance`, decimal, not negative): a parent subject's value is the sum of its children's within the tolerance, in the metric's unit; \| `nonAdditive`; `null` is undeclared |
| 13 | `context` | string or `null` | prose about what the metric means; never a figure |
| 14 | `temporalRollUp` | tagged (omitted when undeclared) | over time — `additive`: a coarser period's value is the sum of the disjoint finer periods that partition it, in the metric's unit; \| `nonAdditive`; omitted when undeclared (never `null`, below) |

**A definition id** is one ASCII letter or digit, then any number of ASCII letters, digits, `.`, `_` and
`-`. Letters of either case are admitted, so the ids a host declared before this grammar existed
(`minOrderValue`, `revenuePerShopper`) are ids as they stand. An id is **case-sensitive and is never
folded, normalised or rewritten** by a reader or a writer: it is compared byte for byte, a registry orders
it ordinally (§3.1 rule 4, so `minOrderValue` sorts before `minorder`, upper case before lower), and every
id, digest and key computed over it (§4, §6.1, §7.5) is over the id exactly as declared. An empty id is
refused `shape-invalid`; an id that starts with `.`, `_` or `-`, or holds a space, a non-ASCII letter or
any other character, is refused `token-invalid`. Two ids that differ only by case are two ids: a reader
admits both, in one registry or in two (they order ordinally), and nothing here treats them as one. A
registrant SHOULD NOT declare two such ids, because a host whose own storage compares text without regard
to case would conflate them; that is the host's to refuse, not a reader's.

**Display format** is a record of `style`, `fractionDigits` and `grouping`, and says how a value is
shown, independent of any host's formatting library:

| `style` | Shows | `fractionDigits` | `grouping` |
|---|---|---|---|
| `verbatim` | the decimal text as carried | `null` | `false` |
| `number` | the value rounded half away from zero to `fractionDigits` places | 0–28 | thousands separators when `true` |
| `percent` | the value × 100, rounded likewise, with a percent sign | 0–28 | as `number` |
| `currency` | the value rounded likewise, with the unit's currency | 0–28 | as `number` |

`verbatim` with digits or grouping, another style without `fractionDigits`, or `currency` over a unit
that is not one currency (§7.2) is refused (`display-format-invalid`). The text a format renders a value
as — its rounding, its digits, its glyphs, its sign and its currency prefix — is §10's rendering
standard, and is the same on every host.

**Aggregation across subjects (`rollUp`) and over time (`temporalRollUp`).** `rollUp` (member 12) states
how a parent **subject's** value relates to its children's over the same period. `temporalRollUp` (member
14) states whether a metric's values over finer **periods** may be summed into a coarser period for the
same subject. The two declarations are independent, and neither is evidence for the other:

| `temporalRollUp` on the wire | Meaning |
|---|---|
| `{"kind":"additive"}` | **Sums over time (a flow)** — for example, revenue or a count of completed orders. When disjoint finer periods partition a coarser period, the coarser period's value is the sum of the finer periods' values, in the metric's unit. |
| `{"kind":"nonAdditive"}` | **Does not sum over time** — a stock or balance (for example, an inventory level or a headcount), a rate (`kg/h`), a ratio or share, a quantile, or a period average. Values at finer periods MUST NOT be summed into a coarser period. |
| *(member omitted)* | **Undeclared.** The definition makes no statement about aggregation over time. |

**Undeclared is not leave to sum.** Just as `rollUp: null` is undeclared across subjects rather than
permission to sum children into a parent, an omitted `temporalRollUp` is undeclared over time and is
**never** permission to sum finer periods into a coarser period. A reader or host that derives a coarser
period by summing finer periods MUST do so only when `temporalRollUp` is `{"kind":"additive"}`, and MUST
NOT consult `rollUp` to answer whether a metric sums over time.

**Wire encoding and refusals.** When undeclared, `temporalRollUp` is omitted from the `metricDefinition`
object so that every definition without it encodes and hashes (§7.5) byte for byte as before revision 1.6.
When present, `temporalRollUp` MUST appear in declaration order as member 14 (immediately after `context`;
any earlier position is refused `not-canonical`) and MUST be a tagged record whose `kind` is `"additive"`
or `"nonAdditive"`. Writing `"temporalRollUp":null`, a bare string, or an object without a string `kind`
is refused (`shape-invalid`); any other `kind` string is refused (`kind-unknown`).

**All combinations with `rollUp` are valid.** No combination of `rollUp` and `temporalRollUp` is refused:
a flow across partitioning subjects declares `additive` on both; a stock such as inventory or headcount
declares `rollUp` `additive` across subjects and `temporalRollUp` `nonAdditive` over time; a flow across
overlapping or non-partitioning subjects (for example, outage duration across overlapping service tiers)
legitimately declares `rollUp` `nonAdditive` across subjects and `temporalRollUp` `additive` over time; a
ratio, rate or quantile declares `nonAdditive` on both; and either axis may be declared while the other
remains undeclared. How a `nonAdditive` metric is evaluated at a coarser period (for example, taking a
closing balance, a time-weighted mean, or recomputing a ratio from its components) is not stated by
`temporalRollUp` in version 1, revision 1.6 (`DECISIONS.md` D7).

### 7.2 Units come from Core

A metric's `unit` is a unit in the unit algebra of `Fuaran.Core.Unit`, written as its **canonical
text** exactly as Core defines it —
[`docs/units.md`](https://github.com/Fuaran-Core/fuaran-core/blob/main/docs/units.md), "The admitted
subset" and "The canonical text" — never free text. The algebra sits below this specification, and a
value computed in it (a coefficient's unit is unit(y)/unit(x)) carries a unit in the same algebra, so
this specification does not define a second unit vocabulary. Text that does not parse, names something
not admitted, or is not the canonical text of the unit it names is refused (`unit-invalid`): `GBP` is
not a unit, `[GBP]` is; `kg.h-1` parses and is written `kg/h`. A dimensionless count is `1`.

**The currency is the unit's.** Core makes each ISO 4217 currency a unit of its own dimension
(`[GBP]`, `k[GBP]`), so a metric definition has no separate currency member: a metric is in a currency
exactly when its unit is that currency to the first power, optionally prefixed, and nothing else. Two
units compare by text; how one relates to another (`k[GBP]` to `[GBP]`) is Core's to say.

**The units a metric may declare** are exactly Core's admitted subset: the SI base units and coherent
derived units with the SI prefixes; `L`, `t` and `bar`; `min`, `h`, `d`, `wk` and `a`; `%`, `[ppm]` and
`[ppb]`; the international customary units of length and mass; every ISO 4217 currency in brackets; their
products, quotients and integer powers; and `1`, the dimensionless count. Nothing outside that subset is
a unit here, and a word such as `count` or `items` is not unit text (`unit-invalid`). **Core admits no
unit of information**, so a quantity of bytes is a count: a metric that counts bytes declares `1` and
says so in its `context`. When Core admits a byte unit, a metric may declare it, and doing so changes
that metric's definition and its digest (§7.5).

### 7.3 Subject definition

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `kind` | `"subjectDefinition"` | |
| 2 | `wireVersion` | `1` | |
| 3 | `id` | definition id | §7.1's grammar; the `hierarchy` a SubjectRef names |
| 4 | `name` | string | cosmetic |
| 5 | `levels` | list of strings, at least one | the kind of node at each depth, root first; a SubjectRef's path has at most this many members |
| 6 | `calendar` | string or `null` | the calendar a period label is read in (§5.4); `null` is the default calendar |

### 7.4 Registries

A **metric registry** (`kind` `metricRegistry`, then `wireVersion`, then `metrics`) and a **subject
registry** (`subjectRegistry`, `wireVersion`, `subjects`) list definitions in ascending ordinal order of
`id`, each id once (`registry-unordered`). An empty registry is a valid document.

### 7.5 The definition digest

The **definition digest** of a definition or a registry is `sha256:` and the 64 lower-case hex digits of
the SHA-256 of the document's canonical bytes (§3). Two hosts **agree on a metric** exactly when their
definitions of its id have one digest, and agree on a registry exactly when the registries do. This
digest is over this specification's canonical encoding: it is not a fact id (§4) and not Core's record
identity (§4.8), and the corpus's `definition` and `registry` families pin it.

### 7.6 Referencing a definition

Another document references a metric or subject definition by its `id`, and resolves it in a registry
it names or holds. A reference carries no copy of the unit, currency or format: those are the
definition's, so a change to one is a change to the definition, visible as a change of its digest
(§7.5).

## 8. Versioning

`wireVersion` is `1`. A change is **additive** when every document valid under the previous text is
valid under the new one and reads the same: a new optional record member (read leniently by older
readers, §3.2), a new reject class for something previously accepted only by mistake, a new corpus
family. Every other change is **breaking**: a new tagged case, a change to the frame, an identity
rendering, a value text or a law, a new required member. A breaking change moves `wireVersion`. **A change
to the identity frame, its renderings or the value texts re-mints ids**, and is not made inside a version.

**The rendering standard has a version of its own** (§10.1). A change to how a value is shown is a new
rendering rule, not a new `wireVersion`, because no document's bytes and no id depend on it; an earlier
rule is never redefined.

**What revision 1.1 of this text changed, inside version 1** (`DECISIONS.md` D2). A series address may be
a host key (§5.3): additive, since every document valid before is valid and reads the same. `|` is
refused in a hierarchy, a path member and a metric id (§3.5): a document that carried one was accepted by
mistake, because its lineage key is ambiguous, and no id of any other fact moves. The lineage key's text
(§6.1), the rendering standard (§10), the `renderedValue` document and the `rendering-mismatch` class are
new: a new statement, a new document kind and a new corpus family, which no earlier document is affected
by.

**What revision 1.2 changed, inside version 1** (`DECISIONS.md` D3). §3.5 states a legacy reader's
tolerance for the tokens it refuses, on data at rest only, and which stored facts can then render alike:
a reader's tolerance, not a wire change, since no document's validity moves. The corpus gains two
`record` reject vectors, so that every refused token has one: additive, as each refuses what was already
refused.

**What revision 1.3 changed, inside version 1** (`DECISIONS.md` D4). A definition id admits ASCII upper-case
letters (§7.1), case-sensitive and never folded: additive, since every document valid under revision 1.2 is
valid and reads the same, and no fact id, lineage key, definition digest or rendering moves. No fact's identity
was ever subject to the grammar (a fact's `metric` and `subject.hierarchy` are held to §3.5 alone), so a fact
naming an admitted id has the id it always had. **An older reader** (revision 1.2 or earlier) refuses a
definition, registry or rendered-value document carrying a newly admitted id with `token-invalid`, and never
misreads it: it fails closed, and two hosts exchange such a document once the reader is at revision 1.3. The
corpus's `definition/reject-id-not-a-token` vector carried `Revenue`, now an id; it is retired, and the ids
still refused (an empty id, a leading `.`, a space, a non-ASCII letter) each have a reject vector, beside
vectors that a camelCase definition, a registry ordering ids by case, and a fact naming them read and write
unchanged.

**What revision 1.4 changed, inside version 1** (`DECISIONS.md` D5). §11 defines the `modelled-fact`
document kind for published model outputs and approved model quantities, with its own schema
(`schemas/v1/modelled-fact.schema.json`), its own `modelled-fact` identity frame label and provenance
fields (§11.2–§11.5), explicit cross-type refusal rules (§11.6), and the new `modelled-fact` corpus
family. This is additive under §8: `wireVersion` stays `1`, every document valid under revision 1.3 is
valid under revision 1.4 and reads and hashes identically, and `RefusalClass` (§3.6) stays closed with no
new refusal code. **An older reader** (revision 1.3 or earlier) refuses a `modelled-fact` document with
`kind-unknown` and never misreads it as an observed `Fact`.

**What revision 1.5 changed, inside version 1** (`DECISIONS.md` D6). §3.1 states two explicit structural
limits — no duplicate JSON object member names (rule 10) and a maximum container nesting depth of 64
(rule 11, `MaxDepth = 64`), both refused as `shape-invalid` — and §3.2 clarifies that carrying an
unknown extension member never waives duplicate-key refusal, nesting depth bounds, known-member
declaration order (`not-canonical`), or map-key ordinal order (`not-canonical`). `fact-value.schema.json`
and `modelled-fact.schema.json` add `additionalProperties` decimal validation for `buckets` and
`distributionSummary`. This is additive under §8: `wireVersion` stays `1`, `RefusalClass` stays closed
at 22 codes, and every document valid under revision 1.4 remains valid and reads and hashes identically;
the tightening only refuses malformed inputs previously accepted by mistake when an unknown member was
present.

**What revision 1.6 changed, inside version 1** (`DECISIONS.md` D7). §7.1 adds optional member 14,
`temporalRollUp` (`{"kind":"additive"}` | `{"kind":"nonAdditive"}`, omitted when undeclared and never
`null`), stating independently of subject `rollUp` whether a metric's values over finer periods may be
summed into a coarser period, and §3.1 rule 5 records omitted-when-undeclared members explicitly. An
omitted `temporalRollUp` is undeclared — never leave to sum — and no combination of `rollUp` and
`temporalRollUp` is refused. This is additive under §8: `wireVersion` stays `1`, `RefusalClass` stays
closed at 22 codes, and every document valid under revision 1.5 remains valid and encodes and hashes
(§7.5) byte for byte identically because undeclared `temporalRollUp` is omitted. **An older reader**
(revision 1.5 or earlier) reads a `metricDefinition` (or `metricRegistry` or `renderedValue`) carrying
`temporalRollUp` without refusal by ignoring `temporalRollUp` as an unknown record member (§3.2), and
re-encodes it as the 13-member definition without the declaration; such a reader does not see the
temporal declaration, so any host that sums finer periods into a coarser period MUST read revision 1.6
and check `temporalRollUp` rather than `rollUp`.

**What revision 1.7 changed, inside version 1** (`DECISIONS.md` D8). §12 defines the totally ordered
5-rung `EpistemicRung` lattice (`"observation"` < `"comparison"` < `"association"` <
`"quasiExperimental"` < `"causal"`, defaulting unannotated source methods fail-safe to
`"observation"`), the `claimTree` and `claimCertificate` document kinds with their schemas
(`schemas/v1/claim-tree.schema.json`, `schemas/v1/claim-certificate.schema.json`), the closed 6-code
`ClaimRefusal` semantic verifier vocabulary (`E1`, `E2`, `E3`, `E6`, `E7`, `epistemicOverclaim`), the
domain-separated `claim-certificate-sha256-v1` digest law (§12.5), and the `claims` corpus family
(`wire-fixtures/claims/`). This is additive under §8: `wireVersion` stays `1`, the wire `RefusalClass`
vocabulary (§3.6) stays closed at 22 codes, and every pre-1.7 document and vector keeps its exact
canonical bytes and digest. **An older reader** (revision 1.6 or earlier) refuses `claimTree` and
`claimCertificate` documents with `kind-unknown` and never misreads them as an observed `Fact` or
`ModelledFact`.

**The temporal extent moves down to Core.** Core has no period type today, so §5.4 and §3.4 specify
one here. The first time a Compute phase needs a period (forecasting, sequences), the type moves to
Core, and this specification then cites it as it cites Core's units, with the bytes of §3.4 and §4.3
unchanged (`DECISIONS.md` D1, ruling 7).

## 9. Certifying

### 9.1 Vector kinds

Each vector in `wire-fixtures/manifest.json` has a `kind`:

| Kind | To certify |
|---|---|
| `round-trip` | Read the document without refusal and re-encode it to the same bytes. |
| `hash` | As `round-trip`, and recompute the manifest's `digest` from the document's own members (§9.2). |
| `reject` | Refuse the document, for the `rejectClass` the manifest names. |
| `accept` | Read without refusal, ignoring what you do not know, as the vector named by `sameAs`. |

A history, a view or a status is read with its laws applied (§6), so a law's negative vectors are
ordinary `reject` vectors and its positive vectors ordinary `round-trip` vectors. **Divergence from
`SPEC_CONVENTIONS.md`:** none in the taxonomy; the manifest adds `relations` (§9.3) and per-vector
`law` tags, which certifying reads but no convention requires.

### 9.2 Digests, per family

| Family | `digest` | Recomputed from |
|---|---|---|
| `identity` | the fact id, §4 | the fact's own members |
| `modelled-fact` | the modelled-fact id, §11.5 | the modelled fact's own members |
| `lineage` | the lineage digest, §6.1; the vector also states the `lineageKey` itself, and both are checked | the fact's own members |
| `definition`, `registry` | the definition digest, §7.5 | the document's bytes |
| `claims` | the claim certificate id, §12.5 (`sha256:` + 64 lower-case hex digits) | the certificate's own members (`claim-certificate-sha256-v1` frame) |

### 9.3 Relations

`relations` lists pairs of vectors and what holds between them: `ids` `equal` or `distinct` (§4.6), or a
`history` that `extends` or `doesNotExtend` another (L1). A certifying host checks every one.

### 9.4 Two emitters

The corpus's documents and ids are produced by the resident emitter (Appendix B), written from this text
alone, and are checked against ids minted by an independent implementation for the same inputs. A
disagreement between two emitters is a defect in this text, settled here before the corpus moves, never
by adjusting a vector to match either side.

### 9.5 Forward coupling

A change to any member, encoding, rendering, digest or law updates **the text, the schemas, the
emitter and the corpus in one change**, and `pwsh ./run.ps1` passes over the result.

### 9.6 Document kinds and schemas

`fact`, `modelled-fact`, `metricDefinition`, `subjectDefinition`, `metricRegistry`, `subjectRegistry`, `factHistory`,
`asOfView`, `factStatus`, `renderedValue`, `claimTree`, `claimCertificate` — each has a JSON Schema under `schemas/v1/`, and so do the subject
reference, value, temporal extent, method, evidence, disclosure label and staleness policy (§5,
§7.1). The schemas are **structural and subordinate**: what a pattern cannot express (a
decimal's range, a calendar date, unit text, the identity frame, the laws, semantic claim verification) is stated here and pinned by
the corpus. A document can pass its schema and still be refused.

## 10. Rendering

A value shown to a person, or quoted in text that a host later checks against the facts it cites, is
shown as **one** text: the one this section gives it under its metric's display format (§7.1). Two hosts
that render one value under one metric definition produce the same characters, so a quotation checked on
one host checks on the other. A host MAY show a reader a localised form, but that form is not the
rendering, and a host never compares a quotation against it.

### 10.1 The rendering rule

This section is **rendering rule 1**. A record that keeps a rendering for later checking — a
certificate over a narrative, a cached answer — records the rule it was rendered under, as the integer
`1`, and a host checks it under the rule it records. A change to any rendering here is a **new rule
number**, stated beside this one; a rule is never redefined, so a quotation made under rule 1 checks under
rule 1 for as long as a host implements rule 1. A reader refuses a rule it does not implement
(`version-unsupported`).

A quotation that records **no** rule was made before this standard, under its host's own renderer, which
this specification does not define. Only that host can check it, under the renderer it was made with; a
host checking quotations from another host accepts only those that record a rule.

### 10.2 Numbers

A quantity shown with `fractionDigits` *n*:

1. **Rounding.** The decimal value (§3.3) is rounded to *n* places **half away from zero**, exactly, in
   decimal: `2.345` at 2 is `2.35`, `-2.345` is `-2.35`, `2.344999` is `2.34`. No binary floating point is
   involved at any step.
2. **Digits.** The integer part in ASCII digits with no leading zero (`0` when it is zero); then, when *n*
   is above zero, `.` and exactly *n* digits, padded with zeros (`7` at 2 is `7.00`).
3. **Grouping.** When the format's `grouping` is true, an integer part of four or more digits is split
   into groups of three from the right, joined by `,` (`1,234,567.89`). The fraction is never grouped.
   Grouping applies after rounding, so `999.5` at 0 is `1,000`.
4. **Sign.** `-` (U+002D) before everything else when the rounded value is below zero. A value that rounds
   to zero has no sign (`-0.4` at 0 is `0`).

### 10.3 The styles

| `style` | Text |
|---|---|
| `verbatim` | the decimal text exactly as carried, its scale included (`412000.00`) |
| `number` | the value under §10.2 |
| `percent` | the value × 100 under §10.2, then `%` with no space (`0.12345` at 1 is `12.3%`). The value is read as a ratio whatever the metric's unit says |
| `currency` | the sign, then the currency's prefix (§10.4), then the value under §10.2, then, for a prefixed unit, the prefix's symbol: `-1234.5` in `[GBP]` at 0 is `-£1,235`; `12.5` in `k[GBP]` at 2 is `£12.50k` |

A negative currency figure is written with a leading `-`, **never in parentheses**. A currency figure
shows exactly `fractionDigits` digits: there is no per-currency default precision, so `412380` in `[GBP]`
at 2 is `£412,380.00` and at 0 is `£412,380`.

### 10.4 Currency prefixes

The prefix of a currency is its symbol in this table, or, for a code the table does not hold, the code
followed by one space (`CHF 1,299`). The table is the whole mapping and reads no locale data.

| Code | Prefix | Code | Prefix | Code | Prefix |
|---|---|---|---|---|---|
| `AUD` | `A$` | `HKD` | `HK$` | `MXN` | `MX$` |
| `BRL` | `R$` | `ILS` | `₪` | `NZD` | `NZ$` |
| `CAD` | `CA$` | `INR` | `₹` | `PHP` | `₱` |
| `CNY` | `CN¥` | `JPY` | `¥` | `TWD` | `NT$` |
| `EUR` | `€` | `KRW` | `₩` | `USD` | `$` |
| `GBP` | `£` | | | `VND` | `₫` |

### 10.5 Values

| `kind` | Text, each quantity under §10.3 |
|---|---|
| `scalar` | the quantity |
| `interval` | low, ` to `, high (`1.01 to 2.00`) |
| `series` | `series `, then the address as carried; the locator is not shown |
| `distribution` | each bucket as key, `: `, quantity, in ascending ordinal key order (§3.1 rule 4), joined by `; ` |
| `categorical` | the value |
| `absent` | `absent (`, the reason, `)` |

With no metric definition, every quantity is shown `verbatim`.

### 10.6 The rendered-value document

A `renderedValue` states one rendering, so that hosts can certify against it:

| # | Member | Type |
|---|---|---|
| 1 | `kind` | `"renderedValue"` |
| 2 | `wireVersion` | `1` |
| 3 | `rule` | integer, the rendering rule (§10.1) |
| 4 | `metric` | a metric definition (§7.1), or `null` for none |
| 5 | `value` | a FactValue (§5.3) |
| 6 | `text` | string |

A reader renders `value` under `metric` by the rule `rule` names and refuses a document whose `text`
differs (`rendering-mismatch`). The corpus's `rendering` family pins every rule above.

## 11. Modelled facts

A **ModelledFact** (`kind` `"modelled-fact"`) is a published output or approved quantity produced by a
statistical or analytical model — never an observed data `Fact` (§5). It is specified as a distinct
document kind with its own schema (`schemas/v1/modelled-fact.schema.json`), mandatory model provenance,
optional statistical uncertainty, and a domain-separated identity frame so that a model output can never
be parsed as an observed `Fact`, can never enter a `factHistory` or `factStatus`, and can never
hash-collide with an observed `Fact` id.

### 11.1 Members

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `kind` | `"modelled-fact"` | distinct from `"fact"` (§3.2, §9.6, §11.6) |
| 2 | `wireVersion` | integer `1` | |
| 3 | `id` | 64 lower-case hex digits | §11.5; verified, never trusted (`fact-id-mismatch`) |
| 4 | `subject` | SubjectRef | §5.2 |
| 5 | `metric` | string, non-empty, without `\|` | metric id (§5.1, §3.5) |
| 6 | `value` | FactValue | §5.3 |
| 7 | `period` | TemporalExtent | §5.4; **valid time** |
| 8 | `asOf` | instant | §3.4; **transaction time**: when the model output was produced |
| 9 | `model` | ModelProvenance | §11.2; mandatory provenance of the model run |
| 10 | `uncertainty` | ModelUncertainty or `null` | §11.4; always present on the wire (§3.1 rule 5) |
| 11 | `evidence` | Evidence | §5.6; links to input content hashes or observed fact ids, result and trigger refs |
| 12 | `disclosure` | Disclosure | §5.8; data a host carries, never enforced |

`ModelledFact` carries no `method`, `confidence` or `supersedes` member: `model` replaces `method`,
`uncertainty` replaces `confidence`, and observed-fact supersession chains (§6) do not apply to
modelled facts.

### 11.2 ModelProvenance

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `modelId` | string, non-empty, without `\|` | stable identifier of the model (`shape-invalid` if empty, `token-invalid` if it contains `\|`) |
| 2 | `modelVersion` | string, non-empty, without `\|` | vintage or version identifier of the model fit (`shape-invalid` / `token-invalid`) |
| 3 | `specHash` | `sha256:` + 64 lower-case hex digits | content address of the canonical model specification (`shape-invalid` outside this form) |
| 4 | `datasetVintageHash` | `sha256:` + 64 lower-case hex digits | content address of the dataset vintage the model evaluated against (`shape-invalid` outside this form) |
| 5 | `providerId` | string, non-empty, without `\|` | identifier of the method or provider that executed the model (`shape-invalid` / `token-invalid`) |
| 6 | `runMode` | ModelRunMode | §11.3 |

### 11.3 ModelRunMode

A string enumeration naming how the model produced the output:

| Value | Meaning |
|---|---|
| `"frozen"` | estimated from a stored, frozen model fit |
| `"extendedPreview"` | preview produced by evaluating a frozen model's parameters on an extended window without refitting |
| `"refitPreview"` | preview produced by refitting the model on updated or alternate data prior to promotion |
| `"promoted"` | approved, promoted model output published for downstream consumption |

Any other string or non-string value is refused (`shape-invalid`).

### 11.4 ModelUncertainty

`null`, or a record carrying optional statistical uncertainty about `value`. Every declared member MUST
be present in declaration order (`null` when absent, §3.1 rule 5):

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `standardError` | decimal text or `null` | §3.3; MUST NOT be negative (`decimal-invalid`) |
| 2 | `lower` | decimal text or `null` | lower bound of a point interval |
| 3 | `upper` | decimal text or `null` | upper bound of a point interval |
| 4 | `confidenceLevel` | decimal text or `null` | nominal interval coverage (for example `"0.95"`) |
| 5 | `distributionSummary` | map of string → decimal text, or `null` | named quantiles or summary statistics, written in ascending ordinal key order (§3.1 rule 4) |
| 6 | `method` | string, non-empty | how uncertainty was computed (for example `"analytic"`, `"bootstrap"`, `"posterior-draws"`) |

Validation rules (checked in declaration order, each member's own form before relations between members,
§3.6):

- `standardError`, when non-`null`, MUST be non-negative (`decimal-invalid`).
- `lower` and `upper` MUST either both be present or both be `null` (`shape-invalid`); when both are
  present, `lower` MUST NOT exceed `upper` numerically (`interval-inverted`).
- `confidenceLevel`, when non-`null`, MUST satisfy `0 < confidenceLevel < 1` numerically
  (`decimal-invalid`), and `lower` and `upper` MUST both be non-`null` (`shape-invalid`).
- `distributionSummary`, when non-`null`, MUST contain at least one entry (`shape-invalid`); each key
  MUST be non-empty (`shape-invalid`) and MUST NOT contain `=` or `;` (`token-invalid`); each value
  MUST be valid decimal text (§3.3, `decimal-invalid`).
- `method` MUST be a non-empty string (`shape-invalid`).

### 11.5 Identity

A `ModelledFact`'s **id** is computed by the exact length-prefixed frame of §4.1 (`<utf16-length>:<field>`,
UTF-8 bytes, SHA-256 as 64 lower-case hex digits with no prefix) over these fields in this order:

| # | Field | § |
|---|---|---|
| 1 | the literal `modelled-fact` | domain-separation label: distinct from §4.2's `fact` |
| 2 | the subject rendering | §4.3 |
| 3 | the metric id, as written | §5.1 |
| 4 | the period rendering | §4.3 |
| 5 | `model.modelId` | §11.2 |
| 6 | `model.modelVersion` | §11.2 |
| 7 | `model.specHash` | §11.2 |
| 8 | `model.datasetVintageHash` | §11.2 |
| 9 | `model.providerId` | §11.2 |
| 10 | `model.runMode` | §11.3 |
| 11 | the value hash | §4.4 (64 lower-case hex digits, bare hex) |
| 12… | each `evidence.inputHashes` entry, sorted ascending ordinally (§3.1 rule 4); duplicates kept | §4.5, §5.6 |

Each member of `ModelProvenance` occupies its own length-prefixed field so that colons inside `sha256:`
content addresses (`specHash`, `datasetVintageHash`) or identifiers can never introduce delimiter
ambiguity. The value hash (§4.4) enters the frame unconditionally, so two different estimated values (or
two different decimal scales, §3.3) always produce distinct ids. Because Field 1 is `modelled-fact`
(`13:modelled-fact`) where an observed `Fact` carries `fact` (`4:fact`), no `ModelledFact` can ever share
an id with an observed `Fact` over any combination of inputs.

**What is outside identity.** Not in the frame, so changing any of them leaves `id` unchanged: `asOf`,
the period's `label`, `uncertainty`, `evidence.resultRef`, `evidence.triggerRef`, `disclosure`, and a
series' `locator`.

**Worked example.** `modelled-fact/frozen-scalar` carries the exact same subject (`product/acme>widget-x`),
metric (`revenue`), period (`Q2-2026`), value (`scalar` `412000.00`), and `evidence.inputHashes` as
`identity/computed-scalar` (§4.7). Its fields are

```
modelled-fact
product/acme>widget-x
revenue
2026-04-01T00:00:00.0000000Z..2026-07-01T00:00:00.0000000Z
elasticity-panel-v1
2026-q2-v1
sha256:2819c99bbb8cea4dd3afb8006533f00a031407c3846a2efb41e13beeadf8ffbf
sha256:8c55e2b2427d11ca6d9fc88f919739405e6ac8871ba3df89b70dbdf61095a10b
ridge-ols
frozen
3cf77e4b262892289e7360569bd52f0552c753dffab76d7ce4e7797222bd3a56
run:2026-07-02
sha256:1a682bcc89e6417f401d90a50051940f24f2d52cd06efd117ec522a9bbf0adaa
sha256:24784b6201704fe16bf715429e781c2c6b0b8dfe138f68d3bd976eec0e72ad0c
```

Its frame is the single line

```
13:modelled-fact21:product/acme>widget-x7:revenue58:2026-04-01T00:00:00.0000000Z..2026-07-01T00:00:00.0000000Z19:elasticity-panel-v110:2026-q2-v171:sha256:2819c99bbb8cea4dd3afb8006533f00a031407c3846a2efb41e13beeadf8ffbf71:sha256:8c55e2b2427d11ca6d9fc88f919739405e6ac8871ba3df89b70dbdf61095a10b9:ridge-ols6:frozen64:3cf77e4b262892289e7360569bd52f0552c753dffab76d7ce4e7797222bd3a5614:run:2026-07-0271:sha256:1a682bcc89e6417f401d90a50051940f24f2d52cd06efd117ec522a9bbf0adaa71:sha256:24784b6201704fe16bf715429e781c2c6b0b8dfe138f68d3bd976eec0e72ad0c
```

and its id is `97e4a6d4b4c6dd83cd764f9cc6642fe2432523b67020ca697e23c4e75bd0ac6a`, distinct from
`identity/computed-scalar`'s `10d2b0e4ad62672234d0e62f66b72499dbb5c240099318a7030884aa26caefeb`.

### 11.6 Cross-type refusal and scope boundary

Observed `Fact` records and `ModelledFact` records are disjoint document kinds, and `RefusalClass` (§3.6)
remains closed:

1. **Typed readers fail closed on the other kind (`kind-unknown`).** A reader invoked for observed
   `Fact` documents — including the `facts` list of a `factHistory` (§6.2), the `history` of an
   `asOfView` (§6.4), and the `fact` member of a `factStatus` (§6.6) — MUST refuse any document with
   `kind` `"modelled-fact"` for class `kind-unknown`. Symmetrically, a reader invoked for `ModelledFact`
   documents MUST refuse any document with `kind` `"fact"` (or any other document kind) for class
   `kind-unknown`.
2. **Relabelled payloads fail structural validation (`shape-invalid`).** Changing `kind` from `"fact"`
   to `"modelled-fact"` (or `"modelled-fact"` to `"fact"`) without transforming the record fails
   required-member validation with `shape-invalid`, because the member sets (`method`/`confidence`/`supersedes`
   versus `model`/`uncertainty`) are disjoint.
3. **Identity verification reuses `fact-id-mismatch`.** A `modelled-fact` document whose `id` does not
   equal the digest of §11.5 is refused with `fact-id-mismatch` — the same closed wire code as §4.
4. **Scope boundary with forecast facts.** `modelled-fact` carries published model outputs and approved
   model quantities. Forecast `Fact` records produced under existing forecast methods (such as `forecast.*`
   or `fcst:` lineages) remain ordinary `Fact` documents whose forecastness is derived from `period.to > asOf`
   (§6.5) and are unchanged by this section (`DECISIONS.md` D5).

---

## 12. Epistemic claims and claim certificates

A **ClaimTree** (`kind` `"claimTree"`) is a structured, language-neutral representation of a
quantitative, comparative, aggregate or composite statement over `Fact` and `ModelledFact` sources,
binding every node to a typed 6-tuple `(subject, metric, temporalWindow, unit, rollUpLaw,
epistemicRung)`. A **ClaimCertificate** (`kind` `"claimCertificate"`) pairs a verified `ClaimTree`
with the ordered ground-truth `ClaimSource` records it cites, the derived epistemic bounds
`(minSourceMethodRung, maxClaimRung)`, and a domain-separated SHA-256 content address
(`claim-certificate-sha256-v1`) so any offline auditor or document reader can verify dimensional,
sign, roll-up, window-completeness and epistemic soundness without regexes or private state.

### 12.1 The `EpistemicRung` lattice

`EpistemicRung` is a closed 5-element finite linear order (`rank` 0 to 4, meet = `min`, join = `max`,
bottom = `"observation"`, top = `"causal"`):

| Rank | Wire token | Maximum licensed inference |
|---|---|---|
| `0` | `"observation"` | Direct descriptive observation or single-period readout. |
| `1` | `"comparison"` | Deterministic entity-over-entity or period-over-period difference or ratio, with no statistical association or causal claim. |
| `2` | `"association"` | Statistical correlation, trend, regression or clustering co-movement without quasi-experimental or interventional identification. |
| `3` | `"quasiExperimental"` | Quasi-experimental identification design (such as difference-in-differences, synthetic control, regression discontinuity or instrumental variables). |
| `4` | `"causal"` | Randomised experiment or structurally identified interventional counterfactual lift. |

Any other token or non-string value is refused (`shape-invalid`).

**Fail-safe default for unannotated methods.** A source method whose card or provenance carries no
`EpistemicRung` annotation (`sourceMethodRung: null` on `ClaimSource`, §12.5) resolves fail-safe to
`"observation"` (rank `0`) — **never** `"causal"`.

### 12.2 Claim verb classes

`ClaimVerbClass` classifies the inferential force of a statement's verb and maps totally to the
minimum `EpistemicRung` (`verbRung`) required to license it:

| `verbClass` | `verbRung` | Rank | Representative surface verbs |
|---|---|---|---|
| `"observed"` | `"observation"` | `0` | *stood at*, *recorded*, *totalled* |
| `"compared"` | `"comparison"` | `1` | *increased by*, *decreased by*, *exceeded* |
| `"associated"` | `"association"` | `2` | *correlated with*, *tracked with*, *co-moved with* |
| `"attributedQuasiExperimental"` | `"quasiExperimental"` | `3` | *quasi-experimentally shifted*, *estimated DiD effect* |
| `"caused"` | `"causal"` | `4` | *caused* |
| `"drove"` | `"causal"` | `4` | *drove* |
| `"lifted"` | `"causal"` | `4` | *lifted* |

Any other token is refused (`shape-invalid`).

### 12.3 `ClaimTree` and the 6-tuple binding

A top-level `ClaimTree` document (`schemas/v1/claim-tree.schema.json`) has four members in declaration
order:

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `kind` | `"claimTree"` | distinct document kind (§3.2, §9.6, §12.6) |
| 2 | `wireVersion` | integer `1` | |
| 3 | `claimId` | definition id | §7.1's grammar (`[A-Za-z0-9][A-Za-z0-9._-]*`; empty is `shape-invalid`, else `token-invalid`) |
| 4 | `root` | `ClaimNode` | below |

Each **`ClaimNode`** has four members in declaration order:

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `binding` | `ClaimBinding` | the 6-tuple `(subject, metric, temporalWindow, unit, rollUpLaw, epistemicRung)` |
| 2 | `verbClass` | `ClaimVerbClass` | §12.2 |
| 3 | `qualifiers` | list of `ClaimQualifier` | closed set `["partialWindow", "fxConverted", "weighted"]`, unique and sorted in ascending UTF-16 ordinal order (`registry-unordered` if unsorted or repeated; `shape-invalid` outside set) |
| 4 | `form` | `ClaimForm` | tagged shape: `"point"`, `"comparison"`, `"aggregation"` or `"composite"` |

**`ClaimBinding` (the 6-tuple)** has six members in declaration order:

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `subject` | `SubjectRef` | §5.2 |
| 2 | `metric` | metric id | §5.1 (`shape-invalid` if empty, `token-invalid` if it contains `\|`) |
| 3 | `temporalWindow` | `TemporalWindow` | `{ "period": TemporalExtent (§5.4), "completeness": WindowCompleteness }`, where `completeness` is `"complete"` \| `"partialWtd"` \| `"partialMtd"` \| `"partialQtd"` \| `"partialYtd"` |
| 4 | `unit` | unit text | canonical `Fuaran.Core.Unit` text (§7.2; `unit-invalid` if invalid or non-canonical) |
| 5 | `rollUpLaw` | `ClaimRollUpLaw` | `{ "acrossSubjects": ("additive" \| "nonAdditive" \| null), "overTime": ("additive" \| "nonAdditive" \| null) }` |
| 6 | `epistemicRung` | `EpistemicRung` | §12.1 |

**`RenderedSign`** states how the claim's surface rendering marks sign: `"unsigned"` (no sign prefix
or brackets; non-negative values `>= 0` only), `"explicitPlus"` (leading `+`; strictly positive values
`> 0` only), `"minus"` (leading `-`; strictly negative values `< 0` only), or `"accountingParens"`
(accounting parentheses `(1,234)`, which denote a strictly negative quantity `< 0` only).

**`ClaimForm`** is a tagged shape (§3.2; unknown `kind` is refused `kind-unknown`):

1. **`"point"`** — members `kind`, `sourceFactId` (64 lower-case hex digits), `statedValue` (decimal
   text, §3.3), `renderedSign` (`RenderedSign`).
2. **`"comparison"`** — members `kind`, `focalFactId` (64-hex), `baselineFactId` (64-hex),
   `baselineSubject` (`SubjectRef`), `baselineWindow` (`TemporalWindow`), `comparisonScale`
   (`"absoluteDifference"` \| `"relativePercent"` \| `"percentagePoints"` \| `"basisPoints"`),
   `direction` (`"increase"` \| `"decrease"` \| `"unchanged"`), `statedDelta` (decimal text),
   `renderedSign` (`RenderedSign`).
3. **`"aggregation"`** — members `kind`, `axis` (`"acrossSubjects"` \| `"overTime"`), `operator`
   (`"unweightedSum"` \| `"unweightedMean"` \| `"denominatorWeighted"`), `operandFactIds` (non-empty
   list of 64-hex fact ids), `weights` (`null` when `operator` is `"unweightedSum"` or
   `"unweightedMean"`, and a list of strictly positive decimal texts of the exact length of
   `operandFactIds` when `operator` is `"denominatorWeighted"`; mismatched nullness/length is
   `shape-invalid`, a weight `<= 0` is `decimal-invalid`), `statedValue` (decimal text), `renderedSign`
   (`RenderedSign`).
4. **`"composite"`** — members `kind`, `children` (non-empty list of `ClaimNode`).

### 12.4 `ClaimRefusal` semantic verification laws

Semantic verification evaluates a `ClaimTree` against a list of `ClaimSource` records (§12.5) using
exact arbitrary-precision rational arithmetic (never IEEE-754 floating-point) and refuses an unsound
claim with one code from the closed 6-code **`ClaimRefusal`** vocabulary:

| Code | Name | Condition refused |
|---|---|---|
| `E1` | Entity, metric or temporal-window swap | A cited `factId` is absent from `sources`, or a `ClaimCertificate` carries an uncited `ClaimSource`; a `"point"` or `"comparison"` focal/baseline `subject`, `metric` or `temporalWindow.period` disagrees with its cited `ClaimSource`; an `"aggregation"` operand disagrees with `binding.metric`, disagrees with `binding.temporalWindow.period` (`acrossSubjects`), or disagrees with `binding.subject` or falls outside `[binding.temporalWindow.period.from, binding.temporalWindow.period.to]` (`overTime`). |
| `E2` | Accounting sign inversion or chronological direction reversal | `renderedSign` contradicts the numeric sign of `statedValue` or `statedDelta` (such as `"accountingParens"` `(1,234)` paired with a non-negative number, `"explicitPlus"` `+1,234` paired with `<= 0`, `"minus"` paired with `>= 0`, or `"unsigned"` paired with `< 0`); `statedValue` or `statedDelta` inverts the sign of a non-zero ground-truth quantity (such as reading `-12500.00` `(12,500)` as `+12500.00`); a same-subject temporal `"comparison"` places `focal` chronologically at or before `baseline` (`!(baseline.from < focal.from && baseline.to <= focal.to)`); or `direction` (`"increase"` / `"decrease"` / `"unchanged"`) disagrees with `sign(focal - baseline)`. |
| `E3` | Currency erasure, unit incompatibility or `%` vs `pp`/`bps` mismatch | Cited source units and `binding.unit` are incompatible in `Fuaran.Core.Unit` (including currency erasure `[GBP]` → `1` or `[GBP]` → `%`, and cross-currency mixing `[GBP]` vs `[USD]`); `"absoluteDifference"` is used over a `"%"` source metric (where `"percentagePoints"`, `"basisPoints"` or `"relativePercent"` is required); `"relativePercent"` is used without `binding.unit = "%"` or over a zero baseline; `"percentagePoints"` or `"basisPoints"` is applied to a non-dimensionless metric (such as `[GBP]`); or `statedValue` / `statedDelta` has the same sign as the exact rational ground-truth quantity after `Fuaran.Core.Unit` scale conversion (`((f - b) * 100) / \|b\|` for `"relativePercent"`, `(f_1 - b_1) * 100` for `"percentagePoints"`, `(f_1 - b_1) * 10000` for `"basisPoints"`, where `f_1, b_1` are converted to unit `"1"`) and differs in magnitude (such as stating `2%` relative change for a `10% → 12%` move that is `+20%` relative and `+2 pp`). |
| `E6` | Non-additive summation or unweighted averaging | `binding.rollUpLaw` declares `"additive"` on an axis where any cited source is `"nonAdditive"` or `null` (undeclared); or an `"aggregation"` uses `"unweightedSum"` or `"unweightedMean"` on an axis where `binding.rollUpLaw` or any operand source is `"nonAdditive"` or `null` (unweighted summation or averaging across `nonAdditive` ratios, rates, shares or stocks; only `"denominatorWeighted"` with positive weights is admissible over `"nonAdditive"`). |
| `E7` | Unqualified partial temporal window or completeness erasure | Any node's `temporalWindow.completeness` (or `baselineWindow.completeness`) disagrees with its cited source's `completeness`, or erases a partial window (`"partialWtd"`, `"partialMtd"`, `"partialQtd"`, `"partialYtd"`) to `"complete"`; or a `"comparison"` involves any partial focal or baseline window without `"partialWindow"` in `node.qualifiers`. |
| `epistemicOverclaim` | Epistemic rung or causal verb exceeds source methods | On any node `n` in `ClaimTree`, `verbRung(n.verbClass) > n.binding.epistemicRung` or `max(verbRung(n.verbClass), n.binding.epistemicRung) > min_{s in citedSources(n)} effectiveSourceRung(s)`, where `effectiveSourceRung(s)` defaults `null` to `"observation"`. |

**Deterministic evaluation order.** On each node (children first left-to-right on `"composite"`, then
the composite node itself), checks execute in the exact order:
`E1` → `E7` → `E6` → (`E3` unit/scale admissibility → `E2` chronological/sign/direction consistency →
`E3` exact rational magnitude) → `epistemicOverclaim`. After the root node passes, `ClaimCertificate`
verifies that every `ClaimSource` in `sources` is cited at least once by `claim` (else `E1`).

### 12.5 `ClaimCertificate` and `claim-certificate-sha256-v1`

A top-level `ClaimCertificate` document (`schemas/v1/claim-certificate.schema.json`) has eight members
in declaration order:

| # | Member | Type | Notes |
|---|---|---|---|
| 1 | `kind` | `"claimCertificate"` | distinct document kind (§3.2, §9.6, §12.6) |
| 2 | `wireVersion` | integer `1` | |
| 3 | `scheme` | `"claim-certificate-sha256-v1"` | `shape-invalid` if any other value |
| 4 | `certificateId` | `sha256:` + 64 lower-case hex digits | `shape-invalid` outside form; verified against the frame below (`fact-id-mismatch`) |
| 5 | `claim` | `ClaimTree` | §12.3 |
| 6 | `sources` | non-empty list of `ClaimSource` | unique `factId`s in ascending UTF-16 ordinal order (`registry-unordered` if unsorted or duplicate; `shape-invalid` if empty) |
| 7 | `minSourceMethodRung` | `EpistemicRung` | MUST equal $\min_{s \in \text{sources}} \text{effectiveSourceRung}(s)$ (`shape-invalid` if mismatched after semantic verification) |
| 8 | `maxClaimRung` | `EpistemicRung` | MUST equal $\max_{n \in \text{claim}} \max(\text{verbRung}(n.\text{verbClass}), n.\text{binding}.\text{epistemicRung})$ (`shape-invalid` if mismatched after semantic verification) |

Each **`ClaimSource`** has nine members in declaration order: `factId` (64 lower-case hex digits),
`subject` (`SubjectRef`), `metric` (metric id), `temporalWindow` (`TemporalWindow`), `unit` (canonical
`Fuaran.Core.Unit` text, `unit-invalid` if invalid/non-canonical), `rollUpLaw` (`ClaimRollUpLaw`),
`value` (decimal text, §3.3), `methodId` (non-empty string without `|`, `shape-invalid` /
`token-invalid`), and `sourceMethodRung` (`EpistemicRung` or `null`).

**The `claim-certificate-sha256-v1` digest.** `certificateId` is `"sha256:"` followed by the 64
lower-case hex digits of SHA-256 over the UTF-8 bytes of §4.1's UTF-16 length-prefixed frame
(`<utf16-length>:<field>`) over five fields in order:

| # | Field |
|---|---|
| 1 | the literal `"claim-certificate-sha256-v1"` (`27:claim-certificate-sha256-v1`, domain-separated from §4.2's `4:fact` and §11.5's `13:modelled-fact`) |
| 2 | the canonical JSON text (§3.1) of `claim` (`ClaimTree`) |
| 3 | the canonical JSON text (§3.1) of the JSON array `sources` (`[ClaimSource, ...]`) |
| 4 | `minSourceMethodRung` |
| 5 | `maxClaimRung` |

**Verification order on read.** Structural and canonical member-form checks run first; semantic
verification (§12.4) runs next (refusing with `ClaimRefusal` `E1`, `E2`, `E3`, `E6`, `E7` or
`epistemicOverclaim`); derived `minSourceMethodRung` and `maxClaimRung` equality checks run next
(`shape-invalid`); `certificateId` recomputation runs next (`fact-id-mismatch`); and whole-document
canonical encoding order runs last (`not-canonical`).

### 12.6 Cross-type refusal

`claimTree` and `claimCertificate` are disjoint from `fact`, `modelled-fact` and every other document
kind: typed readers for `fact` or `modelled-fact` refuse both with `kind-unknown`, and typed readers for
`claimTree` or `claimCertificate` refuse any other `kind` with `kind-unknown`.

---

## Appendix A — implementation checklist

Ordered by how often each is the thing that is wrong.

1. Frame lengths are **UTF-16 code units**, not bytes and not code points (§4.1, §4.7).
2. Input hashes are **sorted ordinally** into the frame, duplicates kept; the evidence list keeps its
   own order (§4.2, §5.6).
3. A `humanAsserted` fact **adds the value hash**; no other method does (§4.4).
4. Decimal text is the value: **never normalise it**, and hash it as carried (§3.3, §4.4).
5. The identity rendering of an instant has **seven** fractional digits; the wire text has none when
   whole and no trailing zero otherwise (§3.4, §4.3).
6. Record members in **declaration order**; map keys sorted; optionals present as `null` unless §5–§7 or
   §11 marks them omitted when undeclared (never `null` when omitted-when-undeclared); no duplicate
   object keys; container nesting depth at most 64 — all enforced even when an unknown extension member
   is present (§3.1, §3.2).
7. `supersedes` is the lineage head **at acceptance**, derived by the accepting host (§5.9, §6.3).
8. A series' `locator` is **not** identity (§5.3).
9. Disclosure labels are carried, never enforced by a reader (§5.8).
10. The lineage key is **joined by `|`**, not framed, and its digest is over the key's UTF-8 bytes (§6.1).
11. A rendering's glyphs are **fixed**: `.`, `,`, `%` with no space, `-` before a currency prefix, and the
    prefix from §10.4's table — never the reader's locale (§10).
12. A definition id is **case-sensitive**: never folded or normalised, and ordered ordinally in a registry,
    upper case before lower — never by a culture's collation (§7.1).
13. A `ModelledFact` frames with the literal `modelled-fact`, puts each of the six `ModelProvenance`
    members in its own frame field, always includes `valueHash`, leaves `uncertainty` outside identity,
    and is refused (`kind-unknown`) wherever an observed `Fact` is expected (§11).
14. `temporalRollUp` is **omitted when undeclared** (never `null`), is independent of subject `rollUp`,
    and its absence is **not** permission to sum over time (§7.1).
15. Unannotated `sourceMethodRung: null` defaults fail-safe to **`"observation"`** (never `"causal"`),
    semantic claim arithmetic is **exact rational** (never floating-point), `qualifiers` and `sources`
    are unique and ordered ordinally, and `claim-certificate-sha256-v1` frames with the literal
    `claim-certificate-sha256-v1` (§12).

## Appendix B — non-normative: the resident emitter

`wire-fixtures/fact.mjs` is one conformant reader and writer, written in JavaScript from this text.
`emit.mjs` builds every corpus document from unsorted input models through it, and `validate.mjs`
checks the corpus against the manifest, the schemas and the laws. Nothing normative depends on them.
