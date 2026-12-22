#pragma once
#if __has_include(<sqlite3.h>)
#include <sqlite3.h>
#elif defined(__linux__) && defined(__x86_64__)
// Runtime-only Debian x86-64 image. Declare the small subset of the system
// SQLite C ABI used here. Prefer the development header when present.
extern "C" {
struct sqlite3;
struct sqlite3_stmt;
int sqlite3_open_v2(const char*, sqlite3**, int, const char*);
int sqlite3_close(sqlite3*);
int sqlite3_changes(sqlite3*);
const char* sqlite3_errmsg(sqlite3*);
const char* sqlite3_libversion();
int sqlite3_exec(sqlite3*, const char*, int (*)(void*, int, char**, char**), void*, char**);
int sqlite3_prepare_v2(sqlite3*, const char*, int, sqlite3_stmt**, const char**);
int sqlite3_bind_int64(sqlite3_stmt*, int, long long);
int sqlite3_step(sqlite3_stmt*);
int sqlite3_column_type(sqlite3_stmt*, int);
long long sqlite3_column_int64(sqlite3_stmt*, int);
int sqlite3_finalize(sqlite3_stmt*);
int sqlite3_db_cacheflush(sqlite3*);
}
inline constexpr int SQLITE_OK = 0, SQLITE_ROW = 100, SQLITE_DONE = 101;
inline constexpr int SQLITE_INTEGER = 1, SQLITE_OPEN_READWRITE = 2;
#else
#error "Use the SQLite development header on this target"
#endif
