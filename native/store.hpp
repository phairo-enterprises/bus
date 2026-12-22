#pragma once
#include "input.hpp"
#include <optional>

namespace max_engine::native {
struct Receipt {
    State initial;
    State head;
    std::optional<Input> last;
    bool duplicate;
};

void create(const char* path, OnPlate supplied);
Receipt reload(const char* path);
Receipt commit(const char* path, const Input& input);
}  // namespace max_engine::native
