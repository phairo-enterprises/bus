# Source room import

The existing Workshop now imports a plate JSON or a source room packet, saves the result on the device, and exports the complete plate JSON. `Import Crosswell Workshop` opens the included original source packet through the same import function. Selecting that local plate after a reload restores both its editable floor and its source binding.

The bundled packet contains the three delivered `Crosswell-starter-A0-source-records.json` records unchanged, plus the original `ASK_COUNTER` scene descriptor from `Crosswell-City-Lane-and-Lower-Sluice.json`. Its provenance includes the original archive and file hashes. There is no dialogue rewrite, campaign save, action receipt, or authority process inside an imported plate.

## Packet format

`crosswell-workshop.json` is the concrete example of `max.hollow-soul-room.v1`:

- `source`: provenance for the original records, retained as JSON.
- `room`: the original source room ID, label, bounds, polygon, vertices, triangle indices, and landmarks.
- `contacts`: original contact IDs, both room IDs, both regional polygons, requirements, and bidirectionality. A contact must include the imported room.
- `fixtures`: original fixture IDs, source coordinates, labels, and styles.
- `interactions`: original scene descriptors, including action ID, room (`objectId`), source `anchor.u/v`, range, kind, and any authored facts or NPC references.

Source IDs may contain colons. The editor's own document/item/placement IDs remain separate and retain their existing rules. The original three-record array is accepted as well. That array has no action descriptor, so its import retains the counter fixture but does not invent `ASK_COUNTER` or any other interaction. Use the complete packet when carrying gameplay anchors.

For the next room, provide its exported presentation room record and the matching authority anchor/contact coordinates. Do not mix raw object-local polygons with avatar-own anchors without their explicit coordinate conversion. Retain the room's original identity, requirements, candidate status, and provenance in the source packet.

## Coordinate conversion

The import records `roomBinding.coordinates = {origin, scale}`. For a source vertex `(x, height, z)`, the editable mesh coordinate is `(vertex - origin) * scale`. The source records remain unchanged, including fractions. The editor rejects any conversion that is non-integer, exceeds its mesh bounds, or fails to recover the exact original coordinate through the inverse transform; it never rounds away a floor thickness, contact boundary, or action anchor.

Crosswell uses origin `[192, 0, -106]` and the explicitly selected presentation scale `8`. Its 16-by-16 source floor becomes a 128-by-128 editor mesh. The original `-0.25` underside becomes `-2`, and the counter's `(200, -98)` becomes local X/Z `(64, 64)`. This is a presentation conversion, not a declaration that a source unit is a metre. The existing placement controls set the imported mesh's position and quarter-turn rotation. Saved source anchors remain expressed in that unmodified local source frame.

## Save and publication behavior

`normalizeEditorDocument` accepts the optional `roomBinding` extension to schema 1. Local edits, saved drafts, export/import, remote intake, subscriptions, and host publication preserve it. Older geometry-only clients cannot erase an already published binding merely by omitting it. A current client requires the host's publish receipt to echo the complete binding. A host that strips it produces an explicit error, leaves the complete local draft intact, and cannot overwrite that draft with a later geometry-only readback.

Import never overwrites a different local draft with the same document ID. A storage failure rolls the attempted import back. Malformed bindings, lossy scales, and over-budget documents are rejected before changing the active draft.

## Remaining campaign gate

This change supplies editable geometry and lossless source binding storage. It does not turn a Workshop plate into a campaign authority or route its markers to an authority. The existing Hollow Soul authority still owns admitted `ASK_COUNTER` and contact actions, revisions, journal identity, and persistence. A runtime consumer must use the retained binding and original authority before the full imported-room `ASK_COUNTER → city lane → return → revisit` acceptance can be claimed. Public `/guest/` availability and a physical PC replay remain separate checks. No original journal or ten-save store is modified by the importer.

Verification: `node --test tests/editor-room-binding.test.mjs tests/editor-mesh.test.mjs tests/workshop-publish.test.mjs tests/editor-network.test.mjs`. The suite covers the exact source packet, cold reopen, export/reimport, fractional conversion, publication, reader subscriptions, older clients/hosts, atomic import failure, and verified offline packet routing. These are Node/source checks, not physical browser acceptance.
