import { ERROR, ProtocolError } from "../protocol/errors.js";

function fail(name, details = {}) {
  throw new ProtocolError(ERROR.INVARIANT_FAILED, { name, ...details });
}

// Callers supply plain expected-shape state: dense order/card arrays, string IDs,
// and own enumerable data records. This is the default no-transit structural
// slice of §139, not a complete schema, gameplay or hostile-object validator.
export function assertBaseInvariants(state) {
  if (!Number.isSafeInteger(state.revision) || state.revision < 0) {
    fail("REVISION_NON_NEGATIVE_INTEGER");
  }
  if (!Number.isSafeInteger(state.logicalTime) || state.logicalTime < 0) {
    fail("LOGICAL_TIME_NON_NEGATIVE_INTEGER");
  }
  if (new Set(state.seatOrder).size !== state.seatOrder.length) {
    fail("SEAT_ORDER_UNIQUE");
  }
  for (const seatId of state.seatOrder) {
    if (!Object.hasOwn(state.seats, seatId) || !state.seats[seatId]) {
      fail("SEAT_ORDER_REFERENCE", { seatId });
    }
  }
  // Working diagnostic completing the explicit unique-zone obligation in §96.
  if (new Set(state.zoneOrder).size !== state.zoneOrder.length) {
    fail("ZONE_ORDER_UNIQUE");
  }
  const foundCards = new Set();
  for (const zoneId of state.zoneOrder) {
    if (!Object.hasOwn(state.zones, zoneId) || !state.zones[zoneId]) {
      fail("ZONE_ORDER_REFERENCE", { zoneId });
    }
    const zone = state.zones[zoneId];
    zone.cardIds.forEach((cardId, orderIndex) => {
      if (!Object.hasOwn(state.cards, cardId) || !state.cards[cardId]) {
        fail("ZONE_CARD_REFERENCE", { cardId });
      }
      const card = state.cards[cardId];
      if (foundCards.has(cardId)) {
        fail("CARD_IN_EXACTLY_ONE_ZONE", { cardId });
      }
      foundCards.add(cardId);
      if (card.zoneId !== zoneId || card.orderIndex !== orderIndex) {
        fail("CARD_ZONE_ORDER_AGREEMENT", { cardId });
      }
    });
  }
  if (foundCards.size !== Object.keys(state.cards).length) {
    fail("ALL_CARDS_IN_ZONE");
  }
}
