"""One end-to-end foundation check. Every native command runs in a fresh process."""
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile

ENGINE, INTERRUPT = (Path(p).resolve() for p in sys.argv[1:])
ROOT = Path(tempfile.mkdtemp(prefix="checkpoint-", dir=ENGINE.parent))
START = (47, -8, 13, 0)
INPUT = (1, 1, 1, 47, 3, -16, 9)
STATES = [(0, 1, 47, -8, 13, 0), (1, 1, 47, -5, -3, 9)]
S0 = 'seq=0 id=1 origin="Spicy Spy" form="Gravy Guy" plate=47 x=-8 y=13 height=0\n'
S1 = ('seq=1 id=1 origin="Spicy Spy" form="Gravy Guy" plate=47 x=-5 y=-3 height=9\n'
      'input v=1 seq=1 actor=1 plate=47 dx=3 dy=-16 dh=9\n')


def require(condition, detail):
    if not condition:
        raise AssertionError(detail)


def invoke(db, action, *values, expected="", code=0, cut=None, error=""):
    cmd = [INTERRUPT if cut else ENGINE, action, db, *map(str, values)]
    env = os.environ.copy()
    if cut:
        env["MAX_TEST_CUT"] = cut
    with subprocess.Popen(cmd, text=True, env=env, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE) as child:
        out, err = child.communicate(timeout=15)
        print(f"pid={child.pid} {db.name} {action} {values} cut={cut} exit={child.returncode}")
        print(out + err, end="")
        require(child.returncode == code and out == expected, (cmd, out, err))
        require(error in err if error else not err, (cmd, err))
    return out


def rows(db, head):
    with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)) as conn:
        for query, expected in [
            ("PRAGMA integrity_check", [("ok",)]),
            ("PRAGMA foreign_key_check", []),
            ("SELECT id,origin,form FROM actors", [(1, "Spicy Spy", "Gravy Guy")]),
            ("SELECT id FROM plates", [(47,)]),
            ("SELECT version,seq,actor,plate,dx,dy,dh FROM inputs ORDER BY seq", [INPUT][:head]),
            ("SELECT seq,actor,plate,x,y,height FROM snapshots ORDER BY seq", STATES[:head+1]),
        ]:
            result = conn.execute(query).fetchall()
            print(query, result)
            require(result == expected, (query, expected, result))


def fresh(name):
    db = ROOT / (name + ".sqlite")
    invoke(db, "init", *START, expected="created " + S0)
    return db


def recover(db, head):
    result = invoke(db, "show", expected="reopened " + (S1 if head else S0))
    rows(db, head)
    return result


print("Retained test stores", ROOT, "independent SQLite", sqlite3.sqlite_version)
db = fresh("checkpoint")
rows(db, 0)
written = invoke(db, "apply", *INPUT, expected="committed " + S1)
loaded = recover(db, 1)
require(written.removeprefix("committed ") == loaded.removeprefix("reopened "), "receipt")
original = db.read_bytes()
invoke(db, "apply", *INPUT, expected="duplicate " + S1)
invoke(db, "apply", *INPUT[:-1], 10, code=1, error="conflicting retry")
invoke(db, "init", *START, code=1, error="new store")
require(db.read_bytes() == original, "retry or init modified the committed store")
recover(db, 1)

# Only the test-linked executable interrupts at SQLite's actual COMMIT.
for point, status, head in [("before", 86, 0), ("after", 87, 1)]:
    db = fresh(point)
    invoke(db, "apply", *INPUT, code=status, cut=point)
    if not head:
        journal = Path(str(db) + "-journal").read_bytes()
        require(len(journal) > 512 and journal[:8] != bytes(8), "missing hot journal")
        print("hot rollback journal bytes", len(journal))
    recover(db, head)
    invoke(db, "apply", *INPUT, expected=("duplicate " if head else "committed ") + S1)
    recover(db, 1)

db = fresh("rollback")
with closing(sqlite3.connect(db)) as conn:
    conn.execute("CREATE TRIGGER refuse BEFORE INSERT ON snapshots "
                 "BEGIN SELECT RAISE(ABORT,'snapshot blocked'); END")
invoke(db, "apply", *INPUT, code=1, error="snapshot blocked")
recover(db, 0)

db = fresh("rejections")
before = db.read_bytes()
for index, bad, reason in [(0, 2, "version"), (1, 2, "sequence"), (2, 9, "identity"),
                           (3, 48, "plate"), (4, -(1 << 63), "overflow"),
                           (5, (1 << 63) - 1, "overflow"), (6, "0.5", "integer")]:
    record = list(INPUT)
    record[index] = bad
    invoke(db, "apply", *record, code=1, error=reason)
require(db.read_bytes() == before, "rejected inputs modified the initial state")
recover(db, 0)

db = fresh("damaged")
invoke(db, "apply", *INPUT, expected="committed " + S1)
with closing(sqlite3.connect(db)) as conn:
    conn.execute("UPDATE snapshots SET height=height+1 WHERE seq=1")
    conn.commit()
invoke(db, "show", code=1, error="replay mismatch")
print("PASS  Native commit, restart, exact replay, retry, both interruption boundaries, "
      "rollback, invalid input and mismatched state.")
