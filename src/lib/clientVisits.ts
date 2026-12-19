export type ClientBooking = {
  client_email: string | null; client_name: string; booking_date: string;
  booking_time?: string; status: string; service: string;
};
export function clientVisits(client: { email: string | null; name: string }, bookings: ClientBooking[], today: string) {
  const history = bookings.filter(b => client.email
    ? b.client_email?.toLowerCase() === client.email.toLowerCase()
    : b.client_name === client.name).sort((a, b) =>
      `${b.booking_date} ${b.booking_time || ''}`.localeCompare(`${a.booking_date} ${a.booking_time || ''}`));
  const active = history.filter(b => !['cancelled', 'declined'].includes(b.status));
  const visits = active.filter(b => b.booking_date <= today);
  const next = active.filter(b => b.booking_date > today).at(-1)?.booking_date;
  return { history, visits: visits.length, last: visits[0]?.booking_date, next };
}
