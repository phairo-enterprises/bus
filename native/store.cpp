#include "native/store.hpp"
#include "native/sqlite_api.hpp"
#include <cerrno>
#include <fcntl.h>
#include <initializer_list>
#include <memory>
#include <stdexcept>
#include <string>
#include <sys/stat.h>
#include <system_error>
#include <unistd.h>

namespace max_engine::native {
namespace {
using Error = std::runtime_error;

void check(int code, sqlite3* db) {
    if (code != SQLITE_OK) throw Error(db ? sqlite3_errmsg(db) : "SQLite open failed");
}

void execute(sqlite3* db, const char* sql) {
    check(sqlite3_exec(db, sql, nullptr, nullptr, nullptr), db);
}

using Database = std::unique_ptr<sqlite3, decltype(&sqlite3_close)>;

void check_path(const char* path) {
    const std::string_view name(path);
    if (name.empty() || name == ":memory:" || name.starts_with("file:"))
        throw Error("supply a local file path");
}

Database open_store(const char* path) {
    check_path(path);
    sqlite3* raw = nullptr;
    const auto rc = sqlite3_open_v2(path, &raw, SQLITE_OPEN_READWRITE, nullptr);
    Database db(raw, sqlite3_close);
    check(rc, raw);
    execute(raw, "PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL");
    return db;
}

// All statements end before the database handle. On any error, closing
// the handle rolls back the still-open transaction.
class Query {
    sqlite3* db;
    std::unique_ptr<sqlite3_stmt, decltype(&sqlite3_finalize)> stmt{nullptr, sqlite3_finalize};
public:
    Query(sqlite3* database, const char* sql, std::initializer_list<Integer> args = {})
        : db(database) {
        sqlite3_stmt* raw = nullptr;
        check(sqlite3_prepare_v2(db, sql, -1, &raw, nullptr), db);
        stmt.reset(raw);
        int i = 1;
        for (auto value : args) check(sqlite3_bind_int64(raw, i++, value), db);
    }
    bool row() {
        const int rc = sqlite3_step(stmt.get());
        if (rc == SQLITE_ROW) return true;
        if (rc == SQLITE_DONE) return false;
        throw Error(sqlite3_errmsg(db));
    }
    void insert_one() {
        if (row() || sqlite3_changes(db) != 1) throw Error("expected one insertion");
    }
    Integer number(int column) const {
        if (sqlite3_column_type(stmt.get(), column) != SQLITE_INTEGER)
            throw Error("expected exact integer");
        return sqlite3_column_int64(stmt.get(), column);
    }
};

void save_state(sqlite3* db, const State& state) {
    const auto [x, y, h] = state.location.local;
    Query insert(db, "INSERT INTO snapshots(seq,actor,plate,x,y,height) VALUES(?,?,?,?,?,?)",
                 {state.sequence, state.actor.id, state.location.plate.id, x, y, h});
    insert.insert_one();
}

State validated(const State& state, const Input& input) {
    const Result result = advance(state, input);
    if (const auto* next = std::get_if<State>(&result)) return *next;
    switch (std::get<Rejection>(result)) {
        case Rejection::version: throw Error("unsupported input version");
        case Rejection::identity: throw Error("wrong identity");
        case Rejection::plate: throw Error("wrong plate");
        case Rejection::sequence: throw Error("invalid input sequence");
        case Rejection::overflow: throw Error("coordinate overflow");
    }
    throw Error("invalid input");
}

State snapshot(Query& q) {
    if (!q.row()) throw Error("missing snapshot");
    return {{q.number(1)}, {{q.number(2)}, {q.number(3), q.number(4), q.number(5)}},
            q.number(0)};
}

Receipt replay(sqlite3* db, const Input* retry = nullptr) {
    Query tag(db, "PRAGMA application_id");
    Query format(db, "PRAGMA user_version");
    if (!tag.row() || tag.number(0) != 0x4d415831 ||
        !format.row() || format.number(0) != 2)
        throw Error("unknown store or schema version");

    Query actor(db, "SELECT id,origin='Spicy Spy',form='Gravy Guy' FROM actors");
    if (!actor.row() || actor.number(0) != gravy_guy.id || actor.number(1) != 1 ||
        actor.number(2) != 1 || actor.row())
        throw Error("invalid Gravy Guy identity");
    Query plates(db, "SELECT id FROM plates");
    if (!plates.row()) throw Error("missing tectonic plate");
    const TectonicPlate plate{plates.number(0)};
    if (plates.row()) throw Error("multiple tectonic plates");

    Query snapshots(db, "SELECT seq,actor,plate,x,y,height FROM snapshots ORDER BY seq");
    Query inputs(db, "SELECT version,seq,actor,plate,dx,dy,dh FROM inputs ORDER BY seq");
    const State initial = snapshot(snapshots);
    if (initial != start({plate, initial.location.local}))
        throw Error("invalid initial identity, plate or sequence");
    auto state = initial;
    std::optional<Input> last;
    bool duplicate = false;
    while (inputs.row()) {
        const Input value{inputs.number(0), inputs.number(1), inputs.number(2),
                          inputs.number(3), {inputs.number(4), inputs.number(5), inputs.number(6)}};
        state = validated(state, value);
        last = value;
        if (state != snapshot(snapshots)) throw Error("replay mismatch");
        if (retry && value.sequence == retry->sequence) {
            if (*retry != value) throw Error("conflicting retry");
            duplicate = true;
        }
    }
    if (snapshots.row()) throw Error("snapshot without input");
    return {initial, state, last, duplicate};
}
}  // namespace

void create(const char* path, OnPlate supplied) {
    check_path(path);
    // In a caller-owned directory, reserve a fresh SQLite file family.
    // A leftover journal may belong to a different, missing main file.
    for (const char* suffix : {"-journal", "-wal", "-shm"}) {
        const std::string sibling = std::string(path) + suffix;
        struct stat info {};
        if (::lstat(sibling.c_str(), &info) == 0 || errno != ENOENT)
            throw Error("SQLite sidecar already exists or cannot be checked");
    }
    // Never initialize over an existing file, even an empty one.
    int fd = ::open(path, O_WRONLY | O_CREAT | O_EXCL, 0600);
    if (fd == -1) throw std::system_error(errno, std::generic_category(), "new store");
    if (::close(fd) != 0) throw std::system_error(errno, std::generic_category(), "close");

    auto db = open_store(path);
    execute(db.get(), R"(
        BEGIN IMMEDIATE;
        PRAGMA application_id=0x4d415831;
        PRAGMA user_version=2;
        CREATE TABLE actors(
            id INTEGER PRIMARY KEY CHECK(id=1),
            origin TEXT NOT NULL, form TEXT NOT NULL
        ) STRICT;
        INSERT INTO actors VALUES(1,'Spicy Spy','Gravy Guy');
        CREATE TABLE plates(
            id INTEGER PRIMARY KEY, singleton INTEGER NOT NULL UNIQUE CHECK(singleton=1)
        ) STRICT;
        CREATE TABLE snapshots(
            seq INTEGER PRIMARY KEY,
            actor INTEGER NOT NULL REFERENCES actors(id),
            plate INTEGER NOT NULL REFERENCES plates(id),
            x INTEGER NOT NULL, y INTEGER NOT NULL, height INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE inputs(
            seq INTEGER PRIMARY KEY REFERENCES snapshots(seq) DEFERRABLE INITIALLY DEFERRED,
            version INTEGER NOT NULL,
            actor INTEGER NOT NULL REFERENCES actors(id),
            plate INTEGER NOT NULL REFERENCES plates(id),
            dx INTEGER NOT NULL, dy INTEGER NOT NULL, dh INTEGER NOT NULL
        ) STRICT;
    )");
    Query(db.get(), "INSERT INTO plates(id,singleton) VALUES(?,1)",
          {supplied.plate.id}).insert_one();
    save_state(db.get(), start(supplied));
    if (replay(db.get()).head != start(supplied)) throw Error("initial state mismatch");
    execute(db.get(), "COMMIT");
}

Receipt reload(const char* path) {
    auto db = open_store(path);
    execute(db.get(), "BEGIN");
    const auto history = replay(db.get());
    execute(db.get(), "COMMIT");
    return history;
}

Receipt commit(const char* path, const Input& input) {
    auto db = open_store(path);
    execute(db.get(), "BEGIN IMMEDIATE");
    auto receipt = replay(db.get(), &input);
    if (!receipt.duplicate) {
        const State next = validated(receipt.head, input);
        const auto [x, y, h] = input.delta;
        Query insert(db.get(), "INSERT INTO inputs(seq,version,actor,plate,dx,dy,dh) "
                               "VALUES(?,?,?,?,?,?,?)",
                     {input.sequence, input.version, input.actor_id, input.plate_id, x, y, h});
        insert.insert_one();
        save_state(db.get(), next);
        // A successful INSERT count alone does not cover trigger effects.
        const auto stored = replay(db.get());
        if (stored.initial != receipt.initial || stored.last != input || stored.head != next)
            throw Error("stored input or state differs from transition");
        receipt = stored;
    }
    execute(db.get(), "COMMIT");
    return receipt;
}
}  // namespace max_engine::native
