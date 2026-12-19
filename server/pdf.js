// Draws a resume as a PDF with PDFKit. One layout engine, four looks.
import PDFDocument from 'pdfkit';

const LOOKS = {
  classic: { font: 'Times-Roman', bold: 'Times-Bold', accent: '#16181b', headCase: 'upper', center: true, rule: true },
  modern: { font: 'Helvetica', bold: 'Helvetica-Bold', accent: '#d84300', bar: true },
  minimal: { font: 'Helvetica', bold: 'Helvetica-Bold', accent: '#5b5f66', quiet: true },
  student: { font: 'Helvetica', bold: 'Helvetica-Bold', accent: '#16181b', band: true, shaded: true }
};
const INK = '#16181b', MUTE = '#5b5f66';

export const dateRange = (s, e, cur) => [s, cur ? 'Present' : e].filter(Boolean).join(' – ');

export function resumePdf(r) {
  const L = LOOKS[r.template] || LOOKS.modern;
  const doc = new PDFDocument({ size: 'LETTER', margins: { top: 48, bottom: 48, left: 54, right: 54 }, info: { Title: `${r.name || 'Resume'} – Resume`, Author: r.name || 'ResumeHub', Creator: 'ResumeHub' } });
  const chunks = [];
  doc.on('data', c => chunks.push(c));
  const done = new Promise(res => doc.on('end', () => res(Buffer.concat(chunks))));

  const X = doc.page.margins.left, W = doc.page.width - X - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const room = h => { if (doc.y + h > bottom()) doc.addPage(); };
  const contact = [r.email, r.phone, r.city, ...(r.links || [])].filter(Boolean).join('  ·  ');
  let photo = null;
  if (r.photo) { try { photo = Buffer.from(r.photo.split(',')[1], 'base64'); } catch {} }
  const P = 70; // photo size in points
  const drawPhoto = (x, y) => {
    doc.save(); doc.circle(x + P / 2, y + P / 2, P / 2).clip();
    try { doc.image(photo, x, y, { width: P, height: P }); } catch { /* unreadable image: skip */ }
    doc.restore();
  };
  const HW = photo ? W - P - 16 : W; // header text width

  // ---- header
  if (L.band) {
    const bandH = photo ? 104 : 96;
    doc.rect(0, 0, doc.page.width, bandH).fill(INK);
    if (photo) drawPhoto(X + W - P, (bandH - P) / 2);
    doc.fillColor('#ffffff').font(L.bold).fontSize(22).text(r.name || 'Your name', X, 26, { width: HW });
    doc.fillColor('#ff9a66').font(L.font).fontSize(11).text(r.targetRole || '', X, doc.y + 2, { width: HW });
    doc.fillColor('#d0d3d8').fontSize(9).text(contact, X, doc.y + 4, { width: HW });
    doc.y = bandH + 16;
  } else {
    const align = L.center ? 'center' : 'left';
    const startY = doc.y, indent = L.bar ? 12 : 0;
    // with a photo, the photo sits on the left and the text moves right
    const tx = X + indent + (photo ? P + 16 : 0), tw = HW - indent, talign = photo ? 'left' : align;
    if (photo) drawPhoto(X + indent, startY);
    doc.fillColor(INK).font(L.quiet ? L.font : L.bold).fontSize(L.quiet ? 24 : 22).text(r.name || 'Your name', tx, startY + (photo ? 6 : 0), { width: tw, align: talign });
    if (r.targetRole) doc.fillColor(L.bar ? L.accent : L.quiet ? MUTE : INK).font(L.quiet ? L.font : L.bold).fontSize(11.5).text(r.targetRole, tx, doc.y + 2, { width: tw, align: talign });
    doc.fillColor(MUTE).font(L.font).fontSize(9.5).text(contact, tx, doc.y + 4, { width: tw, align: talign });
    if (photo) doc.y = Math.max(doc.y, startY + P);
    if (L.bar) doc.rect(X, startY, 4, doc.y - startY).fill(L.accent);
    if (L.rule) doc.moveTo(X, doc.y + 8).lineTo(X + W, doc.y + 8).lineWidth(1.5).stroke(INK);
    doc.y += 14;
  }

  // ---- helpers
  const heading = t => {
    room(60);
    doc.y += 10;
    const label = L.headCase === 'upper' ? t.toUpperCase() : t;
    if (L.shaded) {
      doc.rect(X, doc.y, W, 16).fill('#eceef0');
      doc.fillColor(INK).font(L.bold).fontSize(9.5).text(label, X + 6, doc.y + 4, { width: W - 12 });
      doc.y += 6;
    } else {
      doc.fillColor(L.accent).font(L.quiet ? L.font : L.bold).fontSize(L.bar ? 12 : 10.5).text(label, X, doc.y, { width: W, characterSpacing: L.headCase ? 0.6 : 0 });
      if (L.rule) doc.moveTo(X, doc.y + 1).lineTo(X + W, doc.y + 1).lineWidth(0.7).stroke(INK);
      doc.y += 5;
    }
  };
  const para = (t, size = 10) => doc.fillColor(INK).font(L.font).fontSize(size).text(t, X, doc.y, { width: W, lineGap: 1.5 });
  const lineWithDate = (left, right, sub) => {
    room(40);
    const y = doc.y, dw = 130;
    doc.fillColor(MUTE).font(L.font).fontSize(9.5).text(right || '', X + W - dw, y + 0.5, { width: dw, align: 'right' });
    doc.fillColor(INK).font(L.bold).fontSize(10.5).text(left, X, y, { width: W - dw - 8 });
    if (sub) doc.fillColor(MUTE).font(L.font).fontSize(9.5).text(sub, X, doc.y + 1, { width: W - dw - 8 });
    doc.y = Math.max(doc.y, y + 13);
  };
  const bullets = items => items.forEach(b => {
    room(18);
    const y = doc.y + 2;
    doc.fillColor(INK).font(L.font).fontSize(10).text('•', X + 4, y);
    doc.text(b, X + 16, y, { width: W - 16, lineGap: 1.2 });
  });
  const listLine = items => para(items.join('  ·  '));

  // ---- sections (students lead with education)
  const blocks = {
    summary: () => r.summary && (heading('Summary'), para(r.summary)),
    experience: () => r.experience?.length && (heading('Experience'), r.experience.forEach(e => {
      lineWithDate([e.title, e.company].filter(Boolean).join(', '), dateRange(e.start, e.end, e.current), e.location);
      bullets(e.bullets || []); doc.y += 6;
    })),
    education: () => r.education?.length && (heading('Education'), r.education.forEach(e => {
      const sub = [e.gpa && `GPA ${e.gpa}`, e.details].filter(Boolean).join('  ·  ');
      lineWithDate([e.degree, e.school].filter(Boolean).join(', '), dateRange(e.start, e.end), sub); doc.y += 4;
    })),
    projects: () => r.projects?.length && (heading('Projects'), r.projects.forEach(p => {
      lineWithDate([p.name, p.role].filter(Boolean).join(', '), '', [p.tools, p.link].filter(Boolean).join('  ·  '));
      bullets(p.bullets || []); doc.y += 6;
    })),
    skills: () => (r.skills?.length || r.languages?.length) && (heading('Skills'),
      r.skills?.length && listLine(r.skills),
      r.languages?.length && para('Languages: ' + r.languages.join(', '))),
    extras: () => {
      const items = [...(r.certifications || []), ...(r.awards || [])];
      if (items.length) { heading('Certifications & awards'); bullets(items); }
      if (r.volunteer?.length) { heading('Volunteering'); bullets(r.volunteer); }
    }
  };
  const order = ['student', 'changer'].includes(r.level)
    ? ['summary', 'education', 'projects', 'experience', 'skills', 'extras']
    : ['summary', 'experience', 'projects', 'education', 'skills', 'extras'];
  order.forEach(k => blocks[k]());

  doc.end();
  return done;
}
