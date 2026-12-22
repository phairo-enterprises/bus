#pragma once
#include "identity.hpp"

namespace max_engine {
using Integer = std::int64_t;

// Raw fixed-point counts on ONE common, externally supplied scale.
// No conversion to pixels, snapping or implicit unit of distance.
struct Local {
    Integer x, y, height;
    bool operator==(const Local&) const = default;
};

// Identity of the native tectonic plate that owns this coordinate frame.
// There is no world transform, contact geometry or display scale here.
struct TectonicPlate {
    Integer id;
    bool operator==(const TectonicPlate&) const = default;
};

struct OnPlate {
    TectonicPlate plate;
    Local local;
    bool operator==(const OnPlate&) const = default;
};

struct State {
    GravyGuy actor;
    OnPlate location;
    Integer sequence;  // ordered inputs consumed, independent of any timebase
    bool operator==(const State&) const = default;
};

constexpr State start(OnPlate supplied) {
    return {gravy_guy, supplied, 0};
}
}  // namespace max_engine
