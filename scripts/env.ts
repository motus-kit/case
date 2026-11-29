// Fixed inputs for every child process, so output is the same on every machine.
export const env = {
  ...process.env,
  TZ: "UTC",
  LC_ALL: "C",
  COLUMNS: "120",
  NO_COLOR: "1",
  FORCE_COLOR: "0",
};
