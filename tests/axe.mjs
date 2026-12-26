import { AxeBuilder } from '@axe-core/playwright';
import { expect } from '@playwright/test';

// Fails with each accessibility rule the page breaks, and where.
export async function expectAccessible(page, where) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const broken = violations.map(({ help, id, nodes }) => ({
    rule: `${id}: ${help}`,
    elements: nodes.map(({ html }) => html.slice(0, 200)),
  }));
  expect(broken, where).toEqual([]);
}
