#pragma once
#include "state.hpp"
#include <limits>
#include <variant>

namespace max_engine {
// Foundation exercise only. A delta is already in the same raw counts as
// the initial position. This is neither a sampled control nor a velocity.
struct Input {
    static constexpr Integer current_version = 1;
    Integer version, sequence, actor_id, plate_id;
    Local delta;
    bool operator==(const Input&) const = default;
};

enum class Rejection { version, identity, plate, sequence, overflow };
using Result = std::variant<State, Rejection>;

constexpr bool would_overflow(Integer value, Integer delta) {
    constexpr auto low = std::numeric_limits<Integer>::min();
    constexpr auto high = std::numeric_limits<Integer>::max();
    return (delta > 0 && value > high - delta) ||
           (delta < 0 && value < low - delta);
}

constexpr Result advance(const State& state, const Input& input) {
    if (input.version != Input::current_version) return Rejection::version;
    if (state.actor != gravy_guy || input.actor_id != state.actor.id)
        return Rejection::identity;
    if (input.plate_id != state.location.plate.id) return Rejection::plate;
    if (state.sequence < 0 || would_overflow(state.sequence, 1) ||
        input.sequence != state.sequence + 1)
        return Rejection::sequence;

    const auto [x, y, h] = state.location.local;
    const auto [dx, dy, dh] = input.delta;
    if (would_overflow(x, dx) || would_overflow(y, dy) || would_overflow(h, dh))
        return Rejection::overflow;
    return State{state.actor, {state.location.plate, {x + dx, y + dy, h + dh}},
                 input.sequence};
}
}  // namespace max_engine
