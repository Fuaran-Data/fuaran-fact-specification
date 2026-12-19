# Decisions

The record of why this specification is the way it is. Each entry is numbered once and never renumbered;
a later decision that changes an earlier one says so and cites it.

---

## D1 — Version 1: the founding rulings (Phase 7, 2026-11-04)

The specification was cut with the rulings below. Rulings 3 and 4 were made by the operator on
2026-11-03 before the text was written; the rest were taken while writing it, each for the long term,
with the alternatives that were weighed.

**(1) Premise: the organisation's base permission.** Checked on 2026-11-04 before the repository was
created: the owning organisation's base permission is `read`, so every member of the organisation can
read its private repositories. This repository is public from its first commit, so the setting does not
bear on it; it is recorded because the premise asked for it, and because it does bear on any private
repository in the same organisation.

**(2) The identity frame is stated here, and is not Core's.** The premise was that `Fuaran.Core`'s
content address might frame a list of strings with the same bytes as the frame fact ids are already
minted under; if so, this specification would cite Core. It does not. Core's `ContentAddress` is
`sha256:` and the SHA-256 of a value's canonical JSON text under a named profile (Core's
`docs/identity-rule.md`); the Fact frame is the length-prefixed `<utf16-length>:<field>` concatenation
of §4.1, hashed to bare hex. Over `["ab","c"]` the one hashes `2:ab1:c` and the other `["ab","c"]`.
So §4 states the frame in full, with worked bytes, and this record says the Fact frame is distinct from
Core's.
*Alternatives.* (a) Adopt Core's address for facts: every id already held in a store, and every
signed artefact citing one, would be re-minted, for no property the length-prefixed frame lacks — it is
injective and value-free for computed facts, which is what lets a re-run converge (L2). (b) Add the
frame to Core as a second named frame: possible later, but Core ships no domain recipe, and the frame
is useful to Core only once a second domain mints ids under it. Neither is foreclosed; the bytes here
would not move under (b).

**(3) A series names a Core content address (operator, 2026-11-03).** `FactValue.series` carries
`address`, a `sha256:` content address in Core's form that any host can resolve and verify, and an
optional `locator`, a host-specific hint that is never part of identity (§5.3, §4.6). Consequence for an
existing store: a `humanAsserted` series fact hashes `series:` + the address, so ids agree with a store
whose series slot already holds the content address, and a store that keyed the slot by its own locator
re-mints those facts when it adopts this text. Computed and imported series facts are unaffected: the
value is outside their frame.

**(4) Definitions and registries both have a wire form in v1 (operator, 2026-11-03).** Metric and
subject definitions, and the registry documents that list them, are documents with schemas and
fixtures (§7). So that two deployments can tell they agree before exchanging facts, each carries a
**definition digest** over its canonical bytes (§7.5).
*Alternative.* Agreement by Core's record identity: it would need this specification to adopt Core's
canonical JSON for definitions while facts use their own encoding — two encodings in one document
family. Kept to one encoding; a definition's Core identity can be added later as an additive member.

**(5) Units come from Core; the currency is the unit's.** A metric's `unit` is the canonical text of a
unit in `Fuaran.Core.Unit`'s algebra, cited rather than restated (§7.2). Core makes each currency a unit
of its own dimension, so a definition has no separate currency member.
*Alternatives.* (a) A free-text unit: a vocabulary Compute could never use, since Compute already
carries units through Core's algebra. (b) A `currency` member beside the unit: two places to state one
fact, which can disagree (`unit` `%`, `currency` `GBP`). `dimensionality` is kept as a coarse grouping
label, as the kernel had it; comparability is the unit's.

**(6) A display format is a neutral record.** `style` (`verbatim`, `number`, `percent`, `currency`),
`fractionDigits` and `grouping` (§7.1).
*Alternative.* A host formatting library's format string: not implementable from the text by a host in
another language, and the specification would inherit that library's culture rules.

**(7) The temporal extent is specified here, and moves to Core when Compute needs it.** Core has no
period type, so §3.4 and §5.4 define the instant and the extent. The first Compute phase that needs a
period — the forecasting and sequence work (fuaran-core#597 and #599) is the likely first — moves the
type to Core; this specification then cites Core's period as it cites Core's units, and the bytes of
§3.4 and §4.3 do not change.

**(8) Decimal text, scale significant, 96-bit bounds.** A quantity is decimal text; the text is the
value and enters the value hash as carried (§3.3, §4.4).
*Alternatives.* (a) Normalise to the shortest text: one id per number, but every asserted fact already
minted from text with trailing zeros would be re-minted. (b) JSON numbers: not exact past 2⁵³, and
re-opens the question of which text a number has. The 96-bit coefficient and 28-place scale are the
bounds every mainstream decimal type holds exactly.

**(9) Separators are banned inside the tokens they separate.** The subject, method and distribution
renderings join members with `/`, `>`, `:`, `=` and `;`, so §3.5 refuses those characters inside the
members. This narrows what a valid fact is; it changes no id of a valid fact, and it makes each rendering
injective, so two different subjects (`a` / `b>c` and `a` / `b`, `c`) never render alike.

**(10) Instants: shortest on the wire, seven digits in identity.** UTC with `Z` only; no offset forms,
which would let one instant have many texts (§3.4). The identity rendering pads to seven fractional
digits (§4.3), which is the rendering ids are already minted under.

**(11) The laws are reader rules over three documents.** `factHistory`, `asOfView` and `factStatus`
carry the laws (§6), and a reader applies them while reading. Positive law vectors are then `round-trip`
vectors and negative ones `reject` vectors, inside the convention's vector taxonomy; the pairs that
belong to no single document (equal and distinct ids, one history extending another) are the manifest's
`relations`.
*Alternative.* A new `derive` vector kind: an extension of the taxonomy for no capability the documents
lack.

**(12) Whole-corpus conformance.** §2. A host that verifies a fact id reads the record, and a host that
reads a history applies the laws to the same records; no deployment is complete without a family.

**(13) The boundary sweep holds its names as digests.** `run.ps1` refuses private names in every tracked
file and every commit message. The list is held as SHA-256 digests of the lower-case names, matched
against every word, joined-word part and two- or three-word run, so that the public gate does not itself
publish the names it protects. A sentinel proves the sweep goes red on each form.

**(14) No package manager, no F#.** The corpus tooling is three dependency-free Node modules; `run.ps1`
resolves the `node` application directly and shells no `npm`, `npx` or `pnpm`, so it inlines none of
those launcher helpers. The repository carries no F#, so it carries no `global.json` and no formatter
manifest.

**(15) What the kernel keeps and leaves.** The metric definition carries what a reader needs to read a
value and compare deployments: identity, unit, direction, format, staleness, the producing operation,
the canonical-method selector, roll-up semantics and context. A recompute policy — what a host does when
an input changes — is an execution policy of the host, and is left out. A fact's `metric` is any
non-empty string, so facts minted before a definition existed stay valid; a definition's `id` is a
token, and a fact whose metric resolves in a registry names a token.

**(16) The fact id is bare hex.** 64 lower-case hex digits, no `sha256:` prefix, as ids are already
held. A series address, an input in content-hash form and the definition digest carry the prefix; a fact
id does not, and the specification never needs to tell them apart by prefix alone.

## D2 — Revision 1.1: a host with stored facts adopts without migrating them, and one rendering is the standard (Phase 35, 2026-11-16)

A host whose stores already held facts was to adopt the reference package for this text. A probe run at that host
found its fact ids equal to this text's on every case, and four things that were not: the lineage key, the saved
shape of a value and an instant, a series address, and the rendering of numbers. Three operator rulings settled
them (2026-11-15): a host's stored facts do not change to adopt the kernel; the reference package's rendering is
the standard for every host; and the package's metric definition type carries the host's recompute policy. This
entry records what each did to this text. Each is classed as a **wire change** (what a valid document is moves) or
a **reader's tolerance** (an implementation reads something that is not a document of this text).

**(1) The lineage key is the `|`-joined form stores hold (§6.1). Not a wire change.** No document carries a lineage
key: §6.1 defined lineage membership as four renderings compared member for member, and the reference package
framed them as §4.1 frames an id. A store that keeps one head per lineage indexes it by a digest of the key, so the
key's bytes are a compatibility surface, and the form stores already hold is the four renderings joined by `|`. The
text now states that form, with the lineage digest (SHA-256 over the key's UTF-8 bytes) beside it, and the new
`lineage` corpus family pins both for seven facts, one per value kind and method.
*`|` inside a field.* The joined form does not escape its separator, so it can collide: subject `area/west` with
metric `revenue|net` and subject `area/west|revenue` with metric `net` share a key. The ruling was to refuse the
field rather than change the key's bytes, so §3.5 refuses `|` in a hierarchy, a path member and a metric id
(`token-invalid`). That is the minimum: the period rendering has a fixed length and no `|`, and the method identity
is the last field, so a method's members keep `|`. This **narrows** what a valid fact is. §8 admits that inside a
version for something accepted by mistake, and a fact with `|` in one of those fields was: its lineage could not be
told apart from another's by the key every store indexes. No id of any other fact moves.
*Alternatives.* (a) Keep the framed key: every head a store already indexes would be orphaned, which ruling 1
forbids. (b) Escape `|` inside fields: changes the key's bytes for exactly the facts that carry one, and a store
cannot tell which of its keys were written escaped.

**(2) A series address may be an opaque host key (§5.3). A wire change, additive.** D1 ruling 3 made a series a
Core content address with an optional locator. A store that named its series by its own data version key before
content addresses existed holds `humanAsserted` series facts whose ids hash `series:` and that key. Ruling 1 keeps
them, so the address is now one of two forms told apart by text alone: a content address, or a **host key**, any
other non-empty string that is not in §4.5's content-hash form and does not begin with `sha256:`. The exclusions
keep a malformed content address (`sha1:…`, a truncated digest) refused rather than read as a key, which is why
`record/reject-series-address` still holds and `record/reject-series-address-truncated` joins it. Every document
valid before is valid and reads the same, so this is additive under §8; a reader of the earlier text refuses a
host-key series, which is the forward-compatibility cost of any widening.
*Alternative.* A separate member beside `address`: a new required member is breaking (§8), and two members that
cannot both be set are a worse shape than one member with two forms.

**(3) The saved shape is a reader's tolerance, not the wire.** The host's stores keep a fact as its own serialiser
wrote it: a scalar as a JSON number, an instant as an ISO date with or without `Z`. Ruling 1 has the reference
package read that shape. This text is unchanged by it: the legacy shape is not a document of this specification,
is read by one implementation for its hosts' sake, and is never written. Nothing here describes it, so that no
second implementation takes it for part of the wire.

**(4) The rendering standard, rule 1 (§10). New: a statement, a document kind, a reject class and a corpus
family.** §1 put presentation out of scope and §7.1 left the glyphs to the reader's locale. Ruling 2 makes one
rendering the standard for every host, so that a number quoted in a narrative and checked against the facts it
cites checks the same way on every host that exchanges such checks. The decisions taken inside that ruling, each
for the long term:

- *Negative currency* is `-£1,235`, the sign before the prefix. Accounting parentheses are a layout idiom, they read
  as an aside inside prose, and a quotation checker would have to know that `(£1,235)` is a number.
- *Percent* is `12.3%` with no space, as English prose writes it.
- *Grouping* is `,` every three digits of the integer part only, applied after rounding; the decimal separator is
  `.`.
- *Glyphs are fixed.* The sentence leaving separators and symbols to the reader's locale is withdrawn: a localised
  form is a display, and §10 says it is never what a host compares.
- *Rounding* is half away from zero in exact decimal arithmetic, as §7.1 already said.
- *Currency prefixes* are a table of seventeen codes with a code-and-space fallback, read from no locale data.
- *A prefixed currency unit* shows its prefix after the number (`£12.50k` for `12.5` in `k[GBP]`). Showing `£12.50`
  would misstate the amount by the prefix's factor.
- *Fraction digits are the format's, never the currency's.* A currency figure shows exactly `fractionDigits` digits;
  there is no per-currency default precision. That is the rule a located currency figure already follows elsewhere
  in this family of specifications, where a declared digit count is honoured exactly, so the two do not fork.
- *Percent reads its value as a ratio* whatever the unit, which is how stored formats already behaved. A metric whose
  unit is `%` and whose values are already percentages should use `number`.
- *Units* are Core's admitted subset, listed in §7.2. **Bytes** are a count: Core admits no unit of information, so a
  metric that counts bytes declares `1` and says so in its `context`. When Core admits a byte unit, declaring it is a
  change to that metric's definition.
- *A rule version.* §10.1 defines rendering rule 1, recorded by any record that keeps a rendering for later checking,
  and never redefined. A quotation that records no rule predates the standard, and only the host whose renderer made
  it can check it. The rule's version is separate from `wireVersion` because no document's bytes or id depend on it.

The `renderedValue` document (§10.6) and the `rendering-mismatch` class let a host certify against the rule as it
certifies against the laws (D1 ruling 11): a positive vector reads, a negative one is refused for its class.
*Alternative.* Pin renderings only in each implementation's own tests, as the reference package did: two
implementations would then agree only by accident, which is the failure the ruling exists to prevent.

**(5) The recompute policy stays off the wire (D1 ruling 15 stands).** Ruling 3 gives the reference package's metric
definition type a slot for the host's recompute policy, so that a host needs no second definition type. It is not a
member here: what a host does when an input changes is that host's execution policy, two hosts may rightly differ on
it, and if it were in the definition its digest (§7.5) would say they disagree on what a metric means when they do
not.
*Alternative.* A fourteenth member, optional on read: it would move every definition's digest, and make two
deployments that schedule differently disagree about a metric's meaning.

**Which revision.** These changes are revision 1.1 of version 1 (§8). The corpus moved with them: 44 vectors were
added (an identity vector for a host-key series, seven lineage vectors, four record refusals and 32 rendering
vectors), and no existing document's bytes or id changed.

## D3 — Revision 1.2: a legacy reader tolerates the refused tokens at rest, and says where facts then collide (Phase 37, 2026-11-16)

D2 kept a host's stored facts readable without migration, and narrowed §3.5 by refusing `|` in a hierarchy, a
path member and a metric id. The reference package's legacy reader then held a stored fact to every token rule,
so a fact at rest carrying a token the text refuses (a path member with `>` or `|`, or empty; a hierarchy with `/`
or `|`; a metric id with `|`; a computed method's operation or version with `:`; a distribution key with `=` or
`;`) no longer read, and a host whose store held such facts could not adopt without rewriting them, which D2 set
out to avoid.

**(1) A legacy reader MAY accept these tokens on data at rest, and only there. A reader's tolerance, not a wire
change.** §3.5 now says so beside its table. Every document is read exactly as before: the rules bind every
document and every writer, a writer still refuses a fact carrying one of these tokens, and so a new fact cannot
carry one. The tolerance waives the token rules and nothing else: the id is verified as §4 says, and the fact is
returned with the id and lineage key its store holds. The text describes no saved shape (D2 (3) stands); it states
only which tokens such a reader may accept, so that an implementation offering one knows where its tolerance ends.

**(2) Where accepted tokens make two facts render alike, both are returned as stored, and the text says which and
what a host does.** The renderings are joined, not framed, so a tolerated token can make two different facts give
one rendering. §3.5's table states it per token: `>`, an empty path member, `/` in a hierarchy and `:` in a method
member can give two facts one id and one lineage key, and the other fact can be one a writer accepts today; `|`
can give two stored facts one lineage key, never one id, and never collides with a fact a writer accepts today;
`=` or `;` in a bucket key can give two `humanAsserted` facts one id and leaves the key alone. A host compares
members before it treats an id or key hit as the same fact when either carries a tolerated token, and keeps two
facts as two. Ending the ambiguity is the host's own migration, which nothing requires.
*Alternatives.* (a) Refuse the facts and require a migration: the outcome D2 set out to prevent, for a defect the
writer, not the data, should carry. (b) Escape the tokens when computing the key or the id of a tolerated fact:
that changes the bytes of exactly the keys and ids a store already indexes, and orphans them. (c) Return one fact
where two collide: a reader that merges is a reader that loses data. (d) Describe the legacy shape and add a
corpus family for it: conformance is whole-corpus (§2), so every implementation would then have to read a shape
that is not a document of this text. The facts that pin the tolerance live with the implementation that offers it.

**(3) Every refused token has a reject vector.** `record/reject-version-colon` and
`record/reject-bucket-key-semicolon` join the seven `token-invalid` record vectors and the empty-path-member vector, so a
writer that admitted a refused token on the wire fails certification on each one. Additive (§8): each refuses what
was already refused.

**Which revision.** These changes are revision 1.2 of version 1 (§8). No document's bytes or id changed, and the
corpus gained the two vectors above.

## D4 — Revision 1.3: a definition id admits upper case, case-sensitive and never folded (Phase 46, 2026-11-27)

A host that adopts the reference package with the metric and subject ids it declared before the kernel existed
could not start: its ids are camelCase (`minOrderValue`, `revenuePerShopper`), §7.1 admitted `[a-z0-9][a-z0-9._-]*`,
and its host's metric registry checks every declared definition against that grammar. A definition id is an input
to every fact id that names it, so renaming the ids re-keys every fact the host has stored. **Premise checked at
take:** the released reader refuses such a definition (`token-invalid`) and a definition, registry or rendered-value
document carrying one; a FACT naming `minOrderValue` under hierarchy `salesRegion` was always read and written,
because a fact's `metric` and `subject.hierarchy` are held to §3.5 alone, never to §7.1. D3's tolerance (revision
1.2) covers §3.5's fact tokens at rest and cannot reach a definition: §7.1 is not one of its rows, and a definition a
host declares in code is not data at rest.

**(1) §7.1 admits ASCII upper-case letters: `[A-Za-z0-9][A-Za-z0-9._-]*`.** The id is case-sensitive and is never
folded, normalised or rewritten, by a reader or a writer; it is compared byte for byte and ordered ordinally in a
registry (§3.1 rule 4: upper case before lower). Every id that was valid stays valid, and every fact id, lineage key
and definition digest computed over an id is the bytes it always was: the frame, the key and the digest are over
the id as declared, and none of them changes. What is still refused is refused as before: an id that starts with
`.`, `_` or `-`, or holds a space, a non-ASCII letter or any other character (`token-invalid`), and the empty id,
which is `shape-invalid` (§3.6, as for every required string that is empty; the text now says so, as both readers
already did).
*Alternatives.* (a) A declared legacy form (a marker on the definition saying "this id predates the grammar"): a new
member whose presence changes what a reader accepts, so a definition's digest would differ between a host that
writes the marker and one that does not, for the same id; and a host would carry the marker forever for ids that are
in every other respect ordinary. (b) A host opt-in (a separate, lenient check a host calls for its legacy ids): two
grammars, one per caller, so a definition one host accepts another refuses, and two hosts can no longer agree on a
metric by its digest (§7.5) unless both opted in; and a host's registry that already calls the one check would have
to change and release before any host on it could start, where the plain admission reaches it through the package
alone. (c) Fold ids to lower case on read: rewrites the id, and so every fact id over it — the outcome this ruling
exists to prevent. (d) Keep the grammar and have the host rename: re-keys the stored scope (its facts, and every
citation of them). The admission costs a reader nothing a reader did not already do: ids were always compared
ordinally, and upper case was always legal in every other token.

**(2) Two ids that differ only by case are two ids, and the kernel admits both.** They are different bytes, so their
facts have different ids and lineage keys and their definitions different digests; nothing in this text conflates
them, and a registry orders them ordinally (`minOrderValue`, `minorder`, `minordervalue`). A refusal here would add a
second notion of id equality beside the one identity uses, and would reach only a registry document, not the place
a host actually registers a definition one at a time. The risk is a host's own storage that compares text without
regard to case: §7.1 says a registrant SHOULD NOT declare such a pair, and that refusing one is the host's.

**(3) An older reader fails closed.** A reader at revision 1.2 or earlier refuses a definition, registry or
rendered-value document carrying a newly admitted id with `token-invalid`, and never misreads it; facts cross
unchanged in both directions, since a fact was never held to the grammar. So the change is additive (§8): every
document valid under revision 1.2 is valid under 1.3 and reads the same. `wireVersion` stays 1.

**(4) The corpus.** `definition/reject-id-not-a-token` carried the id `Revenue`, which is now an id, so it is
retired rather than kept with a meaning it no longer has. In its place: `definition/metric-camel-case` and
`definition/subject-camel-case` (read and re-encoded unchanged, digest pinned); `identity/computed-camel-case-ids`,
`identity/asserted-camel-case-ids` and `identity/computed-case-folded-ids-differ`, with an `ids distinct` relation
between the first and the last (case is never folded), whose ids the released 0.2.1 reader also verifies;
`registry/metrics-case-ordinal` (a case pair, ordered ordinally) and `registry/reject-case-collated` (the same ids in
a case-blind order, `registry-unordered`); and reject vectors for each id still refused: `reject-id-empty`
(`shape-invalid`), `reject-id-leading-dot`, `reject-id-space`, `reject-id-non-ascii` and
`reject-subject-id-leading-dash` (`token-invalid`). The schemas' `definitionId` pattern and the resident reader move
with the text.

**Which revision.** Revision 1.3 of version 1 (§8). No document valid before changes its bytes or its reading; the
corpus moves from 150 to 161 vectors and from 13 to 14 relations.

## D5 — Revision 1.4: modelled facts as a distinct document kind (Phase 59, 2026-12-07)

Published outputs of statistical and analytical models — parameter attributions, model-derived quantities,
and preview or promoted evaluations of a named model fit — need a portable wire form that carries
mandatory model provenance and optional statistical uncertainty, while guaranteeing that no model output
can ever be confused with an observed data `Fact` (§5) or collide with an observed `Fact` id (§4).
**Premise checked at take:** revision 1.3 holds nine document kinds, a 22-code closed `RefusalClass`
vocabulary (§3.6), a deliberately small JSON Schema keyword subset audited by `wire-fixtures/validate.mjs`,
and a resident reader/writer in `wire-fixtures/fact.mjs` imported by both `emit.mjs` and `validate.mjs`.

**(1) Scope boundary — published model outputs and approved model quantities; forecasts stay on `Fact`
(operator ruling Option B, 2026-12-07).** `modelled-fact` covers published model outputs and approved
model quantities produced by a named model fit. Forecast facts computed under existing forecast
operations (for example `forecast.*` or `fcst:` lineages) remain unchanged as `Fact` documents whose
forecastness is derived from `period.to > asOf` (§6.5); nothing here migrates, re-keys or changes
existing forecast lineages or histories.
*Alternatives.* (a) Reclassify every forecast as a `modelled-fact`: breaks existing `factHistory` and
`asOfView` lineages over forecasts and forces migration of `fcst:` stores. (b) Represent published model
outputs as ordinary `computed` `Fact` records: allows model estimates to enter observed fact histories
and relies on naming convention rather than structural and cryptographic separation.

**(2) Structural and cryptographic separation from observed `Fact` (§11.1, §11.5, §11.6).** `ModelledFact`
is a distinct top-level document kind (`"modelled-fact"`) with its own schema
(`schemas/v1/modelled-fact.schema.json`), disjoint provenance members (`model` and `uncertainty` in place
of `method`, `confidence` and `supersedes`), and a distinct identity frame label (`"modelled-fact"` where
`Fact` frames `"fact"`). A `ModelledFact` is refused (`kind-unknown`) wherever an observed `Fact` is
expected (`factHistory`, `asOfView`, `factStatus`, or a typed `Fact` reader), and a `Fact` is refused
(`kind-unknown`) by a typed `ModelledFact` reader; relabelling `kind` in either direction fails required
members (`shape-invalid`). In the identity frame (§11.5), each of the six `ModelProvenance` members
(`modelId`, `modelVersion`, `specHash`, `datasetVintageHash`, `providerId`, `runMode`) is its own
length-prefixed field (§4.1), so `sha256:` content addresses containing `:` never create delimiter
ambiguity. The value hash (§4.4) enters the frame unconditionally so distinct estimates or decimal scales
mint distinct ids; `asOf`, `period.label`, `uncertainty`, `evidence.resultRef`, `evidence.triggerRef`,
`disclosure`, and a series `locator` stay outside identity.
*Alternative.* Concatenating `ModelProvenance` members with `:` into a single frame field: ambiguous once
two hash members (`specHash` and `datasetVintageHash`) both carry `sha256:` prefixes.

**(3) `RefusalClass` stays closed (§3.6).** No new refusal code is added. Existing classes cover every
`ModelledFact` refusal cleanly: `kind-unknown` (wrong document `kind` on a typed reader or inside a
`factHistory`/`factStatus`, or unknown tagged-shape `kind`), `shape-invalid` (relabelled cross-type
payload, missing or wrong-type member, unknown `runMode`, malformed `sha256:` content address, half
interval, `confidenceLevel` without an interval, empty `distributionSummary`), `fact-id-mismatch` (stated
`id` differs from the §11.5 digest — wire code unchanged, §3.6 broadened to name both `fact` and
`modelled-fact`), `token-invalid` (`|` in `modelId`/`modelVersion`/`providerId`, or `=`/`;` in a
`distributionSummary` key), `decimal-invalid` (bad decimal text, negative `standardError`, or
`confidenceLevel` outside `(0, 1)`), `interval-inverted` (`lower > upper`), `instant-invalid`,
`period-inverted`, `version-unsupported`, and `not-canonical`.
*Alternative.* Minting `modelled-fact-id-mismatch` or `cross-type-document`: widens the closed refusal
vocabulary for every existing reader to express conditions (`id` mismatch and unexpected `kind`) the
existing vocabulary already names unambiguously.

**(4) `ModelRunMode` and `ModelUncertainty` (§11.3, §11.4).** `ModelRunMode` is a four-value string
enumeration (`frozen`, `extendedPreview`, `refitPreview`, `promoted`), matching §7.1's camelCase
enumeration convention. `ModelUncertainty` is an optional flat record (`null` when absent; every member
present when non-`null`, per §3.1 rule 5) carrying optional `standardError`, optional interval (`lower`,
`upper`, `confidenceLevel`), optional `distributionSummary` (an ordinally sorted map of quantile or
summary labels to decimal text), and required `method`, so hosts can report any combination of standard
error, interval and distribution summary in one canonical shape.

**(5) Additive revision; older readers fail closed.** Revision 1.4 of version 1 (§8). `wireVersion` stays
`1`; every document valid under revision 1.3 remains valid and reads and hashes identically; an older
reader refuses `"kind":"modelled-fact"` with `kind-unknown` and never misreads it as an observed `Fact`.
The corpus adds the `modelled-fact` family (35 vectors: 13 positive `hash` vectors, 1 `accept` vector and
21 `reject` vectors including cross-type and identity-mismatch refusals) and 9 relations (including two
cross-type `ids: distinct` pairs against `identity/computed-scalar` and `identity/asserted-scalar`),
moving from 161 to 196 vectors and from 14 to 23 relations.

## D6 — Revision 1.5: unconditional duplicate-key refusal, canonical ordering alongside unknown members, map schema value validation, and normative nesting depth bound (Phase 71, 2026-12-11)

In revision 1.4, both the resident reader (`wire-fixtures/fact.mjs`) and conforming host readers verified
canonicality by re-encoding the parsed document and comparing the result byte-for-byte with the input
only when no unknown extension member was present (`unknown.length === 0`). Because duplicate JSON keys,
record member ordering, and map key ordering were caught solely by that final byte comparison, appending
any unknown extension member (`"_ext":1`) silently disabled all three checks. Additionally,
`fact-value.schema.json` (`buckets`) and `modelled-fact.schema.json` (`distributionSummary`) validated
map key syntax via `propertyNames` without validating map values via `additionalProperties`, and the
`MaxDepth = 64` JSON container nesting bound enforced by host readers was not yet stated normatively in
`FACT_WIRE.md`.

**(1) Duplicate object member names and container nesting depth > 64 are refused unconditionally at JSON
parse (`shape-invalid`, §3.1 rules 10–11).** Every JSON object at every depth — records, maps, and
unknown extension objects alike — MUST have unique member names, and JSON containers (`{...}` and
`[...]`) MUST NOT nest deeper than 64 levels (`MaxDepth = 64`). Both conditions are structural parse
failures under the existing `shape-invalid` class; `RefusalClass` (§3.6) stays closed at 22 codes.
*Alternative.* Refusing duplicate keys as `not-canonical` only on known record members: leaves duplicate
keys inside maps and unknown extension members silently resolved by last-key-wins, and conflates an
ambiguous JSON object structure with a byte-encoding mismatch.

**(2) Known-member declaration order and map-key ordinal order are enforced independently of unknown
extension members (`not-canonical`, §3.2).** Ignoring unknown members for forward compatibility (§8)
exempts a document only from whole-document byte equality (since re-encoding drops the unknown member).
Every record's known members MUST still appear in their declared order (unknown members may appear
beside them without disturbing the relative order of declared members), and every map's keys
(`Distribution.buckets` and `ModelUncertainty.distributionSummary`) MUST still appear in strictly
ascending UTF-16 ordinal order. The resident reader (`wire-fixtures/fact.mjs`) replaces `JSON.parse`
with a strict RFC 8259 parser that enforces `MAX_DEPTH = 64`, rejects duplicate keys, creates
prototype-free objects, records exact document-order keys (avoiding JavaScript's integer-index key
reordering), and uses `Object.hasOwn` rather than the `in` operator.
*Alternative.* Keeping `JSON.parse` and checking `Object.keys`: silently loses duplicate keys before
validation and reorders numeric-looking map keys (`"10"`, `"2"`) into numeric order rather than
document order.

**(3) JSON Schemas validate map values via `additionalProperties` (`fact-value.schema.json`,
`modelled-fact.schema.json`, `wire-fixtures/validate.mjs`).** Both `buckets` and `distributionSummary`
declare `"additionalProperties": { "$ref": "common.schema.json#/$defs/decimal" }`, and
`wire-fixtures/validate.mjs` adds `additionalProperties` to its audited `SUPPORTED` keyword subset,
replaces `in` checks with `Object.hasOwn`, and pins negative schema checks in `--self-test`.

**(4) Additive revision.** Revision 1.5 of version 1 (§8). `wireVersion` stays `1`, every document valid
under revision 1.4 remains valid and reads and hashes identically, and the corpus adds 8 negative
`reject` vectors (5 in `record`, 3 in `modelled-fact`), moving from 196 to 204 vectors with 23 relations.

## D7 — Revision 1.6: a metric definition states how it aggregates over time, independently of subject roll-up (Phase 62, 2026-12-19)

In revisions 1.0–1.5, a `metricDefinition` (§7.1) carried one aggregation statement: member 12, `rollUp`
(`additive` with a non-negative decimal `tolerance`, `nonAdditive`, or `null` for undeclared), which
states only how a parent **subject's** value relates to its children's over the same period. Nothing in a
metric definition spoke about time. A flow such as revenue sums across partitioning subjects and across
disjoint periods, whereas a stock such as an inventory level or a headcount sums across partitioning
subjects and does **not** sum across periods (a week's stock is not the sum of seven daily stocks). A host
deriving a coarser period from finer periods had only `rollUp` to read, so reading `rollUp: additive` as
leave to sum over time produced a wrong figure for any stock metric. **Premise checked at take:** revision
1.5 (`D6`) defines 13 required members on `metricDefinition`, `schemas/v1/metric-definition.schema.json`
and the 204-vector corpus carry no temporal aggregation field, §7.5 hashes the canonical UTF-8 bytes of a
definition or registry document, and §3.1 rule 5 required every declared member to be present (`null` when
absent).

**(1) Shape: an independent optional member `temporalRollUp` (member 14, after `context`), omitted when
undeclared, keeping `rollUp` closed.** `temporalRollUp` sits beside `rollUp` on `metricDefinition` rather
than adding cases to `rollUp`:
- *Orthogonality and closed `rollUp`.* Subject aggregation and temporal aggregation are independent axes
  (all nine combinations of `{additive, nonAdditive, undeclared}` across the two members are valid,
  including `rollUp: additive` with `temporalRollUp: nonAdditive` for a stock and `rollUp: nonAdditive`
  with `temporalRollUp: additive` for a flow across overlapping subjects). Under §3.2 and §8, adding a new
  `kind` to `rollUp` would break every existing reader (`kind-unknown`), whereas a new optional record
  member is additive under §3.2's unknown-member rule.
- *Omitted when undeclared (never `null`).* Because §7.5's definition digest is `sha256:` over the
  document's canonical bytes, a 14th member written as `"temporalRollUp":null` when undeclared would move
  the canonical bytes and definition digest of every existing `metricDefinition` and `metricRegistry` (as
  D2 (5) noted) and rewrite every `renderedValue` carrying a metric. §3.1 rule 5 is therefore refined so a
  member explicitly marked *omitted when undeclared* in its member table is omitted from the JSON object
  when absent and refused (`shape-invalid`) if written as `null`, preserving a single canonical encoding
  for the undeclared state while keeping every pre-1.6 document byte-for-byte and digest-identical.
- *What an older reader does.* On a definition without `temporalRollUp`, a reader at revision 1.5 or
  earlier reads, re-encodes and hashes the exact same bytes. On a definition carrying `temporalRollUp`, an
  older reader ignores `temporalRollUp` as an unknown record member (§3.2), reads the remaining 13 members
  without refusal, and re-encodes the 13-member definition without the temporal declaration. Because an
  older reader does not see `temporalRollUp`, any host that sums finer periods into a coarser period must
  adopt a revision-1.6 reader and consult `temporalRollUp` rather than `rollUp`.
*Alternatives.* (a) Widen `rollUp` with new tagged cases: breaks every revision 1.0–1.5 reader with
`kind-unknown` (§8) and forces a cross-product of subject and temporal cases. (b) Require member 14 to be
present as `null` when undeclared: moves the bytes and `sha256:` digest of every existing definition and
registry.

**(2) Vocabulary: `{"kind":"additive"}`, `{"kind":"nonAdditive"}`, or omitted (undeclared); closing-value
and mean rules left for a later revision.** `temporalRollUp` is a tagged shape (§3.2) with two cases:
`additive` (a flow whose disjoint finer periods partitioning a coarser period sum to the coarser period's
value, with no reconciliation `tolerance` parameter because no parent-vs-children tolerance check is
defined here) and `nonAdditive` (stocks, balances, rates, ratios, quantiles and period averages, whose
finer periods MUST NOT be summed). Omitting `temporalRollUp` means **undeclared**, which §7.1 states is
never permission to sum over time; `rollUp` is never consulted for temporal aggregation. Specific
non-additive temporal reducers — such as taking the closing value (`last`) or taking a period mean
(`mean`) — are deliberately **not** declared in revision 1.6: no reader is specified to act on them, and
acting on them requires period-completeness, carry-forward and duration- or denominator-weighting rules
this specification does not state. Using a tagged shape rather than a bare string keeps `temporalRollUp`
aligned with `staleness` and `rollUp`, refuses unknown future cases specifically with `kind-unknown`, and
allows a future case to carry per-case fields without changing the member's outer JSON type.

**(3) `RefusalClass` stays closed at 22 codes (§3.6).** Existing classes cover every invalid form:
`kind-unknown` for an unknown `temporalRollUp.kind`; `shape-invalid` for `"temporalRollUp":null`, a
non-object value, or an object missing a string `kind`; and `not-canonical` when `temporalRollUp` appears
out of declaration order (before `context`), with or without an unknown extension member.

**(4) Additive revision and corpus.** Revision 1.6 of version 1 (§8). `wireVersion` stays `1`, every
existing vector keeps its exact bytes and digest (including `definition/metric-revenue` at
`sha256:be7f91ca43cf72d7a5a4f18c1a2083d207ea7489f75f0044aefc52c89d795ed7`, paired with
`definition/metric-revenue-temporal-additive` to show the digest stays unchanged when omitted and moves
when declared), and the corpus adds 13 vectors (5 `hash`, 1 `accept` and 6 `reject` in `definition`, plus
1 `hash` in `registry`), moving from 204 to 217 vectors with 23 relations.

## D8 — Revision 1.7: the 5-rung `EpistemicRung` lattice, 6-tuple `ClaimTree`, `ClaimRefusal` semantic verifier, and `claim-certificate-sha256-v1` (Phase 116, 2026-12-19)

Before revision 1.7, the specification defined observed `Fact` records (§5), metric and subject
definitions with independent subject and temporal roll-up laws (§7), the canonical value rendering
standard (§10), and `ModelledFact` outputs (§11), while leaving structured quantitative, comparative and
causal statements over those facts without a wire format, epistemic lattice, or offline-verifiable
certificate. Downstream consumers checking prose or slides against facts either fell back to ad-hoc
scalar text comparison — missing entity/period swaps (`E1`), accounting bracket sign inversions `(1,234)`
versus `+1,234` and chronological reversals (`E2`), currency erasure and relative `%` versus absolute
`pp`/`bps` confusion (`E3`), unweighted summation or averaging across `nonAdditive` ratios/rates (`E6`),
incomplete WTD/MTD/QTD windows compared against complete prior periods without a `partialWindow`
qualifier (`E7`), and causal verbs (`caused`, `drove`, `lifted`) asserted over observational or
associational methods (`epistemicOverclaim`) — or coupled directly to method-card packages across
repositories. **Premises checked at take:** revision 1.6 (`D7`) stands at 217 vectors across 10 families
with 23 relations and 22 closed wire `RefusalClass` codes (§3.6); specifying the epistemic lattice and
claim certificate wire contract here first keeps downstream packages strictly acyclic.

**(1) The 5-rung `EpistemicRung` linear order and fail-safe `"observation"` default (§12.1, §12.2).**
`EpistemicRung` is a closed 5-token total order:
`"observation"` (rank 0) < `"comparison"` (rank 1) < `"association"` (rank 2) < `"quasiExperimental"`
(rank 3) < `"causal"` (rank 4). Every `ClaimVerbClass` (`"observed"`, `"compared"`, `"associated"`,
`"attributedQuasiExperimental"`, `"caused"`, `"drove"`, `"lifted"`) maps totally to the minimum rung
required to license it (`"caused"`, `"drove"`, and `"lifted"` all map to `"causal"`). A `ClaimSource`
whose producing method is unannotated (`sourceMethodRung: null`) resolves fail-safe to `"observation"`
— never `"causal"` — and every node `n` in a `ClaimTree` must satisfy
`verbRung(n.verbClass) <= n.binding.epistemicRung <= min_{s in citedSources(n)} effectiveSourceRung(s)`.
*Alternative.* Defaulting an unannotated method to `"association"` or `"causal"`: unsoundly licenses
correlational or causal verbs from descriptive readouts that never declared an identification design.

**(2) Typed 6-tuple `ClaimTree` and exact-rational `ClaimRefusal` vocabulary (§12.3, §12.4).**
Every `ClaimNode` binds `(subject, metric, temporalWindow, unit, rollUpLaw, epistemicRung)`, where
`unit` is canonical `Fuaran.Core.Unit` text (§7.2), `temporalWindow` pairs `TemporalExtent` with
`WindowCompleteness` (`"complete"` | `"partialWtd"` | `"partialMtd"` | `"partialQtd"` | `"partialYtd"`),
and `rollUpLaw` pairs independent `acrossSubjects` and `overTime` declarations. Semantic verification
evaluates `"point"`, `"comparison"`, `"aggregation"`, and `"composite"` forms in exact arbitrary-precision
rational arithmetic (using `Fuaran.Core.Unit`'s dimensional compatibility and exact rational scale
conversion factors, never IEEE-754 floating-point) in deterministic stage order
`E1` → `E7` → `E6` → (`E3` unit/scale → `E2` chronological/sign/direction → `E3` magnitude) →
`epistemicOverclaim`. Wire `RefusalClass` (§3.6) stays closed at 22 codes, while `manifest.json`
enumerates `claimRefusalCodes` (`["E1", "E2", "E3", "E6", "E7", "epistemicOverclaim"]`) separately so
existing `Fact` readers take no breaking union-case addition.

**(3) Content-addressed `ClaimCertificate` (`claim-certificate-sha256-v1`, §12.5).**
`ClaimCertificate` (`kind` `"claimCertificate"`, `scheme` `"claim-certificate-sha256-v1"`) pairs a
verified `ClaimTree` with its cited `ClaimSource` records (unique and sorted ascending ordinally by
`factId`), derived `minSourceMethodRung` and `maxClaimRung`, and `certificateId` computed as `"sha256:"`
plus the SHA-256 hex digest of §4.1's UTF-16 length-prefixed frame over
`["claim-certificate-sha256-v1", canonicalJson(claim), canonicalJson(sources), minSourceMethodRung,
maxClaimRung]`. Framing with `27:claim-certificate-sha256-v1` separates certificate digests from
observed `Fact` (`4:fact`) and `ModelledFact` (`13:modelled-fact`) ids by construction.

**(4) Additive revision and corpus.** Revision 1.7 of version 1 (§8). `wireVersion` stays `1`, all 217
pre-1.7 vectors keep their exact bytes and digests, `schemas/v1/` adds `claim-tree.schema.json` and
`claim-certificate.schema.json`, and `wire-fixtures/claims/` adds 32 vectors (2 `round-trip`, 10 `hash`,
1 `accept`, 14 semantic `ClaimRefusal` `reject` vectors covering `E1`, `E2`, `E3`, `E6`, `E7` and
`epistemicOverclaim`, and 5 structural/digest `reject` vectors), moving the corpus from 217 to 249
vectors with 23 relations.
