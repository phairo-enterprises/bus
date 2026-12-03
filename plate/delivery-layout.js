// Local editor units. Box origins are the minimum X/Z corner of the top face.
const wall = 0x8195a6;
const floor = 0x465665;
const deck = 0xb48e64;
function box(x, y, z, width, height, depth, color) {
  return {asset: 'shape/box', x, y, z, turn: 0, size: [width, height, depth], color};
}

export const deliveryHouse = {
  id: 'delivery/practice-house', name: 'Practice house & side porch', group: 'Delivery mapping',
  parts: [
    box(0, 1, 0, 240, 2, 180, floor),
    box(240, 1, 72, 80, 2, 92, deck),
    box(0, 53, 0, 88, 52, 4, wall),
    box(152, 53, 0, 88, 52, 4, wall),
    box(0, 53, 4, 4, 52, 172, wall),
    box(0, 53, 176, 240, 52, 4, wall),
    box(236, 53, 4, 4, 52, 68, wall),
    box(236, 53, 144, 4, 52, 32, wall),
    box(292, 17, 104, 14, 16, 48, 0x805932)
  ]
};

// The placement origin is the center of the pad's top face, even after rotation.
export const deliveryDrop = {
  id: 'delivery/drop-point', name: 'Exact drop point', group: 'Delivery mapping',
  parts: [box(-10, 0, -10, 20, 1, 20, 0x36f4be)]
};

export const deliveryDropOffset = {x: 272, y: 2, z: 122, turn: 0};
