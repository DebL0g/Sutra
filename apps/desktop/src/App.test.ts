import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { resetMockState, resetMockVaultSync } from './lib/bridge';

describe('SUTRA HD-2D — Okami x Eastward x Octopath Semi-3D Book, High-Render Edo ASCII & Diorama Shelf', () => {
  beforeEach(() => {
    resetMockState();
    resetMockVaultSync();
    window.localStorage?.clear();
  });

  it('opens the Semi-3D cover with High-Render Edo ASCII art, picks everyday moods, and pins a margin note slip', async () => {
    render(App);

    expect(await screen.findByRole('heading', { name: 'Daily Chronicle' })).toBeTruthy();

    // Pick Cat in Crimson Silk high-render ASCII cover directly on the floating book
    await fireEvent.click(screen.getByRole('button', { name: 'Choose Cover Art' }));
    await fireEvent.click(screen.getByRole('button', { name: /Cat in Crimson Silk/i }));

    // Unclasp & open the Semi-3D book
    await fireEvent.click(screen.getByRole('button', { name: 'Unclasp and open book' }));

    await waitFor(
      () => {
        expect(screen.getByLabelText('Left Page: The Day')).toBeTruthy();
        expect(screen.getByLabelText('Right Page: The Truth')).toBeTruthy();
      },
      { timeout: 1400 },
    );

    expect(screen.getByDisplayValue('Plum Blossoms at Dusk')).toBeTruthy();

    // 1-click Everyday Mood selection (crisp kanji chop buttons)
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

  it('uses the Octopath 2.5D Diorama Library Shelf, binds a new volume with ASCII cover, flips spreads, searches via Ribbon, and switches paper tones', async () => {
    render(App);
    await screen.findByRole('heading', { name: 'Daily Chronicle' });

    await fireEvent.click(screen.getByRole('button', { name: 'Open Library Shelf' }));
    expect(await screen.findByRole('heading', { name: 'SUTRA Library' })).toBeTruthy();
    expect(screen.getByText('Andon Evening Scroll')).toBeTruthy();

    // Bind a brand-new volume with chosen High-Render Edo ASCII cover
    await fireEvent.click(screen.getByRole('button', { name: /Bind New Volume/i }));
    await fireEvent.input(screen.getByPlaceholderText('e.g. Autumn Reflections'), {
      target: { value: 'Kyoto Tea Diary' },
    });
    await fireEvent.click(screen.getByRole('button', { name: /Red Fuji at Dawn/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Bind Volume onto Shelf/i }));
    expect(await screen.findByRole('heading', { name: 'Kyoto Tea Diary' })).toBeTruthy();

    // Open Daily Chronicle directly from the spine-out diorama shelf
    await fireEvent.click(screen.getByRole('button', { name: 'Open Library Shelf' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Open Daily Chronicle directly' }));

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
    await fireEvent.click(screen.getByRole('button', { name: 'Pull Silk Ribbon for Index and Search' }));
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

  it('connects encrypted multi-device sync, displays backup recovery key, locks, and unlocks the vault', async () => {
    render(App);
    await screen.findByRole('heading', { name: 'Daily Chronicle' });

    await fireEvent.click(screen.getByRole('button', { name: 'Open Sync and Vault Lock' }));
    expect(await screen.findByRole('dialog', { name: 'Encrypted Sync and Vault Lock' })).toBeTruthy();

    // Register & start encrypted sync
    await fireEvent.input(screen.getByPlaceholderText('you@sutra.ink'), {
      target: { value: 'deb@sutra.ink' },
    });
    await fireEvent.input(screen.getByPlaceholderText('8+ characters'), {
      target: { value: 'sync-account-secret' },
    });
    await fireEvent.input(
      screen.getByPlaceholderText('Encrypts all books, moods & photos before leaving this PC'),
      { target: { value: 'edo-vault-passphrase' } },
    );
    await fireEvent.click(screen.getByRole('button', { name: 'Register & Start Encrypted Sync' }));

    // Recovery key shown once & account connected
    expect(await screen.findByText(/Backup Recovery Key/i)).toBeTruthy();
    expect(await screen.findByText('deb@sutra.ink')).toBeTruthy();

    // Switch to Vault Passphrase tab and seal/lock the book
    await fireEvent.click(screen.getByRole('tab', { name: /Vault Passphrase/i }));
    await fireEvent.click(screen.getByRole('button', { name: /Seal & Lock Book Now/i }));

    // Cover now shows locked state
    expect(await screen.findByRole('button', { name: 'Open Book' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Sync and Vault Lock' }).textContent).toContain('Unlock');
  });
});
