import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { resetMockState } from './lib/bridge';

describe('SUTRA v0.2 Antique Edo Book & Suzuribako Workbench', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('boots onto the antique Aizome cover, opens into the stitched Washi spread, and uses the workbench', async () => {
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

    // Open the Suzuribako Heart / Emotion Inkstone drawer and toggle an emotion
    await fireEvent.click(screen.getByRole('button', { name: /Emotions/i }));
    expect(await screen.findByText(/Inkstone Emotion Blender/i)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Serenity/i }));

    // Open Insert drawer and pin a Fusen sticky margin note
    await fireEvent.click(screen.getByRole('button', { name: /Photo · Note · Voice · Brush/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Sticky Fusen Note/i }));
    await fireEvent.input(
      screen.getByPlaceholderText('Write a margin thought, quote, or reminder...'),
      { target: { value: 'Watch the plum trees at sunrise.' } },
    );
    await fireEvent.click(screen.getByRole('button', { name: /Pin Fusen Slip to Margin/i }));
    expect(await screen.findByText('Watch the plum trees at sunrise.')).toBeTruthy();

    // Switch ASCII render modes cleanly
    await fireEvent.click(screen.getByRole('button', { name: /漢字 Wash/i }));
    expect(screen.getByRole('button', { name: /漢字 Wash/i }).className).toContain('active');
  });

  it('navigates the Cedar Library, binds a new volume, flips spreads, searches, and switches antique palettes', async () => {
    render(App);
    await screen.findByRole('heading', { name: 'Daily Chronicle' });

    await fireEvent.click(screen.getByRole('button', { name: /Library Shelf/i }));
    expect(await screen.findByRole('heading', { name: 'SUTRA Library' })).toBeTruthy();
    expect(screen.getByText('Andon Evening Scroll')).toBeTruthy();

    // Bind a brand-new book onto the shelf
    await fireEvent.click(screen.getByRole('button', { name: /\+ Bind New Volume/i }));
    await fireEvent.input(screen.getByPlaceholderText('e.g. Autumn Reflections'), {
      target: { value: 'Kyoto Tea Diary' },
    });
    await fireEvent.click(screen.getByRole('button', { name: /Bind Volume onto Shelf/i }));
    expect(await screen.findByRole('heading', { name: 'Kyoto Tea Diary' })).toBeTruthy();

    // Open Daily Chronicle spread directly
    await fireEvent.click(screen.getByRole('button', { name: /Library Shelf/i }));
    const openButtons = await screen.findAllByRole('button', { name: /Open Spread/i });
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

    // Search via FTS5 Search slip
    await fireEvent.click(screen.getByRole('button', { name: /Search/i }));
    const searchInput = await screen.findByLabelText('Search journal entries');
    await fireEvent.input(searchInput, { target: { value: 'hojicha' } });
    await fireEvent.submit(searchInput.closest('form')!);
    expect(await screen.findByText('1 Match')).toBeTruthy();

    // Switch antique paper palette to Andon Evening
    await fireEvent.click(screen.getByRole('button', { name: /墨\s*Paper/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Andon Evening/i }));
    expect(screen.getByRole('button', { name: /Andon Evening/i }).className).toContain('selected');
  });
});
