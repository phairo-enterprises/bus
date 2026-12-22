#pragma once
#include <cstdint>
#include <string_view>

namespace max_engine {
// One identity on this path. The transformation precedes the first input.
struct GravyGuy {
    static constexpr std::string_view origin = "Spicy Spy";
    static constexpr std::string_view form = "Gravy Guy";
    std::int64_t id;
    bool operator==(const GravyGuy&) const = default;
};

inline constexpr GravyGuy gravy_guy{1};
}  // namespace max_engine
