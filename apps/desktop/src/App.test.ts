import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { resetMockState } from './lib/bridge';

describe('SUTRA HD-2D — Semi-3D Book, Everyday Moods, Photo Memories & Spine-Out Library Shelf', () => {
  beforeEach(() => {
    resetMockState();
    window.localStorage?.clear();
  });

  it('opens the Semi-3D cover, picks everyday moods, pins a margin note slip, and changes page Edo artwork', async () => {
    render(App);

    expect(await screen.findByRole('heading', { name: 'Daily Chronicle' })).toBeTruthy();

    // Pick Snow Leopard cover art directly on the floating cover
    await fireEvent.click(screen.getByRole('button', { name: 'Choose Cover Art' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Snow Leopard' }));

    // Unclasp & open the Semi-3D book
    await fireEvent.click(screen.getByRole('button', { name: /Unclasp & Open/i }));

    await waitFor(
      () => {
        expect(screen.getByLabelText('Left Page: The Day')).toBeTruthy();
        expect(screen.getByLabelText('Right Page: The Truth')).toBeTruthy();
      },
      { timeout: 1400 },
    );

    expect(screen.getByDisplayValue('Plum Blossoms at Dusk')).toBeTruthy();

    // 1-click Everyday Mood selection (no clunky stamps!)
    const goodMood = screen.getByRole('radio', { name: 'Good' });
    await fireEvent.click(goodMood);
    expect(goodMood.getAttribute('aria-checked')).toBe('true');

    // Toggle a quick everyday context tag
    const cozyChip = screen.getByRole('button', { name: '#cozy' });
    await fireEvent.click(cozyChip);
    expect(cozyChip.className).toContain('on');

    // Pin a quick Washi Note Slip via the quiet footer button
    await fireEvent.click(screen.getByRole('button', { name: 'Note Slip' }));
    await fireEvent.input(
      screen.getByPlaceholderText('Write a margin thought, quote, or reminder...'),
      { target: { value: 'Watch the plum trees at sunrise.' } },
    );
    await fireEvent.click(screen.getByRole('button', { name: 'Pin Note Slip' }));
    expect(await screen.findByText('Watch the plum trees at sunrise.')).toBeTruthy();
  });

  it('uses the Spine-Out Library Shelf with Bonsai & Cat, binds a new volume, flips pages, searches via Ribbon, and switches paper tones', async () => {
    render(App);
    await screen.findByRole('heading', { name: 'Daily Chronicle' });

    await fireEvent.click(screen.getByRole('button', { name: 'Library Shelf' }));
    expect(await screen.findByRole('heading', { name: 'SUTRA Library' })).toBeTruthy();
    expect(screen.getByText('Andon Evening Scroll')).toBeTruthy();

    // Bind a brand-new volume with chosen Edo Cover Art
    await fireEvent.click(screen.getByRole('button', { name: /Bind New Volume/i }));
    await fireEvent.input(screen.getByPlaceholderText('e.g. Autumn Reflections'), {
      target: { value: 'Kyoto Tea Diary' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Sleeping Cat' }));
    await fireEvent.click(screen.getByRole('button', { name: /Bind Volume onto Shelf/i }));
    expect(await screen.findByRole('heading', { name: 'Kyoto Tea Diary' })).toBeTruthy();

    // Open Daily Chronicle directly from the spine-out shelf
    await fireEvent.click(screen.getByRole('button', { name: 'Library Shelf' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Open Daily Chronicle' }));

    await waitFor(
      () => {
        expect(screen.getByDisplayValue('Plum Blossoms at Dusk')).toBeTruthy();
      },
      { timeout: 1400 },
    );

    // Flip backward to the previous spread
    await fireEvent.click(screen.getByRole('button', { name: 'Flip to previous spread' }));
    await waitFor(
      () => {
        expect(screen.getByDisplayValue('First Rain Against the Paper Screen')).toBeTruthy();
      },
      { timeout: 1400 },
    );

    // Search via the Crimson Silk Ribbon Index & Search popover
    await fireEvent.click(screen.getByRole('button', { name: 'Open Index and Search' }));
    const searchInput = await screen.findByLabelText('Search journal entries');
    await fireEvent.input(searchInput, { target: { value: 'hojicha' } });
    await fireEvent.submit(searchInput.closest('form')!);
    expect(await screen.findByText('1 Match')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Close Index' }));

    // Switch paper tone to Andon Oil-Lamp via the quiet "..." menu
    await fireEvent.click(screen.getByRole('button', { name: 'Paper and folio options' }));
    await fireEvent.click(screen.getByRole('button', { name: /Andon Oil-Lamp/i }));
    expect(screen.getByRole('button', { name: /Andon Oil-Lamp/i }).className).toContain('selected');
  });
});
