import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { resetMockState } from './lib/bridge';

describe('SUTRA Rough Burnt-Edge Edo Book-Only UI — Cover, In-Book Stamps, Etch & Fanned Library', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('boots onto the charred Aizome cover, opens into burnt Fukurotoji, stamps Braille-ASCII woodblocks, and pins a torn slip', async () => {
    render(App);

    expect(await screen.findByRole('heading', { name: 'Daily Chronicle' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Sumi-e cover ASCII engraving' })).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: /Unclasp & Open/i }));

    await waitFor(
      () => {
        expect(screen.getByLabelText('Left Page: The Day')).toBeTruthy();
        expect(screen.getByLabelText('Right Page: The Truth')).toBeTruthy();
      },
      { timeout: 1800 },
    );

    expect(screen.getByDisplayValue('Plum Blossoms at Dusk')).toBeTruthy();

    // Flip to the in-book 朱 Stamps leaf & stamp Warm Joy (Winter Plum) Braille-ASCII woodblock
    await fireEvent.click(screen.getByRole('button', { name: /朱\s*Stamps/i }));
    expect(await screen.findByText(/Cinnabar Stamp Paste/i)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Warm Joy \(Winter Plum\)/i }));

    // Flip to the in-book 貼 Etch leaf, switch to Torn Slip, and pin a margin note
    await fireEvent.click(screen.getByRole('button', { name: /貼\s*Etch/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Torn Slip/i }));
    await fireEvent.input(
      screen.getByPlaceholderText('Write a margin thought, quote, or reminder...'),
      { target: { value: 'Watch the plum trees at sunrise.' } },
    );
    await fireEvent.click(screen.getByRole('button', { name: /Pin Torn Slip to Page/i }));
    expect(await screen.findByText('Watch the plum trees at sunrise.')).toBeTruthy();

    // Switch ASCII render modes cleanly inside the folio
    await fireEvent.click(screen.getByRole('button', { name: /漢字 Wash/i }));
    expect(screen.getByRole('button', { name: /漢字 Wash/i }).className).toContain('active');
  });

  it('opens the fanned burnt book stack, binds a new volume, flips spreads, searches, and switches paper palettes', async () => {
    render(App);
    await screen.findByRole('heading', { name: 'Daily Chronicle' });

    // Open the fanned stack via the torn top bookmark slip
    await fireEvent.click(screen.getByRole('button', { name: 'Library Shelf' }));
    expect(await screen.findByRole('heading', { name: 'SUTRA Library' })).toBeTruthy();
    expect(screen.getByText('Andon Evening Scroll')).toBeTruthy();

    // Bind a brand-new weathered volume onto the fanned stack
    await fireEvent.click(screen.getByRole('button', { name: /Bind New Volume/i }));
    await fireEvent.input(screen.getByPlaceholderText('e.g. Autumn Reflections'), {
      target: { value: 'Kyoto Tea Diary' },
    });
    await fireEvent.click(screen.getByRole('button', { name: /Bind Volume onto Shelf/i }));
    expect(await screen.findByRole('heading', { name: 'Kyoto Tea Diary' })).toBeTruthy();

    // Open Daily Chronicle spread directly from the fanned stack
    await fireEvent.click(screen.getByRole('button', { name: 'Library Shelf' }));
    const openButtons = await screen.findAllByRole('button', { name: /Open →/i });
    await fireEvent.click(openButtons[0]);

    expect(await screen.findByDisplayValue('Plum Blossoms at Dusk')).toBeTruthy();

    // Flip backward to the previous spread
    await fireEvent.click(screen.getByRole('button', { name: 'Flip to previous spread' }));
    await waitFor(
      () => {
        expect(screen.getByDisplayValue('First Rain Against the Paper Screen')).toBeTruthy();
      },
      { timeout: 1400 },
    );

    // Search via the in-book 探 Search slip
    await fireEvent.click(screen.getByRole('button', { name: /探\s*Search/i }));
    const searchInput = await screen.findByLabelText('Search journal entries');
    await fireEvent.input(searchInput, { target: { value: 'hojicha' } });
    await fireEvent.submit(searchInput.closest('form')!);
    expect(await screen.findByText('1 Match')).toBeTruthy();

    // Switch smoked paper palette to Andon Oil-Lamp on the in-book 墨 Ink leaf
    await fireEvent.click(screen.getByRole('button', { name: /墨\s*Ink/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Andon Oil-Lamp/i }));
    expect(screen.getByRole('button', { name: /Andon Oil-Lamp/i }).className).toContain('selected');
  });
});
