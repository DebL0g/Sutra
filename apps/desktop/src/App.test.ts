import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { resetMockState } from './lib/bridge';

describe('SUTRA Living Edo Book Shell', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('boots onto the closed silk-bound cover and opens into the two-page spread', async () => {
    render(App);

    expect(await screen.findByRole('heading', { name: 'Daily Chronicle' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Sumi-e cover ASCII engraving' })).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: /Unclasp & Open/i }));

    await waitFor(
      () => {
        expect(screen.getByLabelText('Left Page: The Day')).toBeTruthy();
        expect(screen.getByLabelText('Right Page: The Truth')).toBeTruthy();
      },
      { timeout: 1500 },
    );

    // Verify both sides of the seeded daily spread loaded
    expect(screen.getByDisplayValue('Lantern Glow at Dusk')).toBeTruthy();
    expect(screen.getByLabelText('What happened today')).toBeTruthy();
    expect(screen.getByLabelText('How it actually felt')).toBeTruthy();
  });

  it('flips between spreads, searches entries, switches themes, and binds a new book on the shelf', async () => {
    render(App);
    await screen.findByRole('heading', { name: 'Daily Chronicle' });

    // Jump directly to Wooden Bookshelf
    await fireEvent.click(screen.getByRole('button', { name: /Shelf/i }));
    expect(await screen.findByRole('heading', { name: 'SUTRA Library' })).toBeTruthy();
    expect(screen.getByText('Midnight Dream Scroll')).toBeTruthy();

    // Bind a brand-new book onto the shelf
    await fireEvent.click(screen.getByRole('button', { name: /\+ Bind New Volume/i }));
    await fireEvent.input(screen.getByPlaceholderText('e.g. Autumn Reflections'), {
      target: { value: 'Kyoto Tea Diary' },
    });
    await fireEvent.click(screen.getByRole('button', { name: /Bind Volume onto Shelf/i }));

    expect(await screen.findByRole('heading', { name: 'Kyoto Tea Diary' })).toBeTruthy();

    // Switch back to shelf and open Daily Chronicle directly into its 2-page spread
    await fireEvent.click(screen.getByRole('button', { name: /Shelf/i }));
    const openButtons = await screen.findAllByRole('button', { name: /Open Spread/i });
    await fireEvent.click(openButtons[0]);

    expect(await screen.findByDisplayValue('Lantern Glow at Dusk')).toBeTruthy();

    // Flip backward to the previous spread
    await fireEvent.click(screen.getByRole('button', { name: 'Flip to previous spread' }));
    await waitFor(
      () => {
        expect(screen.getByDisplayValue('First Rain Against the Paper Screen')).toBeTruthy();
      },
      { timeout: 1200 },
    );

    // Use Search edge tab
    await fireEvent.click(screen.getByRole('button', { name: /Search/i }));
    const searchInput = await screen.findByLabelText('Search journal entries');
    await fireEvent.input(searchInput, { target: { value: 'hojicha' } });
    await fireEvent.submit(searchInput.closest('form')!);
    expect(await screen.findByText('1 Match')).toBeTruthy();

    // Use Theme edge tab and switch to Midnight Obsidian
    await fireEvent.click(screen.getByRole('button', { name: /Theme/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Midnight Obsidian/i }));
    expect(screen.getByRole('button', { name: /Midnight Obsidian/i }).className).toContain(
      'selected',
    );
  });
});
