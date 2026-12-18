/**
 * Date of birth checks, matching the backend's src/util/age.js. Dates are DD/MM/YYYY.
 * The minimum age comes from admin Settings (useRemoteConfig().rules.minUserAge, 18+).
 */

export type Ymd = { y: number; m: number; d: number };

/** "31/12/2000" -> { y, m (0-11), d }, or null when it is not a real date. */
export function parseDob(value: string): Ymd | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value || "").trim());
  if (!match) return null;
  const d = Number(match[1]);
  const m = Number(match[2]) - 1;
  const y = Number(match[3]);
  const check = new Date(y, m, d);
  if (check.getFullYear() !== y || check.getMonth() !== m || check.getDate() !== d) return null;
  return { y, m, d };
}

/** Whole years from the date of birth to `today` (the phone's own calendar day). */
export function ageOn(dob: Ymd, today: Date = new Date()): number {
  let age = today.getFullYear() - dob.y;
  if (today.getMonth() < dob.m || (today.getMonth() === dob.m && today.getDate() < dob.d)) age -= 1;
  return age;
}

/** The latest date of birth that is old enough: today, `minAge` years ago. */
export function latestDobFor(minAge: number, today: Date = new Date()): Date {
  const latest = new Date(today.getFullYear() - minAge, today.getMonth(), today.getDate());
  // 29 Feb on a non-leap year rolls to 1 Mar; step back to 28 Feb.
  if (latest.getMonth() !== today.getMonth()) latest.setDate(0);
  return latest;
}

/** null when the date of birth is acceptable, else the message to show. */
export function dobProblem(value: string, minAge: number, today: Date = new Date()): string | null {
  const dob = parseDob(value);
  if (!dob) return "Please enter your date of birth as DD/MM/YYYY.";
  const age = ageOn(dob, today);
  if (age < 0 || age > 120 || dob.y < 1900) return "Please enter a real date of birth.";
  if (age < minAge) return `You must be ${minAge} or older to use Gully Fame.`;
  return null;
}
