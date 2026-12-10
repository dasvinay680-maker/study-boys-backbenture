import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAcademicMarkdown } from './formatMarkdown';

test('formatAcademicMarkdown converts chemical formulas cleanly', () => {
  assert.equal(
    formatAcademicMarkdown('Plants absorb $CO_2$ and $H_2O$ to release $O_2$.'),
    'Plants absorb CO₂ and H₂O to release O₂.'
  );
});

test('formatAcademicMarkdown converts math powers, roots, fractions, and arrows', () => {
  assert.equal(
    formatAcademicMarkdown('Solve $x^2 + 2x - 8 = 0$ using $\\sqrt{b^2 - 4ac}$ and $\\frac{a}{b}$'),
    'Solve x² + 2x - 8 = 0 using √(b² - 4ac) and (a)/(b)'
  );
  assert.equal(
    formatAcademicMarkdown('$$6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6 + 6O_2$$'),
    '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂'
  );
});
