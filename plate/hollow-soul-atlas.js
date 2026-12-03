// Source: Hollow-Soul-World-Design-Candidate.zip, world-plan.json revision 6.
// Names, spaces, contexts and physical links are from the source. Shared-world
// placements and scenic treatments are authored here for the exhibition.
export const hollowSoulLocations=[
  ["A0","Crosswell Lower Yard","city",-4,-2,[["Courtyard","court"],["Workshop","forge"],["Carrier steps","stair"]]],
  ["A1","Crosswell Switchmarket","city",-3,-2,[["Trade lane","market"],["League floor","ring"],["Traveling table","bench"]]],
  ["A2","Crosswell West Lock","city",-2,-2,[["Bike cradle","rack"],["Lock apron","gate"],["Service gantry","gantry"]]],
  ["A3","Lower Sluice","dungeon",-3,-1,[["Dry landing","stair"],["Counterweight room","pulley"],["Outlet ledge","ridge"]]],
  ["B0","Tinwater Yard","city",0,-4,[["Recovery row","salvage"],["Sleeping loft","shelter"],["Parts bench","bench"]]],
  ["B1","Tinwater Exchange","city",-1,-4,[["Weighing floor","gauge"],["Repair stall","market"],["Message counter","counter"]]],
  ["B2","Tinwater Tank Gate","city",-1,-3,[["Bike stand","rack"],["Tank lip","cistern"],["Maintenance bridge","bridge"]]],
  ["B3","Dry Intake","dungeon",-2,-4,[["Strainer room","grate"],["Empty channel","channel"],["Test dais","dais"]]],
  ["W0","Waterline Heath","wilderness",-1,-2,[["South fork","cairn"],["Shelter rail","rail"],["Pump gate","gate"]]],
  ["D1","Buried Pump","dungeon",0,-2,[["Intake gallery","grate"],["Service ring","pipe"],["Keeper chamber","pump"],["Inspection stair","stair"]]],
  ["R1","Mill Verge","wilderness",-1,-1,[["Gate rise","gate"],["Mill embankment","ridge"]]],
  ["C0","Kilnreach","city",0,0,[["Kiln street","kiln"],["Packing yard","crates"],["Kiln League","ring"],["Public cistern","cistern"]]],
  ["W1","White Road","wilderness",-2,0,[["Chalk turn","ridge"],["Carrier layby","shelter"],["East fork","cairn"]]],
  ["W2","Gauge Cut","wilderness",-3,0,[["Gauge posts","gauge"],["Bike racks","rack"],["Return stair","stair"]]],
  ["E0","Measure Gate","city",-4,0,[["Checking hall","hall"],["Public counter","counter"],["Worker turnstile","gate"]]],
  ["E1","Return Works","dungeon",-4,-1,[["Sorting bay","crates"],["Test floor","bench"],["Counterflow chamber","pump"],["Release gallery","gallery"]]],
  ["E2","Outbound Court","city",-5,-1,[["Loading court","crates"],["Empire League","ring"],["Outbound overlook","ridge"]]],
  ["EA","Freight Office","city",-4,1,[["Dispatch counter","counter"],["Waybill gallery","archive"]]],
  ["EB","Reject House","city",-5,0,[["Inspection bench","bench"],["Reject cage","grate"]]],
  ["C1","Reedmouth","city",-3.55,0.6,[["Landing street","bridge"],["Resin yard","crates"],["Reed League","ring"],["Meeting quay","quay"]]],
  ["R2","Old Service Road","wilderness",-1,1,[["Outer viaduct","bridge"],["Service curve","ridge"]]],
  ["W3","Threeway Cairn","wilderness",-1,2,[["Road marker","cairn"],["Flood stair","stair"],["Carrier shelter","shelter"]]],
  ["D2","Flood Archive","dungeon",0,2,[["Reading landing","archive"],["Drowned record room","archive"],["Valve choir","pipe"],["Witness platform","dais"]]],
  ["R3","Upper Towpath","wilderness",-2,2,[["Towpath gate","gate"],["High bend","ridge"]]],
  ["C2","Highfold","city",-3,3,[["Fold stair","stair"],["Salvage terrace","salvage"],["High League","ring"],["Reservoir barrier","gate"]]],
  ["W4","Overweir","wilderness",-4,2,[["Spill ridge","ridge"],["Upper bike park","rack"]]],
  ["D3","Old Reservoir","dungeon",-4,3,[["Gauge stair","gauge"],["Settling beds","cistern"],["Dry control house","pump"]]],
  ["W5","Crane Shelf","wilderness",-5,2,[["Crane stand","gantry"],["Bike alcove","rack"],["Drain approach","grate"]]],
  ["D4","Quiet Station","dungeon",-6,2,[["Signal room","gauge"],["Three feed galleries","pipe"],["Station hall","hall"]]],
  ["D5","Last Spill","dungeon",-6,1,[["Intake bridge","bridge"],["Regulator floor","pump"],["Dry exit","gate"]]],
  ["R4","Sluice Road","wilderness",-5,3,[["Freed sluice","channel"],["Shelf road","ridge"]]],
  ["K1","Dripcut","wilderness",-2,1,[["Kiln mouth","cave"],["Drip gallery","cave"],["Reed mouth","quay"]]],
  ["K2","Splitback","wilderness",-2.5,1.6,[["Reed mouth","cave"],["Split gallery","ridge"],["High mouth","cave"]]],
  ["K3","Deep Bore","wilderness",-1.6,1.65,[["Kiln mouth","cave"],["Compression hall","pipe"],["Still pocket","cave"],["High mouth","cave"]]],
  ["O1","Scrap Cellar","dungeon",0,1,[["Collapsed stair","stair"],["Sorting pit","salvage"],["Old test bench","bench"]]],
  ["O2","Old Tollhouse","dungeon",-3.55,1.4,[["Toll floor","counter"],["Flooded vault","cistern"],["Roof walk","ridge"]]],
  ["PORT_C0","Kilnreach Road Apron","wilderness",-1,0,[["Kilnreach Road Apron","rack"]]],
  ["PORT_C1","Reedmouth Cargo Bank","wilderness",-3,1,[["Reedmouth Cargo Bank","rack"]]],
  ["PORT_C2","Highfold Lower Rack","wilderness",-3,2,[["Highfold Lower Rack","rack"]]]
].map(([id,name,context,column,row,spaces])=>({id,name,context,column,row,spaces}));

export const hollowSoulLinks=[
  ["A0","A1"],["A1","A2"],["A1","A3"],["B0","B1"],["B1","B2"],["B1","B3"],
  ["A2","W0"],["B2","W0"],["D1","W0"],["R1","W0"],["PORT_C0","R1"],["PORT_C0","W1"],
  ["W1","W2"],["PORT_C1","W1"],["E0","W2"],["E0","EA"],["E0","EB"],["E0","E1"],
  ["E1","E2"],["E0","E2"],["PORT_C0","R2"],["R2","W3"],["D2","W3"],["R3","W3"],
  ["PORT_C2","R3"],["PORT_C2","W4"],["D3","W4"],["W4","W5"],["D4","W5"],["D4","D5"],
  ["D5","W5"],["R4","W5"],["PORT_C2","R4"],["K1","PORT_C0"],["K1","PORT_C1"],["K2","PORT_C1"],
  ["K2","PORT_C2"],["K3","PORT_C0"],["K3","PORT_C2"],["C0","O1"],["C1","O2"],["C0","PORT_C0"],
  ["C1","PORT_C1"],["C2","PORT_C2"]
];

// District fixtures dress the outdoor spaces independently of the cabinet design
// walker, whose persisted positions and traversable layout use the original styles.
const districtStyles={
  A1:{"2":"ledger"},
  A2:{"1":"sluice"},
  B0:{"1":"bed"},
  B1:{"0":"weigh","2":"ledger"},
  B2:{"1":"cisternRail"},
  B3:{"0":"intake"},
  W0:{"2":"sluice"},
  D1:{"0":"intake"},
  R1:{"0":"sluice"},
  C0:{"0":"stacks"},
  W1:{"0":"chalk"},
  E1:{"1":"receiver","2":"valve"},
  EA:{"0":"ledger"},
  EB:{"1":"cage"},
  C1:{"0":"quaySteps","1":"reed"},
  D2:{"1":"flood","2":"valve"},
  R3:{"0":"sluice"},
  C2:{"1":"terraceDoor"},
  D3:{"1":"settling"},
  W5:{"0":"crane"},
  D4:{"0":"mast","1":"feedBank"},
  D5:{"1":"valve"},
  R4:{"0":"sluice"},
  K1:{"1":"reed","2":"cave"},
  K2:{"1":"fracture"},
  K3:{"0":"bore","2":"shelter","3":"bore"},
  O1:{"0":"fracture"},
  O2:{"1":"flood","2":"roof"}
};
export const hollowSoulDistrictLocations=hollowSoulLocations.map(site=>({...site,
  spaces:site.spaces.map(([name,style],index)=>[name,districtStyles[site.id]?.[index]??style])
}));
