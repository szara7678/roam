// No map identifiers, planned path, teacher action, simulation clock or future observations.
export function observation(s) {
  const a = Math.atan2(s.pos.x-s.goal.x, s.pos.z-s.goal.z) - s.pos.yaw;
  const dist = Math.hypot(s.pos.x-s.goal.x,s.pos.z-s.goal.z);
  const sector = (center, span) => {
    let d = 6;
    for(let j=-span;j<=span;j++) d=Math.min(d,s.scan[(120+center+j)%120]);
    return d/6;
  };
  return Float32Array.of(Math.atan2(Math.sin(a),Math.cos(a))/Math.PI, Math.min(1,dist/3),
    s.v/2,s.w/1.1,sector(0,5), ...Array.from({length:24},(_,k)=>sector(5*k,2)));
}
