import { format, isValid, parseISO } from "date-fns";

export const DISPLAY_DATE = "MM/dd/yyyy";
export const FILE_DATE = "yyyyMMdd";
export const ISO_DATE = "yyyy-MM-dd";

/**
 * Converts an API date value to a Date the way moment(value) did: ISO 8601 strings without an
 * offset are local time, strings with `Z` or an offset are absolute, and other strings fall back
 * to the Date constructor. Returns null for null, undefined, empty and invalid values.
 */
export function toDate(value) {
  if (value === null || value === undefined || value === "") return null;
  let date;
  if (value instanceof Date || typeof value === "number") {
    date = new Date(value);
  } else if (typeof value === "string") {
    date = parseISO(value);
    if (!isValid(date)) date = new Date(value);
  } else {
    return null;
  }
  return isValid(date) ? date : null;
}

/** Formats a date value in local time with a date-fns pattern. Returns "" for missing or invalid dates. */
export function formatDate(value, pattern = DISPLAY_DATE) {
  const date = toDate(value);
  return date ? format(date, pattern) : "";
}
