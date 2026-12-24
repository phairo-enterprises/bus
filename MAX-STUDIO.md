# MAX Studio · Level One website candidate

Base [#322](https://github.com/phairo-enterprises/bus/pull/322) at 4aa7058fe3d945d4324c1fab774505ad6a9728b3 on gh-pages. Candidate title e2f9044dbf1a.

The MAX-Level-One-Skydive.zip source SHA-256 is D31910C23D09EDF5D478A5B12702C95C567156120423562789F87C9B52968CBB. The original local-world/level-one.mjs packet, pose and occupancy logic now serves only private JSON behind edge/first-party.mjs. The website uses the package's plate/live-level*.js, native Workshop, measured stage, arrival displays, command board and program camera. local-world/skydive.mjs retains the original adjust and inverse functions. The laptop file CLI, static launcher, URL role switches and timed activation are outside the hosted entry.

## Operator setup before website review

1. Run a single Node 24+ service with node local-world/level-one.mjs from the release checkout. Set STUDIO_DATA to an absolute, persistent, private directory outside Pages on a filesystem supporting hard links. Use a new journal or a backed-up compatible Stage journal. Never share a writable journal with another process. A restart preserves active and draft revisions and releases a pending seal for explicit restaging. Live poses use a 12-second seat lease and are not saved in the journal.
2. Provision three independent 32-byte random secrets as lowercase hex. STUDIO_KEY belongs on the service and existing backupstrats-game-routes Worker. STUDIO_EDITOR and STUDIO_PLAYER belong on the Worker as separate private seat codes. Use secret storage. Rotate codes to revoke issued sessions. Keep request bodies and cookies out of logs.
3. Put the service behind a dedicated TLS reverse proxy. Defaults are STUDIO_BIND=127.0.0.1 and PORT=3141. Restrict ingress, enforce request limits and forward only POST /sync. Configure STUDIO_ORIGIN on the Worker as the upstream HTTPS origin without trailing slash. The existing /api/world/* route already covers the adapter. Publish the Worker and matching Pages tree through the release owner. Pages alone cannot host the room.
4. In separate browser profiles enroll once at /api/world/level-one/visit with the appropriate seat code. Enrollment redirects to / and issues an eight-hour signed HttpOnly cookie. Leave Studio on the same form clears enrollment. A plain browser requires no code and makes no Studio request. Protect the two codes like passwords. This candidate uses one host and one player per room.

## Physical acceptance on backupstrats.com

Check the title and mounted plate build against e2f9044dbf1a. Enter Initiate Immersion → World’s Fastest · Free spawn and choose distinct names. The editor can Watch player or Pilot editor body. Walk to different positions and stop clear of Atlas.

- Host → Menu → Tectonic plate editor → Level One layout → Atlas console → Move console. Enter 421 -6590 20 s9-tee-01-005 from the original 401 -6654 0 pose. Check the cyan Atlas on both screens. Show current map compares the original geometry.
- Stage the draft. Check collision still matches the original. Advance one cycle. Check the new solid on both clients and unchanged character positions.
- Undo stages the previous revision. The old position returns visually while the new solid remains. Advance one cycle again. Check original contact and both positions. Preview rollback remains available separately.
- Verify ordinary Free spawn and cabinet entry in an unenrolled profile. Check persistence after a service restart. No production or physical browser result is claimed.

## Automated review

Install the pinned tr46@5.1.1 dependency in a parent directory outside the served tree. Run node tools/build-map-stream.mjs --check and node tools/measure-demo-network.mjs --check. Run the focused tests below.

    node --test --test-concurrency=2 tests/main-atlas.test.mjs tests/game-entry.test.mjs tests/jungle-practice-cabinet.test.mjs tests/jungle-restore-loading.test.mjs tests/demo-resume.test.mjs tests/native-exact-replay.test.mjs tests/rat-atlas.test.mjs tests/rat-cabinet-contact.test.mjs tests/cabinet-transfer-ownership.test.mjs tests/level-one-local.test.mjs tests/level-one-stage.test.mjs tests/max-studio-site.test.mjs tests/light-exchange.test.mjs

The website test runs the actual client commands, two engine instances, Worker handler, Node service and disposable journal. A test adapter substitutes the TLS hop and command display. Browser cookie handling, hosting, physical rendering and production routing remain release checks.
