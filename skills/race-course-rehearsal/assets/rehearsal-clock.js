// Inline in a classic script before the player. All distances are absolute course metres.
// Keep camera, playback and pacer geometry out of the timing state.
function createRehearsalClock({endM, startM = 0, target = 390, pace = target, splitM = 500}) {
  function positive(n) {
    if (!Number.isFinite(n) || n <= 0) throw new RangeError("Expected a positive number");
    return n;
  }
  [endM, splitM, pace, target].forEach(positive);
  let s, base, elapsed, prevM, prevTime, nextM, splits;
  function seek(m) {
    if (!Number.isFinite(m) || m > endM) throw new RangeError("Invalid start distance");
    s = m;
    base = prevM = Math.max(0, s);
    elapsed = prevTime = 0;
    splits = [];
    nextM = Math.min(endM, (Math.floor(base / splitM) + 1) * splitM);
    if (base < endM && nextM <= base) throw new RangeError("Invalid split interval");
  }
  function advance(seconds, rate = 1) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError("Invalid elapsed time");
    const old = Math.max(s, 0);
    const dest = s + seconds * positive(rate) * 1000 / pace;
    s = endM - dest < 1e-7 ? endM : dest;
    const now = Math.max(s, 0);
    // Interpolate each crossing, even if one frame spans several split markers.
    while (nextM > old && nextM <= now + 1e-8) {
      const cross = elapsed + (nextM - old) * pace / 1000;
      const distance = nextM - prevM;
      splits.push({m:nextM, distance, secs:cross-prevTime, cross, partial:distance<splitM});
      prevM = nextM;
      prevTime = cross;
      if (nextM === endM) break;
      nextM = Math.min(endM, nextM + splitM);
      if (nextM <= prevM) throw new RangeError("Invalid split interval");
    }
    elapsed += (now - old) * pace / 1000;
    return s;
  }
  function status() {
    const distance = Math.max(s, 0) - base;
    return {s, base, distance, elapsed, pace, target, done:s===endM,
            gap:elapsed-distance*target/1000,
            average:distance>0 ? elapsed*1000/distance : null};
  }
  function report() {
    return splits.map(r => ({...r, avg:r.secs*1000/r.distance,
                             gap:r.cross-(r.m-base)*target/1000}));
  }
  seek(startM);
  return {seek, advance, status, report,
          setTarget(value) { target = positive(value); },
          setPace(value) { pace = positive(value); },
          matchTarget() { pace = target; }};
}
if (typeof module !== "undefined" && module.exports) module.exports = createRehearsalClock;
