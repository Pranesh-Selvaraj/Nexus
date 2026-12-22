import { expect, test } from '@playwright/test';

/**
 * Unified composer (issue #225): every chat control lives inside one rounded
 * surface and none of it leaves the viewport or the card at phone, tablet or
 * desktop widths.
 */
test('composer controls stay inside one surface at 390, 768 and 1440', async ({
  page,
}) => {
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? '3000'}`;
  const topic = await page.request.post(`${api}/trpc/workspace.create`, {
    data: { name: `Composer layout E2E ${Date.now()}` },
  });
  const topicId = (await topic.json()).result.data.id;

  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/topics/${topicId}`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('textbox', { name: 'Message' })).toBeVisible();

    const result = await page.evaluate(() => {
      const textarea = document.querySelector<HTMLElement>(
        '[aria-label="Message"]',
      );
      const surface = textarea?.closest<HTMLElement>(
        '.rounded-\\[1\\.75rem\\]',
      );
      if (!surface) return { found: false as const };
      const labels = [
        'Sources on',
        'Compare models',
        'Add a source',
        'Send message',
      ];
      const buttons = Array.from(surface.querySelectorAll('button'));
      const named = (label: string) =>
        buttons.find(
          (button) =>
            button.getAttribute('aria-label') === label ||
            (button.textContent ?? '').trim() === label,
        );
      const checks = labels.map((label) => {
        const button = named(label);
        if (!button) return { label, found: false };
        const box = button.getBoundingClientRect();
        const card = surface.getBoundingClientRect();
        return {
          label,
          found: true,
          visible: button.getClientRects().length > 0,
          inside:
            box.left >= card.left &&
            box.right <= card.right &&
            box.top >= card.top &&
            box.bottom <= card.bottom,
          inViewport:
            box.left >= 0 &&
            box.right <= window.innerWidth &&
            box.top >= 0 &&
            box.bottom <= window.innerHeight,
        };
      });
      const model = buttons.find((button) =>
        /^Model: /.test(button.getAttribute('aria-label') ?? ''),
      );
      const mic = buttons.find((button) =>
        /^(Dictate|Stop dictation|Transcribing)/.test(
          button.getAttribute('aria-label') ?? '',
        ),
      );
      const compare = named('Compare models');
      const pills = [compare, model].every(
        (button) =>
          button != null &&
          getComputedStyle(button).borderRadius !== '0px' &&
          getComputedStyle(button).borderRadius !== '0',
      );
      return {
        found: true as const,
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        checks,
        model: Boolean(model),
        mic: Boolean(mic),
        pills,
      };
    });

    expect(result.found, `surface at ${width}px`).toBe(true);
    if (!result.found) continue;
    expect(result.scrollWidth, `no horizontal overflow at ${width}px`).toBe(
      result.viewportWidth,
    );
    for (const check of result.checks) {
      expect(check.found, `${check.label} exists at ${width}px`).toBe(true);
      if (check.found) {
        expect(check.visible, `${check.label} visible at ${width}px`).toBe(
          true,
        );
        expect(
          check.inside,
          `${check.label} inside surface at ${width}px`,
        ).toBe(true);
        expect(
          check.inViewport,
          `${check.label} inside viewport at ${width}px`,
        ).toBe(true);
      }
    }
    expect(result.model, `model control at ${width}px`).toBe(true);
    expect(result.mic, `mic control at ${width}px`).toBe(true);
    expect(result.pills, `pills keep rounded shape at ${width}px`).toBe(true);
  }
});
