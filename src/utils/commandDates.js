export function commandDates({ from, to } = {}) {
  function local(value) {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return null;
    const date = new Date(value + 'T00:00:00');
    return date.getDate() === Number(value.slice(-2)) ? date : null;
  }
  const start = local(from),
    end = local(to);
  return start && end && start <= end ? { start, end } : null;
}
