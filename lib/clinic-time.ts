const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Colombo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function colomboNow() {
  const parts = Object.fromEntries(
    clock.formatToParts(new Date()).map(({ type, value }) => [type, value])
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
  };
}

export function isClinicDateOpen(
  date: string,
  endTime: string | null | undefined,
  now: ReturnType<typeof colomboNow>
) {
  return date > now.date || (date === now.date && (!endTime || now.time < endTime));
}

export function clinicDayOfWeek(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}
