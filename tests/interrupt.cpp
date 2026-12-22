// Linked only into the test writer. Cut the real transaction immediately
// on either side of SQLite's COMMIT, without unwinding C++ or closing SQLite.
#include "native/sqlite_api.hpp"
#include <cstdlib>
#include <string_view>

using Callback = int (*)(void*, int, char**, char**);
extern "C" int __real_sqlite3_exec(sqlite3*, const char*, Callback, void*, char**);

extern "C" int __wrap_sqlite3_exec(sqlite3* db, const char* sql, Callback callback,
                                    void* data, char** message) {
    const char* point = std::getenv("MAX_TEST_CUT");
    if (!point || std::string_view(sql) != "COMMIT")
        return __real_sqlite3_exec(db, sql, callback, data, message);
    if (std::string_view(point) == "before") {
        // Force dirty pages out so the next process must recover the journal.
        if (sqlite3_db_cacheflush(db) != SQLITE_OK) std::_Exit(85);
        std::_Exit(86);
    }
    const int rc = __real_sqlite3_exec(db, sql, callback, data, message);
    if (rc == SQLITE_OK && std::string_view(point) == "after") std::_Exit(87);
    return rc;
}
