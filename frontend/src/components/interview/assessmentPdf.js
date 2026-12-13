import pdfMake from 'pdfmake/build/pdfmake.js';
import fonts from 'pdfmake/build/vfs_fonts.js';
import { title, disclaimer } from './assessment.js';

const accent = '#1e40af';
const heading = text => ({ text, headlineLevel: 1, bold: true, color: accent, fontSize: 13, margin: [0, 14, 0, 6] });

function table(rows) {
  return {
    table: {
      widths: ['40%', '*'],
      body: rows.map(([name, value]) => [
        { text: name, bold: true, fillColor: '#f1f5f9' }, { text: String(value) },
      ]),
    },
    layout: {
      hLineWidth: () => 0.5, hLineColor: () => '#cbd5e1', vLineWidth: () => 0,
      paddingTop: () => 4, paddingBottom: () => 4, paddingLeft: () => 6, paddingRight: () => 6,
    },
  };
}

export function createAssessmentPdf(data) {
  const content = [{ text: title, fontSize: 19, bold: true, margin: [0, 0, 0, 12] }];
  if (data.header.length) content.push(table(data.header));
  content.push(heading('Score summary'), table(data.summary));
  if (data.empty) {
    content.push({ text: data.empty, margin: [0, 10, 0, 0] });
  } else {
    for (const [label, items] of data.sections) content.push(heading(label), { ul: items });
    content.push(heading('Question-by-question review'));
    for (const question of data.review) {
      content.push({ text: question.heading, bold: true, headlineLevel: 2, fontSize: 11, margin: [0, 10, 0, 4] });
      for (const { label, probe, text, feedback } of question.entries) {
        const indent = label ? 16 : 0;
        if (label) content.push({
          text: [label, probe].filter(Boolean).join(' · '), headlineLevel: 3,
          color: accent, bold: true, margin: [indent, 8, 0, 3],
        });
        content.push({ text, margin: [indent, 0, 0, 6] });
        if (feedback.length) content.push({ ...table(feedback), margin: [indent, 0, 0, 4] });
      }
    }
    for (const [label, rows] of data.metrics) content.push(heading(label), table(rows));
  }

  const definition = {
    info: { title }, pageSize: 'A4', pageMargins: [48, 48, 48, 58],
    defaultStyle: { fontSize: 10, lineHeight: 1.2, color: '#172033' },
    content,
    footer: (page, count) => ({
      columns: [{ text: disclaimer }, { text: `Page ${page} of ${count}`, width: 'auto' }],
      fontSize: 9, color: '#475569', margin: [48, 18, 48, 0],
    }),
    // Keep headings with the first line of the answer or table that follows them.
    pageBreakBefore: (node, following) =>
      Boolean(node.headlineLevel && !following.some(next => !next.headlineLevel && (next.text || next.table || next.ul))),
  };
  return pdfMake.createPdf(definition, {}, {
    Roboto: { normal: 'Roboto-Regular.ttf', bold: 'Roboto-Medium.ttf' },
  }, fonts);
}

export function downloadAssessment(data, id) {
  const name = id > 0 ? `Prep-Pilot-Interview-${id}.pdf` : 'Prep-Pilot-Interview.pdf';
  return new Promise(resolve => createAssessmentPdf(data).download(name, resolve));
}
