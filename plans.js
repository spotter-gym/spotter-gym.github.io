/* Početni planovi po broju dana u tjednu. 3 dana = originalni TEMPLATE iz data.js */
const PLANS = {
  2: [
    {name: 'Ponedjeljak', sub: 'Cijelo tijelo A', items: [
      {ex: 'squat', rest: 150, rmin: 6, rmax: 10, sets: 3, warm: true},
      {ex: 'bench_bb', rest: 150, rmin: 6, rmax: 10, sets: 3, warm: true},
      {ex: 'row_cable', rest: 120, rmin: 8, rmax: 12, sets: 3, warm: true},
      {ex: 'ohp_db', g: 'A', rest: 90, rmin: 8, rmax: 12, sets: 3},
      {ex: 'leg_curl', g: 'A', fail: true, rest: 90, rmin: 10, rmax: 15, sets: 3},
      {ex: 'curl_db', g: 'B', fail: true, rest: 75, rmin: 8, rmax: 12, sets: 2},
      {ex: 'pushdown', g: 'B', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 2},
      {ex: 'plank', rest: 60, rmin: 30, rmax: 60, sets: 2}
    ]},
    {name: 'Četvrtak', sub: 'Cijelo tijelo B', items: [
      {ex: 'rdl', rest: 150, rmin: 8, rmax: 10, sets: 3, warm: true},
      {ex: 'lat_pd', rest: 120, rmin: 6, rmax: 10, sets: 3, warm: true},
      {ex: 'incline_db', rest: 120, rmin: 8, rmax: 12, sets: 3, warm: true},
      {ex: 'leg_press', rest: 120, rmin: 8, rmax: 12, sets: 3},
      {ex: 'lat_raise', g: 'A', fail: true, rest: 75, rmin: 12, rmax: 20, sets: 3},
      {ex: 'rev_fly', g: 'A', fail: true, rest: 75, rmin: 12, rmax: 15, sets: 2},
      {ex: 'hammer', g: 'B', fail: true, rest: 75, rmin: 10, rmax: 12, sets: 2},
      {ex: 'cable_crunch', g: 'B', fail: true, rest: 60, rmin: 10, rmax: 15, sets: 2}
    ]}
  ],
  4: [
    {name: 'Ponedjeljak', sub: 'Gornji dio A · Prsa · Leđa', items: [
      {ex: 'bench_bb', rest: 150, rmin: 6, rmax: 10, sets: 4, warm: true},
      {ex: 'row_bb', rest: 150, rmin: 6, rmax: 10, sets: 3, warm: true},
      {ex: 'incline_db', g: 'A', rest: 105, rmin: 8, rmax: 12, sets: 3},
      {ex: 'lat_pd', g: 'A', rest: 105, rmin: 8, rmax: 12, sets: 3},
      {ex: 'lat_raise', g: 'B', fail: true, rest: 75, rmin: 12, rmax: 20, sets: 3},
      {ex: 'curl_db', g: 'B', fail: true, rest: 75, rmin: 8, rmax: 12, sets: 3},
      {ex: 'pushdown', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 3}
    ]},
    {name: 'Utorak', sub: 'Donji dio A · Noge · Trbuh', items: [
      {ex: 'squat', rest: 180, rmin: 6, rmax: 10, sets: 4, warm: true},
      {ex: 'rdl', rest: 150, rmin: 8, rmax: 10, sets: 3, warm: true},
      {ex: 'leg_ext', g: 'A', fail: true, rest: 90, rmin: 10, rmax: 15, sets: 3},
      {ex: 'leg_curl', g: 'A', fail: true, rest: 90, rmin: 10, rmax: 15, sets: 3},
      {ex: 'calf_stand', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 3},
      {ex: 'hlr', fail: true, rest: 60, rmin: 8, rmax: 15, sets: 3}
    ]},
    {name: 'Četvrtak', sub: 'Gornji dio B · Ramena · Ruke', items: [
      {ex: 'ohp_db', rest: 120, rmin: 8, rmax: 12, sets: 3, warm: true},
      {ex: 'pullup', rest: 120, rmin: 6, rmax: 10, sets: 3, warm: true},
      {ex: 'chest_press_m', g: 'A', rest: 105, rmin: 8, rmax: 12, sets: 3},
      {ex: 'row_cable', g: 'A', rest: 105, rmin: 8, rmax: 12, sets: 3},
      {ex: 'rev_fly', g: 'B', fail: true, rest: 75, rmin: 12, rmax: 15, sets: 3},
      {ex: 'hammer', g: 'B', fail: true, rest: 75, rmin: 10, rmax: 12, sets: 3},
      {ex: 'oh_ext', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 3}
    ]},
    {name: 'Petak', sub: 'Donji dio B · Stražnja loža · Gluteus', items: [
      {ex: 'deadlift', rest: 180, rmin: 4, rmax: 8, sets: 3, warm: true},
      {ex: 'leg_press', rest: 150, rmin: 8, rmax: 12, sets: 3, warm: true},
      {ex: 'lunge', g: 'A', rest: 90, rmin: 8, rmax: 12, sets: 3},
      {ex: 'hip_thrust', g: 'A', rest: 90, rmin: 8, rmax: 12, sets: 3},
      {ex: 'calf_press', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 3},
      {ex: 'cable_crunch', fail: true, rest: 60, rmin: 10, rmax: 15, sets: 3}
    ]}
  ],
  5: [
    {name: 'Ponedjeljak', sub: 'Push · Prsa · Ramena · Triceps', items: [
      {ex: 'bench_bb', rest: 150, rmin: 6, rmax: 10, sets: 4, warm: true},
      {ex: 'ohp_db', rest: 120, rmin: 8, rmax: 12, sets: 3, warm: true},
      {ex: 'incline_db', g: 'A', rest: 105, rmin: 8, rmax: 12, sets: 3},
      {ex: 'lat_raise', g: 'A', fail: true, rest: 75, rmin: 12, rmax: 20, sets: 3},
      {ex: 'pushdown', g: 'B', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 3},
      {ex: 'oh_ext', g: 'B', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 2}
    ]},
    {name: 'Utorak', sub: 'Pull · Leđa · Biceps', items: [
      {ex: 'lat_pd', rest: 150, rmin: 6, rmax: 10, sets: 4, warm: true},
      {ex: 'row_bb', rest: 150, rmin: 6, rmax: 10, sets: 3, warm: true},
      {ex: 'row_db1', g: 'A', rest: 105, rmin: 8, rmax: 12, sets: 3},
      {ex: 'face_pull', g: 'A', fail: true, rest: 75, rmin: 12, rmax: 15, sets: 3},
      {ex: 'curl_db', g: 'B', fail: true, rest: 75, rmin: 8, rmax: 12, sets: 3},
      {ex: 'hammer', g: 'B', fail: true, rest: 75, rmin: 10, rmax: 12, sets: 2}
    ]},
    {name: 'Srijeda', sub: 'Noge · Trbuh', items: [
      {ex: 'squat', rest: 180, rmin: 6, rmax: 10, sets: 4, warm: true},
      {ex: 'rdl', rest: 150, rmin: 8, rmax: 10, sets: 3, warm: true},
      {ex: 'leg_press', g: 'A', rest: 105, rmin: 10, rmax: 15, sets: 3},
      {ex: 'leg_curl', g: 'A', fail: true, rest: 90, rmin: 10, rmax: 15, sets: 3},
      {ex: 'calf_stand', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 3},
      {ex: 'hlr', fail: true, rest: 60, rmin: 8, rmax: 15, sets: 3}
    ]},
    {name: 'Četvrtak', sub: 'Gornji dio · Snaga i volumen', items: [
      {ex: 'incline_bb', rest: 150, rmin: 6, rmax: 10, sets: 3, warm: true},
      {ex: 'pullup', rest: 120, rmin: 6, rmax: 10, sets: 3, warm: true},
      {ex: 'cable_fly', g: 'A', fail: true, rest: 90, rmin: 10, rmax: 15, sets: 3},
      {ex: 'row_cable', g: 'A', rest: 90, rmin: 8, rmax: 12, sets: 3},
      {ex: 'rev_fly', g: 'B', fail: true, rest: 75, rmin: 12, rmax: 15, sets: 3},
      {ex: 'preacher', g: 'B', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 2},
      {ex: 'skull', fail: true, rest: 75, rmin: 8, rmax: 12, sets: 2}
    ]},
    {name: 'Petak', sub: 'Donji dio · Stražnja loža · Gluteus', items: [
      {ex: 'deadlift', rest: 180, rmin: 4, rmax: 8, sets: 3, warm: true},
      {ex: 'hip_thrust', rest: 120, rmin: 8, rmax: 12, sets: 3, warm: true},
      {ex: 'lunge', g: 'A', rest: 90, rmin: 8, rmax: 12, sets: 3},
      {ex: 'leg_ext', g: 'A', fail: true, rest: 90, rmin: 10, rmax: 15, sets: 3},
      {ex: 'calf_press', fail: true, rest: 75, rmin: 10, rmax: 15, sets: 3},
      {ex: 'cable_crunch', fail: true, rest: 60, rmin: 10, rmax: 15, sets: 3}
    ]}
  ]
};

/* Prilagodba plana prema iskustvu i cilju */
function buildPlan(days, exp, goal) {
  const base = days === 3 || !PLANS[days] ? TEMPLATE : PLANS[days];
  const plan = JSON.parse(JSON.stringify(base));
  plan.forEach(d => {
    if (exp === 'beg') d.items = d.items.filter(i => !i.opt);
    let main = 0;
    d.items.forEach(i => {
      if (exp === 'beg') { i.sets = Math.min(i.sets, 3); delete i.fail; }
      if (goal === 'str' && i.warm && main < 2) { main++; i.rmin = 4; i.rmax = 6; i.rest = Math.max(i.rest, 180); }
      if (goal === 'cut' && !i.warm) i.rest = Math.max(45, Math.round(i.rest * 0.75 / 15) * 15);
      if (goal === 'fit' && !i.warm) { i.rmin = Math.max(i.rmin, 12); i.rmax = Math.max(i.rmax, 15); i.rest = Math.max(45, Math.round(i.rest * 0.75 / 15) * 15); }
    });
  });
  return plan;
}
