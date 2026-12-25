import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { resetMockState } from './lib/bridge';

describe('SUTRA × Shiori Sanctuary — Book, Medallion Stamps & Library', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('boots onto the mottled Aizome Wahon cover, unfolds into Fukurotoji Washi, and stamps Fine-Art Edo medallions', async () => {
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

    // Open the translucent Shoji Suzuribako drawer & stamp Warm Joy (Crimson Plum) medallion
    await fireEvent.click(screen.getByRole('button', { name: /Stamps & Feelings/i }));
    expect(await screen.findByText(/Tap any medallion to dip/i)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Warm Joy \(Crimson Plum\)/i }));

    // Open Photo / Tanzaku / Brush tab and pin a Tanzaku note slip
    await fireEvent.click(screen.getByRole('button', { name: /Photo · Tanzaku · Brush · Voice/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Tanzaku Note Slip/i }));
    await fireEvent.input(
      screen.getByPlaceholderText('Write a margin thought, quote, or reminder...'),
      { target: { value: 'Watch the plum trees at sunrise.' } },
    );
    await fireEvent.click(screen.getByRole('button', { name: /Pin Tanzaku Slip to Page/i }));
    expect(await screen.findByText('Watch the plum trees at sunrise.')).toBeTruthy();

    // Switch ASCII render modes cleanly
    await fireEvent.click(screen.getByRole('button', { name: /漢字 Wash/i }));
    expect(screen.getByRole('button', { name: /漢字 Wash/i }).className).toContain('active');
  });

  it('navigates the Shoji Library, binds a new volume, flips spreads, searches, and switches Sanctuary Worlds', async () => {
    render(App);
    await screen.findByRole('heading', { name: 'Daily Chronicle' });

    await fireEvent.click(screen.getByRole('button', { name: /二\s*Library/i }));
    expect(await screen.findByRole('heading', { name: 'SUTRA Library' })).toBeTruthy();
    expect(screen.getByText('Andon Evening Scroll')).toBeTruthy();

    // Bind a brand-new book onto the Shodana
    await fireEvent.click(screen.getByRole('button', { name: /Bind New Volume/i }));
    await fireEvent.input(screen.getByPlaceholderText('e.g. Autumn Reflections'), {
      target: { value: 'Kyoto Tea Diary' },
    });
    await fireEvent.click(screen.getByRole('button', { name: /Bind Volume onto Shelf/i }));
    expect(await screen.findByRole('heading', { name: 'Kyoto Tea Diary' })).toBeTruthy();

    // Open Daily Chronicle spread directly from Library
    await fireEvent.click(screen.getByRole('button', { name: /二\s*Library/i }));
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

    // Search via top Shoji Search tab
    await fireEvent.click(screen.getByRole('button', { name: /四\s*Search/i }));
    const searchInput = await screen.findByLabelText('Search journal entries');
    await fireEvent.input(searchInput, { target: { value: 'hojicha' } });
    await fireEvent.submit(searchInput.closest('form')!);
    expect(await screen.findByText('1 Match')).toBeTruthy();

    // Switch Sanctuary World to Andon Evening (Sakura Dusk)
    await fireEvent.click(screen.getByRole('button', { name: /三\s*Worlds/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Andon Evening/i }));
    expect(screen.getByRole('button', { name: /Andon Evening/i }).className).toContain('selected');
  });
});
