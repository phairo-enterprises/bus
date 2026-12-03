// All dimensions are World metres. The crown and each successive chute panel
// meet edge to edge. The unbanked centerlines stay straight so an unsteered
// ball can coast across every grade change, including onto the terminal deck.
export const roofWards = [
  ['east-roof-ward', [
    ['east-tower-crown',440,466,124,154,138,2,0,4],
    ['east-tower-crown-chute',400,440,138,146,122,16,0,2],
    ['east-tower-high-chute',318,400,138,146,84,38,0,2],
    ['east-tower-mid-chute',230,318,138,146,48,36,0,2],
    ['east-tower-low-chute',148,230,138,146,16,32,0,2],
    ['east-tower-cellar-chute',64,148,138,146,-18,34,0,1.5],
    ['east-tower-runout',46,64,136,148,-18,0,0,2],

    // The old viaduct starts a second, stepped way to the crown. Only the
    // buildings have deep slabs; bridges leave streets and the bowl visible.
    ['east-viaduct-door',39,47,116,132,4,0,0,2],
    ['east-market-roof-grade',47,150,124,132,4,31,0,2],
    ['east-market-roof',150,173,110,132,35,0,0,9],
    ['east-market-rise',155,165,84,110,50,0,-15,3],
    ['east-market-upper-roof',150,170,72,84,50,0,0,22],
    ['east-terrace-grade',170,278,76,84,50,36,0,3],
    ['east-terrace-roof',278,304,72,92,86,0,0,38],
    ['east-terrace-upper-grade',289,299,92,120,86,0,14,3],
    ['east-terrace-turn',288,304,120,132,100,0,0,6],
    ['east-tower-approach',304,408,124,130,100,25,0,3],
    ['east-tower-final-grade',408,440,124,130,125,13,0,3],
    ['east-tower-shaft',448,458,129,137,134,0,0,126],
    ['east-tower-podium',438,468,118,149,8,0,0,12],

    // The market skybridge goes over the chute; the basement street passes
    // underneath farther up the same run. Stepping off either has consequences.
    ['east-market-skybridge',156,164,132,170,35,0,0,2],
    ['east-market-annex',148,176,170,191,35,0,0,9],
    ['east-annex-terrace',145,151,163,177,29,0,0,4],
    ['east-runout-service-grade',50,58,148,182,-18,0,6,2],
    ['east-runout-service-roof',48,70,182,194,-12,0,0,5],
    ['east-service-street',70,160,184,190,-12,4,0,1.5],
    ['east-service-square',160,188,180,195,-8,0,0,5],
    ['east-service-cross-street',188,242,181,189,-8,0,0,1.5],
    ['east-service-underpass',226,236,96,181,-8,0,0,2],
    ['east-service-loading-dock',219,242,83,96,-8,0,0,6],
    ['east-service-cellar-grade',242,301,182,188,-8,-15,0,2],
    ['east-service-cellar',301,326,173,194,-23,0,0,3],
    ['east-dock-stair',215,225,89,95,-6,-2,0,2],
    ['east-dock-low-roof',202,215,82,100,-6,0,0,6]
  ]],
  ['west-roof-ward', [
    // A turn off the Gears City walkway reveals the short roofs first. The
    // lower branch joins the existing quarry routes toward the west tower.
    ['west-market-entry-grade',-25,-1.9,29,34,7,-7,0,2],
    ['west-market-front-roof',-38,-25,26,42,7,0,0,5],
    ['west-market-quarry-link',-60,-38,29,34,-6,13,0,2],
    ['west-market-shop-rise',-35,-29,42,65,7,0,11,2],
    ['west-market-middle-roof',-44,-26,65,76,18,0,0,8],
    ['west-market-gallery',-73,-44,69,74,30,-12,0,2],
    ['west-market-high-roof',-91,-73,64,81,30,0,0,13],
    ['west-market-high-shaft',-86,-80,69,76,17,0,0,14],
    ['west-market-low-roof',-94,-72,67,85,3,0,0,4],
    ['west-market-viaduct-grade',-43,-39,76,98,18,0,-10,2],
    ['west-market-viaduct-door',-51,-39,98,102,8,0,0,3],

    ['west-tower-crown',-229,-197,-358,-338,134,0,-2,4],
    ['west-tower-crown-chute',-217,-207,-338,-280,132,0,-21,2],
    ['west-tower-high-chute',-217,-207,-280,-205,111,0,-27,2],
    ['west-tower-mid-chute',-217,-207,-205,-127,84,0,-27,2],
    ['west-tower-low-chute',-217,-207,-127,-50,57,0,-26,2],
    ['west-tower-quarry-chute',-217,-207,-50,45,31,0,-27,2],

    // Split Mountain's west terrace is the alternate approach. The elevated
    // street passes below the chute before doubling back to the opposite face.
    ['west-terrace-approach',-170,-128,-178,-172,49,-15,0,2],
    ['west-terrace-roof',-193,-170,-189,-155,49,0,0,18],
    ['west-gallery-rise',-185,-175,-247,-189,70,0,-21,3],
    ['west-gallery-upper-roof',-194,-170,-263,-247,70,0,0,11],
    ['west-gallery-underbridge',-240,-194,-257,-250,70,0,0,2],
    ['west-gallery-corner-roof',-266,-240,-266,-242,70,0,0,23],
    ['west-gallery-high-grade',-259,-249,-305,-266,86,0,-16,3],
    ['west-gallery-lookout',-269,-244,-321,-305,86,0,0,20],
    ['west-gallery-crown-grade',-259,-249,-374,-321,112,0,-26,3],
    ['west-tower-rear-roof',-270,-244,-386,-374,112,0,0,20],
    ['west-tower-rear-bridge',-244,-219,-383,-377,112,14,0,2],
    ['west-tower-rear-landing',-219,-202,-386,-374,126,0,0,4],
    ['west-tower-final-grade',-217,-207,-374,-358,126,0,8,3],
    ['west-tower-shaft',-228,-218,-355,-342,129,0,0,119],
    ['west-tower-podium',-237,-216,-363,-330,10,0,0,14],

    // The quarry's lower street threads under the long roll and climbs onto
    // two short roofs. Open shafts between these narrow surfaces expose the bowl.
    ['west-quarry-service-ramp',-159,-152,5,43,-9,0,9,2],
    ['west-quarry-service-door',-167,-148,-5,5,-9,0,0,3],
    ['west-quarry-underpass',-239,-167,-4,3,-6,-3,0,2],
    ['west-quarry-cellar',-261,-239,-13,12,-6,0,0,5],
    ['west-quarry-shop-grade',-256,-249,-63,-13,8,0,-14,2],
    ['west-quarry-shop-roof',-263,-242,-80,-63,8,0,0,10],
    ['west-quarry-office-grade',-242,-207,-75,-69,8,13,0,2],
    ['west-quarry-office-roof',-207,-190,-81,-65,21,0,0,12]
  ]]
];
