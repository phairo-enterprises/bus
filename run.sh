#!/bin/sh
# The 5b060c21 arithmetic fixture. These counts never become a game default.
set -eu
if [ "$#" -eq 0 ]; then
    cd "$(dirname "$0")"
    if [ -x ./build/max ]; then
        set -- ./build/max
    else
        out=$(mktemp -d ./native-build.XXXXXXXX)
        make OUT="$out" all
        set -- "$out/max"
    fi
fi
engine=$1
folder=$(mktemp -d ./max-save.XXXXXXXX)
db=$folder/gravy.sqlite
printf 'Save %s\n' "$db"
"$engine" init "$db" 47 -8 13 0
committed=$("$engine" apply "$db" 1 1 1 47 3 -16 9)
printf '%s\n' "$committed"
reopened=$("$engine" show "$db")
printf '%s\n' "$reopened"
test "$committed" = "committed ${reopened#reopened }"
printf 'PASS  Committed input and state match after process exit.\n'
