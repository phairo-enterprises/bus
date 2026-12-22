CXX ?= g++
CXXFLAGS ?= -O2
FLAGS = -std=c++20 -I. -Wall -Wextra -Wpedantic -Werror $(CXXFLAGS)
SQLITE_LIBS ?= -l:libsqlite3.so.0
NATIVE = main.cpp native/store.cpp
HEADERS = identity.hpp state.hpp input.hpp native/sqlite_api.hpp native/store.hpp
OUT ?= build

.PHONY: all run check
all: $(OUT)/max

$(OUT):
	mkdir -p "$@"

$(OUT)/max: $(NATIVE) $(HEADERS) Makefile | $(OUT)
	$(CXX) $(FLAGS) $(NATIVE) $(SQLITE_LIBS) -o "$@"

$(OUT)/interrupt: $(NATIVE) $(HEADERS) tests/interrupt.cpp Makefile | $(OUT)
	$(CXX) $(FLAGS) $(NATIVE) tests/interrupt.cpp -Wl,--wrap=sqlite3_exec $(SQLITE_LIBS) -o "$@"

run: all
	sh run.sh "$(OUT)/max"

check: all $(OUT)/interrupt
	python3 -B tests/checkpoint.py "$(OUT)/max" "$(OUT)/interrupt"
