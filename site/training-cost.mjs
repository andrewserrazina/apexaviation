// Proposed Austin wet rental and in-person instruction, in USD per hour.
export const rental = 185;
export const instruction = 70;

// Hours from supabase/migrations/*_syllabus_structure.sql, including briefings.
export const courses = {
  private: {
    name: 'Private pilot', dual: 51, rentalOnly: 10.5, ground: 38.25,
    section: '61.109', paragraph: 'a',
    minimum: '40 flight hours including 20 of instruction and 10 solo.',
    assumption: 'We budget the full mixed dual/solo lesson (F13) with an instructor. Adjust the split with your instructor.',
  },
  instrument: {
    name: 'Instrument rating', dual: 49, rentalOnly: 0, ground: 28,
    section: '61.65', paragraph: 'd',
    minimum: '50 hours of cross-country time as pilot in command (10 in airplanes) and 40 hours of actual or simulated instrument time including 15 with an instrument airplane instructor.',
    assumption: 'Flight hours can include time outside instrument conditions. Add any separate cross-country time building only once. Rental alone does not cover a safety pilot.',
  },
  commercial: {
    name: 'Commercial pilot', dual: 55, rentalOnly: 12.5, ground: 33.5,
    section: '61.129', paragraph: 'a',
    minimum: '250 total flight hours including prior experience, with 100 as pilot in command, 20 of specified training and 10 solo or performing pilot-in-command duties with an instructor aboard.',
    assumption: 'This additional course assumes 12.5 hours solo. For supervised pilot-in-command duties, move those hours to instructor time. Ground assumes 18 classroom and 15.5 briefing hours. Ten dual hours (C18–C21) need separate specialty pricing. Add separate time building as needed.',
  },
};

export function estimate({ dual, rentalOnly, ground }) {
  if (![dual, rentalOnly, ground].every(hours =>
    Number.isFinite(hours) && hours >= 0 && hours <= 1000 &&
    Number(hours.toFixed(2)) === hours)) return null;

  const aircraft = Math.round((dual + rentalOnly) * rental * 100);
  const flightInstruction = Math.round(dual * instruction * 100);
  const groundInstruction = Math.round(ground * instruction * 100);
  return { aircraft, flightInstruction, groundInstruction,
    total: aircraft + flightInstruction + groundInstruction };
}

// [label, selected Part 61 threshold]. These categories can overlap.
export const requirements = {
  private: {
    total: ['Total flight', 40], priorDual: ['Qualifying dual', 20], solo: ['Qualifying solo', 10],
  },
  instrument: {
    instrument: ['Qualifying instrument', 40], cfii: ['Instrument with CFII', 15],
    xc: ['Cross-country PIC', 50],
  },
  commercial: {
    total: ['Total flight', 250], pic: ['Qualifying PIC', 100],
    xc: ['Cross-country PIC', 50], instrument: ['Applicable instrument training', 10],
    specialty: ['Complex, turbine or TAA training', 10],
  },
};

export const illustrations = {
  private: {
    prior: { total: 0, priorDual: 0, solo: 0 },
    dual: 30, rentalOnly: 10,
    note: 'Starting from zero, this example assigns 30 hours dual and 10 solo. The 10 dual hours above the 20-hour floor are a planning choice. Specific night, instrument, cross-country, solo and test preparation requirements still apply.',
  },
  instrument: {
    prior: { instrument: 0, cfii: 0, xc: 50 },
    dual: 40, rentalOnly: 0,
    note: 'Assumes a private pilot with all 50 qualifying PIC cross-country hours, including 10 in airplanes, and no instrument credit. All 40 hours here assume qualifying instrument time with a CFII. Actual flights may take longer.',
  },
  commercial: {
    prior: { total: 220, pic: 90, xc: 40, instrument: 0, specialty: 0 },
    dual: 20, rentalOnly: 10,
    note: 'Assumes 220 prior airplane hours, 90 PIC including 40 cross-country, no applicable instrument or specialty credit. Plan 10 instrument dual, 10 specialty dual and 10 solo. At least 10 new hours must qualify as PIC cross-country. Review required routes, night flying and test preparation separately.',
  },
};

export const allowances = {
  knowledge: 'Knowledge test', examiner: 'Practical test / examiner',
  medical: 'Medical exam, if needed', equipment: 'Headset and equipment',
  materials: 'Ground school materials', checkride: 'Checkride aircraft rental',
  specialFee: 'Specialty aircraft training',
};

export function preset(program, scenario) {
  const course = courses[program];
  const example = illustrations[program];
  const faa = scenario === 'faa';
  const prior = Object.fromEntries(Object.keys(requirements[program]).map(key => [key, 0]));
  return {
    prior: faa ? { ...example.prior } : prior,
    dual: faa ? example.dual : course.dual,
    rentalOnly: faa ? example.rentalOnly : course.rentalOnly,
    ground: faa ? 0 : course.ground,
    specialHours: program === 'commercial' ? 10 : 0,
    plannedInstrument: program === 'instrument' && faa ? 40 : 0,
    plannedXC: 0, reserve: 0, weekly: 0,
    expenses: Object.fromEntries(Object.keys(allowances).map(key => [key, 0])),
  };
}

const valid = (value, max) => Number.isFinite(value) && value >= 0 &&
  value <= max && Number(value.toFixed(2)) === value;
const rounded = value => Number(value.toFixed(2));

export function experienceGaps(program, prior) {
  const rules = requirements[program];
  if (!Object.keys(rules).every(key => valid(prior[key], 50000))) return null;
  if (program === 'private' && rounded(prior.priorDual + prior.solo) > prior.total) return null;
  if (program === 'instrument' && prior.cfii > prior.instrument) return null;
  if (program === 'commercial' && (prior.xc > prior.pic ||
    Math.max(prior.pic, prior.instrument, prior.specialty) > prior.total)) return null;
  return Object.fromEntries(Object.entries(rules).map(([key, [, target]]) =>
    [key, Math.max(0, rounded(target - prior[key]))]));
}

export function budget(program, plan) {
  const { dual, rentalOnly, specialHours, expenses, reserve, weekly, plannedInstrument, plannedXC } = plan;
  const gaps = experienceGaps(program, plan.prior);
  if (!valid(dual, 1000) || !valid(rentalOnly, 1000)) return null;
  const hours = rounded(dual + rentalOnly);
  if (!gaps || !valid(specialHours, dual) ||
      (program !== 'commercial' && specialHours !== 0) ||
      !valid(reserve, 100) || !valid(weekly, 100) ||
      !valid(plannedInstrument, hours) || !valid(plannedXC, hours) ||
      !Object.keys(allowances).every(key => valid(expenses[key], 100000))) return null;

  // Remove specialty dual from both wet rental and flight instruction.
  const apex = estimate({ ...plan, dual: rounded(dual - specialHours) });
  if (!apex) return null;
  const external = Object.keys(allowances).reduce((sum, key) => sum + Math.round(expenses[key] * 100), 0);
  const contingency = Math.round(apex.total * Math.round(reserve * 100) / 10000);
  const total = apex.total + contingency + external;
  const weeks = weekly && hours ? Math.ceil(Math.round(hours * 100) / Math.round(weekly * 100)) : 0;
  return { gaps, hours, apex, external, contingency, total, weeks,
    average: weeks ? Math.round(total / weeks) : 0 };
}
