import { inspect } from "util";
import { createLogger as createWinstonLogger, format, transports } from "winston";
import pick from "lodash/pick.js";
import isEmpty from "lodash/isEmpty.js";

export function formatObject(object) {
  if (object instanceof Error) {
    const errorObject = pick(object, ["code", "message", "stack", "stdout", "stderr"]);
    return formatObject(errorObject);
  } else if (typeof object === "string" || typeof object === "number") {
    return String(object);
  } else if (object === null || object === undefined || isEmpty(object)) {
    return "";
  } else {
    return inspect(object, { depth: null, compact: true, breakLength: Infinity });
  }
}

export function createLogger(name, level = "info") {
  // FireLens forwards stdout. Keep injected trace metadata and omit raw driver
  // properties (SQL, connection details) from errors.
  return createWinstonLogger({
    level,
    format: format.combine(
      format((info) => {
        if (info instanceof Error) {
          const { level, message, code, stack, dd } = info;
          return { level, message, code, stack, dd, [Symbol.for("level")]: level };
        }
        if (info.message instanceof Error) info.message = formatObject(info.message);
        return info;
      })(),
      format.timestamp(),
      format.label({ label: name }),
      format.json(),
    ),
    transports: [new transports.Console()],
    exitOnError: false,
  });
}
