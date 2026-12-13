// @vitest-environment node
import { expect, it } from 'vitest';
import { assessment, disclaimer } from '../assessment';
import { createAssessmentPdf } from '../assessmentPdf';

it('creates a paginated PDF with text, numbered footers and no navigation', async () => {
  const data = assessment({
    candidate_name: 'Sample Candidate', id: 35, mode: 'ai', overall_score: 7,
    per_question: [{ question_text: 'How?', answer: 'Detailed explanation. '.repeat(800),
      follow_ups: [{ transcript: 'Final example' }] }],
  });
  const pdf = createAssessmentPdf(data);
  const bytes = await new Promise(resolve => pdf.getBuffer(resolve));
  expect(bytes.toString('ascii', 0, 5)).toBe('%PDF-');
  const pages = await new Promise(resolve => pdf._getPages({}, resolve));
  expect(pages.length).toBeGreaterThan(1);
  const text = pages.map(page => page.items.filter(item => item.type === 'line')
    .map(({ item }) => item.inlines.map(span => span.text).join('')).join('\n'));
  text.forEach((page, i) => {
    expect(page).toContain(`Page ${i + 1} of ${pages.length}`);
    expect(page).toContain(disclaimer);
    expect(page).not.toMatch(/Download PDF|Back to dashboard/);
  });
  expect(text[0]).toContain('Sample Candidate');
  expect(text.join('')).toContain('Final example');
});
