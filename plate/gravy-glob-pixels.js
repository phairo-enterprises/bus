import {SWIRL_OUTLINES} from './swirl-outlines.js';
import {actorInks} from './actor-inks.js';
import {tesseractLook} from './arcade-palette.js';

// Front artwork, +Z toward the viewer. Rows read down from the top.
// '.' is clear. Each other cell indexes [straight RGB, opacity].
// A cell at zero-based column c, row r has center ((c-12)/25, ((rows.length-1)/2-r)/25).
// Scale both axes by the same front diameter. Keep the turned view's margins.
// These texels describe the picture only. They do not set the candy press pitch.
const heart={
  outlines:SWIRL_OUTLINES.heart,
  // Keep the spiral palette indices from marble-surface.js.
  // swirl-sugar.js uses foot 0, shoulder 4, rise 3, ridge 1 and tips 2.
  inks:[
    [0x0249ff,1],[0x00edff,1],[0xf6ffff,1],[0x00bfff,1],[0x0265ff,1]
  ],
  rows:[
    '....00000.......00000....',
    '..00433340.....04333400..',
    '.0431111130...0311111340.',
    '.03122231140.03112221130.',
    '041221333130.031233311340',
    '0312133333140411333331130',
    '0311333333314133333333130',
    '0313333333334333333333130',
    '0433333333334333333331340',
    '.03133333333433333333130.',
    '.04313333333333333311340.',
    '..041333333333333311340..',
    '..043133333333333113440..',
    '...0431333333333113440...',
    '....04313333333113440....',
    '.....043133333113440.....',
    '......0431333113440......',
    '.......04313113440.......',
    '........043113440........',
    '.........0433340.........',
    '..........04340..........',
    '...........040...........',
    '............0............'
  ]
};

// plate-render.js rotates the eight-sided cylinder onto Z. Its original
// radius is 1 and its depth is .38. Express both in front diameters here.
const diagonal=Math.SQRT1_2/2;
const gold=tesseractLook?actorInks.coin:0xffdb92;
const face=tesseractLook ? .23 : .10;
// Course coin only. The face shows through one wire (w) or two coincident
// wires (x). Each 50% line covers half the remaining transparency.
const wire=1-(1-face)*.5;
const coin={
  outlines:[{outer:[
    [0,.5],[-diagonal,diagonal],[-.5,0],[-diagonal,-diagonal],
    [0,-.5],[diagonal,-diagonal],[.5,0],[diagonal,diagonal]
  ],holes:[]}],
  depth:.19,
  inks:{f:[gold,face],w:[gold,wire],x:[gold,1-(1-wire)*.5]},
  rows:[
    '...........wxw...........',
    '.........xxwfwxx.........',
    '......xxxwfffffwxxx......',
    '....xxwfffffffffffwxx....',
    '...xwfffffffffffffffwx...',
    '...xfffffffffffffffffx...',
    '..xwfffffffffffffffffwx..',
    '..xfffffffffffffffffffx..',
    '..xfffffffffffffffffffx..',
    '.xwfffffffffffffffffffwx.',
    '.xfffffffffffffffffffffx.',
    'wxfffffffffffffffffffffxw',
    'xfffffffffffffffffffffffx',
    'wxfffffffffffffffffffffxw',
    '.xfffffffffffffffffffffx.',
    '.xwfffffffffffffffffffwx.',
    '..xfffffffffffffffffffx..',
    '..xfffffffffffffffffffx..',
    '..xwfffffffffffffffffwx..',
    '...xfffffffffffffffffx...',
    '...xwfffffffffffffffwx...',
    '....xxwfffffffffffwxx....',
    '......xxxwfffffwxxx......',
    '.........xxwfwxx.........',
    '...........wxw...........'
  ],
  // The same coin turned about +Y. Trace both rims through the face and
  // join their eight corners across the thickness. No spin timing here.
  turned:{
    yaw:Math.PI/4,
    rows:[
      '..........xwwwx..........',
      '........wwfwxwfww........',
      '......wwfwwfffwwfww......',
      '....xwwxwfffffffwxwwx....',
      '....wffwfffffffffwffw....',
      '....wffwfffffffffwffw....',
      '...wfffwfffffffffwfffw...',
      '...wffwfffffffffffwffw...',
      '...wffwfffffffffffwffw...',
      '..wfffwfffffffffffwfffw..',
      '..wffwfffffffffffffwffw..',
      '..wffwfffffffffffffwffw..',
      '..xwwxfffffffffffffxwwx..',
      '..wffwfffffffffffffwffw..',
      '..wffwfffffffffffffwffw..',
      '..wfffwfffffffffffwfffw..',
      '...wffwfffffffffffwffw...',
      '...wffwfffffffffffwffw...',
      '...wfffwfffffffffwfffw...',
      '....wffwfffffffffwffw....',
      '....wffwfffffffffwffw....',
      '....xwwxwfffffffwxwwx....',
      '......wwfwwfffwwfww......',
      '........wwfwxwfww........',
      '..........xwwwx..........'
    ]
  }
};

export const GRAVY_GLOB_PIXELS={heart,coin};
