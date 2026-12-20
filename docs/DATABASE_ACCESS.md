# Database access: reading SQLite files AppleEcho did not create

`backend/src/appleecho/dbaccess/` is the only way AppleEcho opens a database it did not write. In Phase 2.5 it was built and tested **only on synthetic databases that the tests generate**. Phase 3 will point it at private snapshots of Apple's databases, after the owner's explicit, recorded authorization.

## Guarantees

| Concern | How it is handled |
|---|---|
| Never write | Three independent locks. (1) The open itself is read-only (SQLite URI `mode=ro`). (2) `PRAGMA query_only = ON`. (3) An authorizer allows only `SELECT`, reads, functions, recursive CTEs, `BEGIN`/`COMMIT`/`ROLLBACK`, and an allowlist of read-only pragmas. `ATTACH`, `VACUUM INTO`, `PRAGMA writable_schema` and any `PRAGMA x = y` are refused. A refusal raises `WriteAttemptError` |
| Hostile schema | `SQLITE_DBCONFIG_DEFENSIVE` on, `trusted_schema` off, extension loading off |
| WAL databases | Read normally. Committed transactions in `-wal` are visible, uncommitted ones are not. `immutable=1` is **not** used: it ignores locks and the WAL, which would read a live file inconsistently |
| Consistent reads | `read_transaction()` holds one snapshot across several queries. A concurrent commit is not seen |
| Locking | `busy_timeout` of 2 s. A short lock is waited out, and a long one raises `DatabaseLockedError` |
| Integrity | `quick_check()` raises `DatabaseCorruptError` unless SQLite reports `ok` |
| Unknown schemas | `inspect_schema()` lists tables and columns. A `SchemaProfile` names the required tables and columns and the validated `user_version` values. `check_profile()` raises `SchemaUnsupportedError` naming the missing **schema identifiers**, never data. `detect_capabilities()` enables optional features only when their columns exist |
| Snapshots | `snapshot()` uses SQLite's **online backup API** from a read-only connection: a transactionally consistent copy that includes committed WAL content, unlike a byte copy, which can tear between the main file and `-wal`. The copy goes into a fresh `mkdtemp` folder (0700) as a 0600 file, with a marker file. The folder is deleted however the block exits |
| Crash leftovers | `remove_stale_snapshots()` deletes only folders that carry AppleEcho's prefix **and** marker and are older than the threshold. It never follows links |
| Paths | `validate_source_path()`: no NUL bytes; absolute only; the protected-path guard (lexically, then after resolving links); containment in `allowed_roots` after resolving links (no `..` or symlink escape); a regular file; readable |
| Proof of no change | `file_state()` records the size and mtime of the database and its `-wal` and `-shm` files, without reading contents. Tests compare before and after |
| Errors | Structured types (`database_missing`, `database_unreadable`, `database_corrupt`, `database_locked`, `database_empty`, `write_refused`, `snapshot_failed`, `schema_unsupported`, `path_rejected`), each with a label such as "Messages database" and a detail code. **Messages never contain paths or SQLite's own text**, which can quote values |

## Authorized paths in Phase 3

The protected-path guard (`privacy/guards.py`) refuses Apple's data locations unconditionally. Phase 2.5 does not change that, and `dbaccess` cannot bypass it. The Phase 3 design:

1. The owner authorizes named sources, and the authorization is recorded in DEVELOPMENT_LOG.md and PRIVACY.md.
2. A dedicated snapshot step (its own module, reviewed as part of Phase 3) is the **only** code allowed to open an original. It does so through `open_readonly(..., allowed_roots=[<the one authorized folder>])` and immediately makes a backup-API snapshot into AppleEcho's private snapshot folder.
3. Everything else, including importers, analytics and probes, reads only the snapshot. The guard keeps refusing the originals for all other code.
4. `file_state()` before and after shows the originals were not modified.

Exactly how step 2 is exempted from the guard (for example a scoped, audited token rather than a global switch) is a Phase 3 design decision. It must not weaken the guard for any other caller.

## Tests

`backend/tests/test_dbaccess.py` (22 test functions, all on generated synthetic databases in `tmp_path`):
- normal reads with schema report;
- missing, unreadable, empty and garbage files;
- damaged pages fail `quick_check`;
- a locked database reports locked, and a short lock is waited out;
- every kind of write is refused, and the file stays byte-identical;
- `VACUUM INTO` cannot copy out;
- committed vs uncommitted WAL transactions;
- consistent read transactions;
- capability detection;
- missing tables and columns named;
- unsupported schema versions;
- snapshots are consistent, private and deleted, including when the block fails;
- stale cleanup removes only old, marked folders;
- relative paths and directories are refused;
- paths cannot escape the allowed roots;
- the protected-path guard still applies;
- errors never include paths or SQLite text.
