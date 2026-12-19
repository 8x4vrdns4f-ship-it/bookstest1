import { describe, it, expect } from 'vitest';
import { clientVisits, type ClientBooking } from '@/lib/clientVisits';
const booking = (date: string, status = 'confirmed', email: string | null = 'ADA@EXAMPLE.COM', name = 'Ada'): ClientBooking => ({ client_email: email, client_name: name, booking_date: date, status, service: 'Cut' });
describe('client visits', () => {
  it('matches email case-insensitively, counts through today excluding cancelled/declined, and finds the nearest next visit', () => {
    const result = clientVisits({ name: 'Changed name', email: 'ada@example.com' }, [booking('2026-12-19'), booking('2026-11-12'), booking('2026-12-01', 'cancelled'), booking('2026-12-02', 'declined'), booking('2026-12-25'), booking('2026-12-21'), booking('2026-12-03', 'confirmed', 'other@example.com')], '2026-12-19');
    expect(result).toMatchObject({ visits: 2, last: '2026-12-19', next: '2026-12-21' });
    expect(result.history.map(b => b.booking_date)).toEqual(['2026-12-25', '2026-12-21', '2026-12-19', '2026-12-02', '2026-12-01', '2026-11-12']);
  });
  it('falls back to exact name only when the client has no email', () => {
    const rows = [booking('2026-11-12', 'completed', null), booking('2026-11-13', 'confirmed', null, 'ada')];
    expect(clientVisits({ name: 'Ada', email: null }, rows, '2026-12-19').visits).toBe(1);
    expect(clientVisits({ name: 'Ada', email: 'new@example.com' }, rows, '2026-12-19').visits).toBe(0);
  });
});
