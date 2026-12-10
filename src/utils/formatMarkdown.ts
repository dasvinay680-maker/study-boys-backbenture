const SUBSCRIPTS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
};

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  n: 'ⁿ',
};

function toSubscript(str: string): string {
  return str
    .split('')
    .map((ch) => SUBSCRIPTS[ch] ?? ch)
    .join('');
}

function toSuperscript(str: string): string {
  return str
    .split('')
    .map((ch) => SUPERSCRIPTS[ch] ?? ch)
    .join('');
}

function convertMathExpression(expr: string): string {
  let out = expr.trim();
  out = out
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\leftarrow/g, '←')
    .replace(/\\leftrightarrow/g, '↔')
    .replace(/\\leq|\\le/g, '≤')
    .replace(/\\geq|\\ge/g, '≥')
    .replace(/\\neq|\\ne/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\degree|\^\\circ/g, '°')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^{}]+)\}/g, '$1');

  out = out.replace(/_\{([0-9+-]+)\}/g, (_, g) => toSubscript(g));
  out = out.replace(/_([0-9])/g, (_, g) => toSubscript(g));
  out = out.replace(/\^\{([0-9+-n]+)\}/g, (_, g) => toSuperscript(g));
  out = out.replace(/\^([0-9n])/g, (_, g) => toSuperscript(g));

  return out;
}

/**
 * Converts inline/display LaTeX expressions ($CO_2$, $$x^2 + y^2$$) into clean
 * student-friendly Unicode notation so ReactMarkdown never displays raw dollar signs.
 */
export function formatAcademicMarkdown(input: string): string {
  if (!input) return '';

  // Display math $$...$$
  let text = input.replace(/\$\$([\s\S]+?)\$\$/g, (_, inner) => convertMathExpression(inner));

  // Inline math $...$ (avoid matching currency like $50 followed by space)
  text = text.replace(/\$([^$\n]+?)\$/g, (match, inner: string) => {
    const trimmed = inner.trim();
    if (!trimmed) return match;
    // Preserve genuine currency like "$5 and $10" if inner starts with digit and contains spaces with words
    if (/^\d[\d,.]*\s+[a-zA-Z]/.test(trimmed)) return match;
    return convertMathExpression(trimmed);
  });

  return text;
}
