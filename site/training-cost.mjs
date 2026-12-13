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
    assumption: 'This additional course assumes 12.5 hours solo. For supervised pilot-in-command duties, move those hours to instructor time. Ground includes 18 classroom and 15.5 briefing hours. Qualifying aircraft may cost more. Add separate time building as needed.',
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
