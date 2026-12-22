#include "native/store.hpp"
#include "native/sqlite_api.hpp"
#include <charconv>
#include <iostream>
#include <stdexcept>
#include <string_view>

namespace {
using namespace max_engine;

Integer parse(std::string_view token) {
    Integer number{};
    const auto end = token.data() + token.size();
    const auto result = std::from_chars(token.data(), end, number);
    if (result.ec != std::errc{} || result.ptr != end)
        throw std::invalid_argument("expected a signed decimal integer");
    return number;
}

void report(std::string_view outcome, const native::Receipt& receipt) {
    const auto& state = receipt.head;
    const auto [x, y, h] = state.location.local;
    std::cout << outcome << " seq=" << state.sequence << " id=" << state.actor.id
              << " origin=\"" << state.actor.origin << "\" form=\"" << state.actor.form
              << "\" plate=" << state.location.plate.id
              << " x=" << x << " y=" << y << " height=" << h << '\n';
    if (receipt.last) {
        const auto& event = *receipt.last;
        std::cout << "input v=" << event.version << " seq=" << event.sequence
                  << " actor=" << event.actor_id << " plate=" << event.plate_id
                  << " dx=" << event.delta.x << " dy=" << event.delta.y
                  << " dh=" << event.delta.height << '\n';
    }
}
}  // namespace

int main(int argc, char** argv) try {
    using namespace max_engine;
    const std::string_view command = argc > 1 ? argv[1] : "";
    if (command == "version" && argc == 2) {
        std::cout << "SQLite " << sqlite3_libversion() << '\n';
    } else if (command == "init" && argc == 7) {
        native::create(argv[2], {{parse(argv[3])}, {parse(argv[4]), parse(argv[5]), parse(argv[6])}});
        report("created", native::reload(argv[2]));
    } else if (command == "show" && argc == 3) {
        report("reopened", native::reload(argv[2]));
    } else if (command == "apply" && argc == 10) {
        const Input input{parse(argv[3]), parse(argv[4]), parse(argv[5]), parse(argv[6]),
                          {parse(argv[7]), parse(argv[8]), parse(argv[9])}};
        const auto receipt = native::commit(argv[2], input);
        report(receipt.duplicate ? "duplicate" : "committed", receipt);
    } else {
        std::cerr << "usage: max version | init FILE PLATE X Y HEIGHT | show FILE\n"
                     "       max apply FILE VERSION SEQ ACTOR PLATE DX DY DH\n";
        return 2;
    }
} catch (const std::exception& error) {
    std::cerr << "max: " << error.what() << '\n';
    return 1;
}
