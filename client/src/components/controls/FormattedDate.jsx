import React from "react";
import { DISPLAY_DATE, ISO_DATE, formatDate } from "../../services/date";

/** Renders a date value as `<time>`, replacing react-moment's `<Moment format="…">`. */
export default function FormattedDate({ value, pattern = DISPLAY_DATE }) {
  return <time dateTime={formatDate(value, ISO_DATE) || undefined}>{formatDate(value, pattern)}</time>;
}
