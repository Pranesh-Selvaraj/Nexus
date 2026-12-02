# 0017 — Sources are shared between topics; the collection entity is removed

- **Status:** Accepted (supersedes decisions 33 and 35 of ADR 0015)
- **Date:** 2026-12-02
- **Phase:** post-`v0.4.21`
- **Issues:** #179, #173

## Context

A "collection" was a workspace with `workspaces.is_collection = true`: the same
rows, the same memberships and roles, the same uploads, quota, allowed types,
vision ingestion, chunking, retrieval and document list as a topic. It differed in
exactly two ways — it was hidden from the topic list, and it could be attached to a
topic so that topic's retrieval also searched its chunks.

Two nouns for one entity cost more than the second noun suggests:

- Every screen had to explain the difference ("a collection is a set of sources
  several topics can use"), and the explanation was longer than the feature.
- The sources rail had a _Shared collections_ section, the sidebar had a
  _Collections_ page, the palette had a _Collections_ destination, and the page
  had a gallery that duplicated the topic page's uploader and document list.
- The capability was arbitrarily limited: **only** collections could be shared, so
  a topic whose sources another topic needed had to be re-uploaded into a
  collection first.

## Decision

**A shared set of sources is a topic.** The entity is deleted rather than
generalised further:

1. `workspaces.is_collection` is dropped (migration `0040`). A workspace is a
   workspace.
2. `workspace_collections` becomes `workspace_shares` with `workspace_id` (the
   topic that gains the sources) and `source_workspace_id` (the topic whose
   sources are used). Existing attachments survive the rename.
3. `collection.*` procedures are replaced by `sharing.*`: `list` (what this topic
   uses, what it could use, and why the second list may be empty), `attach`,
   `detach`, `documents` and `forTopic`.
4. Any readable workspace can be shared into any workspace the caller may edit.
   Sharing grants _retrieval_ access to the source's documents, not write access,
   and the reader's own access to the source is re-checked on every turn.
5. **Sharing is one level deep.** A workspace that is itself using shared sources
   cannot be shared onward; `sharing.attach` answers `CONFLICT` with the reason.
6. The `/collections` page, its sidebar entry, palette destination and the
   _Shared collections_ rail section are removed. The rail section is now a
   compact **From other topics** list plus a picker of topics — no create form,
   because there is nothing to create.

## Why one level deep instead of recursive sharing

Recursive sharing (a borrower lending onward) turns retrieval into a graph walk.
Every extra hop multiplies access checks per turn, changes what "the evidence" means
for a citation number, and makes a retrieval problem indistinguishable from a
permissions problem. One level is what the feature actually needs: sources move one
step, and the origin stays one hop away in the UI.

## Consequences

- One noun, one page, one section, one authority for "sharing".
- A topic's sources can be shared without a detour, which was impossible before.
- Migration is a rename plus a dropped column; no data is lost, and any workspace
  that was a collection simply becomes a topic (it keeps its sources).
- A shared source is read-only where it is borrowed, unchanged from before.
- Deleting a source topic cascades its shares away; the borrowing topic keeps
  working with one fewer shared source.
- ADR 0015 decisions 33 (collections are workspaces) and 35 (the collections
  gallery) are **superseded** by this record and are not deleted, so the history of
  the mistake stays readable.

## Alternatives considered

- **Keeping collections and renaming them "libraries".** Rejected: renaming a
  duplicate entity does not remove the duplicate; the gallery, the create form and
  the extra permission story all remain.
- **Merging the two pages without unifying the model.** Rejected: the pages would
  still show the same rows twice, and only collections could be shared.
- **Allowing recursive sharing.** Rejected above: it buys a nesting nobody asked
  for and makes retrieval and provenance harder to explain.
- **Making every workspace shareable automatically.** Rejected: sharing is a
  deliberate act by an editor of the receiving topic, not a default. Accidental
  access to another topic's sources would be a permissions bug, not a feature.
