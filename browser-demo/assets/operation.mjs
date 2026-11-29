export function operate(action, values, store) {
  if (action === "Calculate") {
    const a = Number(values[0]);
    if (!values[0].trim() || !Number.isSafeInteger(a) || a <= 0) return "Invalid counts";
    const b = Number(values[1]);
    if (!values[1].trim() || !Number.isSafeInteger(b) || b <= 0) return "Invalid counts";
    values = [String(a), String(b)];
  }

  if (action === 'Calculate') {
    const seedlings = parseInt(values[0], 10);
    const cellsPerTray = parseInt(values[1], 10);
    if (isNaN(seedlings) || isNaN(cellsPerTray) || seedlings <= 0 || cellsPerTray <= 0) {
      return 'Invalid counts';
    }
    const trays = Math.ceil(seedlings / cellsPerTray);
    return String(trays);
  } else {
    return 'Invalid action';
  }
}
