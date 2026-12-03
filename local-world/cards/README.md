# Cards and World 1-1 saves

Backup Strats Cards and Backup Strats Pocket reopen the same seat. A second player joins the same host with the invitation code. The Windows World host keeps both hands, accepted card choices and completed platformer frames in `cards/tables.sqlite` under the World data directory.

When creating a table, **Start from an original CARD / World 1-1 save** offers two recovered saves. The opening resumes CARD revision 1 and platformer frame 28. The continuation resumes revision 3 and frame 32. Both use the archived Seer rules. **Create a table** starts the prepared 86-card game.

### Moving a private World 1-1 replay

Run these commands from the packaged game's directory. Replace the bracketed arguments with local paths and the table IDs. A replay includes both participants’ frame inputs. The export prints its SHA-256 digest. Import validates that digest and replays the original simulation before attaching the archive to a table that has yet to open World 1-1.

```powershell
.\local-world\runtime\node.exe .\local-world\cards\replay.mjs export "<cards data directory>" "<table ID>" "<new archive directory>"
.\local-world\runtime\node.exe .\local-world\cards\replay.mjs import "<cards data directory>" "<destination table ID>" "<archive directory>" "<SHA-256>"
```
