import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { resetMockState } from './lib/bridge';

describe('SUTRA 3D — Held Book, Floating Workshop Popup, Ribbon Index & Spine-Out Library', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('unclasps the 3D cover into the clean open spread, opens the Floating Workshop popup, stamps dual-tone ASCII, and pins a torn slip', async () => {
    render(App);

    expect(await screen.findByRole('heading', { name: 'Daily Chronicle' })).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: /Unclasp & Open/i }));

    await waitFor(
      () => {
        expect(screen.getByLabelText('Left Page: The Day')).toBeTruthy();
        expect(screen.getByLabelText('Right Page: The Truth')).toBeTruthy();
      },
      { timeout: 1800 },
    );

    expect(screen.getByDisplayValue('Plum Blossoms at Dusk')).toBeTruthy();

    // Open Floating Workshop popup & stamp Warm Joy (Lantern Yōkai) ultra-high-render dual-tone ASCII woodblock
    await fireEvent.click(screen.getByRole('button', { name: /朱 Workshop/i }));
    expect(await screen.findByRole('dialog', { name: 'SUTRA Ink & Stamp Workshop' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Warm Joy \(Lantern Yōkai\)/i }));

    // Switch to Etch & Paste inside the popup and pin a Torn Slip
    await fireEvent.click(screen.getByRole('button', { name: /貼 Etch & Paste/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Torn Slip/i }));
    await fireEvent.input(
      screen.getByPlaceholderText('Write a margin thought, quote, or reminder...'),
      { target: { value: 'Watch the plum trees at sunrise.' } },
    );
    await fireEvent.click(screen.getByRole('button', { name: /Pin Torn Slip to Page/i }));
    expect(await screen.findByText('Watch the plum trees at sunrise.')).toBeTruthy();

    // Switch live ASCII render mode directly on the page
    await fireEvent.click(screen.getByRole('button', { name: /漢字 Wash/i }));
    expect(screen.getByRole('button', { name: /漢字 Wash/i }).className).toContain('active');
  });

  it('navigates the 3D Spine-Out Library Shelf, binds a new volume, flips spreads, searches via Ribbon Index, and switches paper palettes', async () => {
    render(App);
    await screen.findByRole('heading', { name: 'Daily Chronicle' });

    await fireEvent.click(screen.getByRole('button', { name: 'Library Shelf' }));
    expect(await screen.findByRole('heading', { name: 'SUTRA Library' })).toBeTruthy();
    expect(screen.getByText('Andon Evening Scroll')).toBeTruthy();

    // Bind a brand-new volume onto the 3D shelf
    await fireEvent.click(screen.getByRole('button', { name: /Bind New Volume/i }));
    await fireEvent.input(screen.getByPlaceholderText('e.g. Autumn Reflections'), {
      target: { value: 'Kyoto Tea Diary' },
    });
    await fireEvent.click(screen.getByRole('button', { name: /Bind Volume onto Shelf/i }));
    expect(await screen.findByRole('heading', { name: 'Kyoto Tea Diary' })).toBeTruthy();

    // Open Daily Chronicle spread directly from the shelf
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

    // Search via the Crimson Silk Ribbon Index & Search popup
    await fireEvent.click(screen.getByRole('button', { name: 'Open Index and Search' }));
    const searchInput = await screen.findByLabelText('Search journal entries');
    await fireEvent.input(searchInput, { target: { value: 'hojicha' } });
    await fireEvent.submit(searchInput.closest('form')!);
    expect(await screen.findByText('1 Match')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Close Index' }));

    // Switch paper palette to Andon Oil-Lamp inside the Floating Workshop popup
    await fireEvent.click(screen.getByRole('button', { name: /朱 Workshop/i }));
    await fireEvent.click(screen.getByRole('button', { name: /墨 Paper & Ink/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Andon Oil-Lamp/i }));
    expect(screen.getByRole('button', { name: /Andon Oil-Lamp/i }).className).toContain('selected');
  });
});
