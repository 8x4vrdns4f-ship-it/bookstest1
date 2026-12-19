import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import ClientList from '@/components/dashboard/ClientList';
const mocks = vi.hoisted(() => ({ from: vi.fn(), remove: vi.fn(), toast: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/components/dashboard/ImportClientsDialog', () => ({ default: () => null }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function setup(error: unknown = null) {
  mocks.from.mockImplementation((table: string) => {
    let deleting = false;
    const chain: any = {};
    for (const key of ['select', 'order', 'eq', 'range']) chain[key] = () => chain;
    chain.delete = () => { deleting = true; mocks.remove(); return chain; };
    chain.then = (resolve: any) => Promise.resolve({ data: table === 'clients' && !deleting ? [{ id: 'c1', name: 'Ada Lovelace', email: null, phone: null, notes: null }] : [], error: deleting ? error : null }).then(resolve);
    return chain;
  });
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ClientList userId="owner" /></QueryClientProvider></MemoryRouter>);
}
it('does not delete until confirmed and reports success', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Delete client' }));
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(screen.getByText('Their past bookings stay.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Cancel$/ }));
  expect(mocks.remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Delete client' }));
  fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }));
  await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: 'Client deleted' }));
});
it('reports deletion failure and leaves confirmation available', async () => {
  setup(new Error('Denied'));
  fireEvent.click(await screen.findByRole('button', { name: 'Delete client' }));
  fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }));
  await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Could not delete client', variant: 'destructive' })));
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
});
