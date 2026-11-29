# Architecture decision records

Each record captures one decision: the context that forced it, the choice, the alternatives that were rejected, and the consequences the team has to live with. Records are never deleted — when a decision is reversed, the old record is marked **Superseded** and a new one is added.

| #                                                 | Decision                                                                                                                                                                                                                 | Status   | Shipped in |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ---------- |
| [0001](0001-phase-4a-ingestion-and-vision.md)     | Multimodal ingestion and vision architecture — one parse pipeline (magic-byte detection, per-format parsers, OCR, vision descriptions) feeding a single `documents` row, with provenance stored alongside the text       | Accepted | `v0.4.6`   |
| [0002](0002-approximate-retrieval-at-scale.md)    | Approximate retrieval at scale — per-dimension pgvector HNSW indexes, chunk-level workspace isolation and a measured load envelope instead of exact scans                                                                | Accepted | `v0.4.8`   |
| [0003](0003-document-storage-abstraction.md)      | Document storage abstraction — a narrow `StorageDriver` (local disk or S3-compatible) behind `materialize`, so every parser keeps reading local files                                                                    | Accepted | `v0.4.9`   |
| [0004](0004-learning-portal-shell.md)             | Learning-portal shell — Home aggregates every topic, Topics is the primary object and a topic has Learn / Practice / Voice / Language modes instead of tabs                                                              | Accepted | `v0.4.11`  |
| [0006](0006-modular-monolith.md)                  | Modular monolith — module boundaries, naming legend, one config source and thin REST surfaces                                                                                                                            | Accepted | unreleased |
| [0007](0007-collaboration.md)                     | Collaboration — workspace comments anchored to `(kind, id)`, an append-only database audit log, and single-use email invitations that may create an account                                                              | Accepted | `v0.4.15`  |
| [0008](0008-per-member-study-state.md)            | Per-member study state — FSRS scheduling moves to `card_states(user_id, card_id)`, reviews are attributed, and the old state migrates to the topic creator                                                               | Accepted | `v0.4.15`  |
| [0009](0009-url-navigation.md)                    | URL navigation — one pure route table, `history.pushState` for real Back/Forward, and a conversation link resolved server-side                                                                                           | Accepted | `v0.4.16`  |
| [0010](0010-internationalisation.md)              | Internationalisation — an English source catalogue that ships, user-supplied locale packs for every other language, a per-device preference and one ordered slice at a time                                              | Accepted | `v0.4.17`  |
| [0011](0011-settings-information-architecture.md) | Settings information architecture — the frontend owns the categories, one section per decision instead of per module, a scroll-tracking rail, and search that also matches a section's own concepts                      | Accepted | unreleased |
| [0012](0012-llm-orchestration.md)                 | LLM orchestration — the pipeline stays ours, no framework is installed "just in case", and adoption happens only when a named trigger (durable pause/resume, core tool use, provider divergence, evaluation scale) fires | Accepted | unreleased |
| [0005](0005-brand-identity.md)                    | Brand identity — the braid mark, a lowercase Inter Tight wordmark shipped as outlines, one violet point, and SVG masters with generated rasters                                                                          | Accepted | unreleased |

## Writing a record

1. Copy the structure of the most recent record: a title with the number and the decision, then status, date and phase, then **Context**, **Decisions** (numbered, each with _Why_ and _Consequences_), **Alternatives considered** and **Verification**.
2. Add the record to the table above.
3. Reference the record from the pull request, the changelog entry and any documentation it changes.
4. Never rewrite history: if a decision changes, mark the old record **Superseded by 000N** and write the new one.
