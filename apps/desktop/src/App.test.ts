import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import App from './App.svelte';

describe('SUTRA Desktop Shell', () => {
  it('renders the SUTRA book cover and Sumi-e ASCII engraving', async () => {
    render(App);
    expect(screen.getByRole('heading', { name: 'SUTRA' })).toBeTruthy();
    expect(screen.getByLabelText('Sumi-e mountain ASCII engraving')).toBeTruthy();
    expect(await screen.findByText('Ready')).toBeTruthy();
  });
});
