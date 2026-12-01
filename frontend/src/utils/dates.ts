export const toDateInputValue = (date?: string | null): string =>
  date ? date.slice(0, 10) : '';

export const dateInputToISOString = (value: string): string | null =>
  value ? `${value}T00:00:00.000Z` : null;

export const formatDate = (date?: string | null): string =>
  date
    ? new Date(date).toLocaleDateString('es-CO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '—';
