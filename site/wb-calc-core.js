/* ══════════════════════════════════════════════════════════════
   WB-CALC-CORE — shared pure math for the Weight & Balance Calculator.

   Content Quality & Organic Growth Initiative, §19 (W&B public
   demonstration): the directive explicitly asks to "reuse the verified
   calculation engine where practical" and "avoid duplicating
   calculation logic unnecessarily." This file is that one engine --
   loaded by both the full, authenticated member-portal calculator
   (portal.html -> portal-stable.js) and the public, no-login demo
   (weight-balance.html), so the underlying formulas can never drift
   between the two. Every formula here is the one already verified in
   docs/content-quality-organic-growth/CORRECTION_REGISTER.md (WB-01/
   WB-03): Moment = Weight x Arm, CG = Total Moment / Total Weight,
   Pressure Altitude = 1000*(29.92-Altimeter)+FieldElevation, Density
   Altitude = PressureAltitude + 120*(OAT - ISA temp AT that pressure
   altitude), Va at Weight = Va at Max Gross x sqrt(Weight/Max Gross).

   Pure functions only -- no DOM access, no globals besides the one
   export below -- so this file works unchanged in a browser <script>
   tag and under Node/vitest (UMD-style export at the bottom).
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  function moment(weight, arm) {
    return weight * arm;
  }

  function arm(totalMoment, totalWeight) {
    return totalWeight ? totalMoment / totalWeight : 0;
  }

  function pressureAltitude(altimeterInHg, fieldElevFt) {
    return 1000 * (29.92 - altimeterInHg) + fieldElevFt;
  }

  // ISA standard temperature drops ~2 C per 1,000 ft of pressure
  // altitude -- NOT a flat 15 C everywhere (that's only the ISA value
  // at sea level). See WB-01 in the correction register.
  function isaTempAtPressureAltitude(pressureAltFt) {
    return 15 - 2 * (pressureAltFt / 1000);
  }

  function densityAltitude(pressureAltFt, oatC) {
    return pressureAltFt + 120 * (oatC - isaTempAtPressureAltitude(pressureAltFt));
  }

  function vaAtWeight(vaAtMaxGross, weight, maxGrossWeight) {
    return (maxGrossWeight > 0 && weight > 0) ? vaAtMaxGross * Math.sqrt(weight / maxGrossWeight) : 0;
  }

  var WBCalcCore = {
    moment: moment,
    arm: arm,
    pressureAltitude: pressureAltitude,
    isaTempAtPressureAltitude: isaTempAtPressureAltitude,
    densityAltitude: densityAltitude,
    vaAtWeight: vaAtWeight,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = WBCalcCore;
  } else {
    root.WBCalcCore = WBCalcCore;
  }
})(typeof window !== 'undefined' ? window : this);
