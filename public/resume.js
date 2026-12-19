/* Shared resume model and HTML renderer, used by the home page and the builder. */
window.RH = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const TEMPLATES = [
    { id: 'classic', name: 'Classic', cat: 'Professional', desc: 'Serif type, centred header, ruled sections. Safe for law, finance and government.' },
    { id: 'modern', name: 'Modern', cat: 'Creative', desc: 'Orange accent bar and skill tags. Good for marketing, design and tech roles.' },
    { id: 'minimal', name: 'Minimal', cat: 'Professional', desc: 'Lots of white space and quiet headings. Lets strong experience speak for itself.' },
    { id: 'student', name: 'Student', cat: 'Student', desc: 'Dark header band and tight spacing to fit projects and coursework on one page.' }
  ];

  const EMPTY = {
    template: 'modern', level: '', targetRole: '', name: '', email: '', phone: '', city: '', links: [], photo: '',
    summary: '', education: [], experience: [], projects: [], skills: [], languages: [],
    certifications: [], awards: [], volunteer: [], step: 0
  };

  const SAMPLE = {
    ...EMPTY,
    level: 'student', targetRole: 'Junior Software Developer', name: 'Priya Raman',
    email: 'priya.raman@example.com', phone: '(555) 014-2290', city: 'Austin, TX', links: ['linkedin.com/in/priyaraman'],
    summary: 'Computer Science student with two internships building web apps in React and Python. Shipped features used by 5,000+ users and cut page load time by 40%. Looking for a junior developer role on a product team.',
    education: [{ degree: 'B.S. Computer Science', school: 'State University', start: '2023', end: '2027', gpa: '3.7', details: "Dean's List" }],
    experience: [
      { title: 'Software Engineering Intern', company: 'Brightpath Labs', location: 'Austin, TX', start: 'Jun 2026', end: 'Aug 2026', current: false,
        bullets: ['Built a React dashboard used by 5,000+ customers to track orders', 'Cut API response time by 40% by adding Redis caching', 'Wrote 120 unit tests, raising coverage from 52% to 81%'] },
      { title: 'Web Developer (Part-time)', company: 'University IT Services', location: '', start: 'Sep 2025', end: '', current: true,
        bullets: ['Redesigned the student help portal, reducing support tickets by 25%', 'Trained 6 new student staff on Git and code review'] }
    ],
    projects: [{ name: 'StudyBuddy', role: 'Team lead', tools: 'React, Firebase', link: 'github.com/priya/studybuddy', bullets: ['Built a study-group app used by 300 classmates'] }],
    skills: ['Python', 'JavaScript', 'React', 'SQL', 'Git', 'REST APIs', 'Docker', 'Agile'],
    languages: ['English', 'Urdu'],
    certifications: ['AWS Certified Cloud Practitioner, 2026'],
    awards: ['Hackathon winner, Best Use of Data, CityHacks 2025']
  };

  const range = (s, e, cur) => [s, cur ? 'Present' : e].filter(Boolean).join(' – ');
  const studentFirst = r => ['student', 'changer'].includes(r.level);

  function render(r) {
    const contact = [r.email, r.phone, r.city, ...(r.links || [])].filter(Boolean).map(esc).join(' · ');
    const entry = (left, right, sub) => `<div class="job-top"><b>${left}</b><span class="muted">${esc(right)}</span></div>${sub ? `<div class="muted">${sub}</div>` : ''}`;
    const ul = items => items?.length ? `<ul>${items.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : '';
    const join = (...a) => a.filter(Boolean).map(esc).join(', ');
    const blocks = {
      summary: () => r.summary ? `<h2>Summary</h2><p>${esc(r.summary)}</p>` : '',
      experience: () => r.experience?.length ? `<h2>Experience</h2>${r.experience.map(e => `<div class="job">${entry(join(e.title, e.company), range(e.start, e.end, e.current), esc(e.location))}${ul(e.bullets)}</div>`).join('')}` : '',
      education: () => r.education?.length ? `<h2>Education</h2>${r.education.map(e => `<div class="job">${entry(join(e.degree, e.school), range(e.start, e.end), [e.gpa && 'GPA ' + e.gpa, e.details].filter(Boolean).map(esc).join(' · '))}</div>`).join('')}` : '',
      projects: () => r.projects?.length ? `<h2>Projects</h2>${r.projects.map(p => `<div class="job">${entry(join(p.name, p.role), '', [p.tools, p.link].filter(Boolean).map(esc).join(' · '))}${ul(p.bullets)}</div>`).join('')}` : '',
      skills: () => (r.skills?.length || r.languages?.length) ? `<h2>Skills</h2>${r.skills?.length ? `<p class="skills">${r.template === 'modern' ? r.skills.map(s => `<span>${esc(s)}</span>`).join('') : r.skills.map(esc).join(' · ')}</p>` : ''}${r.languages?.length ? `<p>Languages: ${r.languages.map(esc).join(', ')}</p>` : ''}` : '',
      extras: () => {
        const x = [...(r.certifications || []), ...(r.awards || [])];
        return (x.length ? `<h2>Certifications &amp; awards</h2>${ul(x)}` : '') + (r.volunteer?.length ? `<h2>Volunteering</h2>${ul(r.volunteer)}` : '');
      }
    };
    const order = studentFirst(r)
      ? ['summary', 'education', 'projects', 'experience', 'skills', 'extras']
      : ['summary', 'experience', 'projects', 'education', 'skills', 'extras'];
    const body = order.map(k => blocks[k]()).join('');
    const photo = /^data:image\/(jpeg|png);base64,/.test(r.photo || '') ? `<img class="r-photo" src="${esc(r.photo)}" alt="">` : '';
    const contactHtml = `<div class="r-contact">${contact || '<span class="r-empty">email · phone · city</span>'}</div>`;
    return `<header class="${photo ? 'has-photo' : ''}">${photo}<div class="r-head"><h1>${esc(r.name) || '<span class="r-empty">Your name</span>'}</h1><div class="r-role">${esc(r.targetRole)}</div>${photo ? contactHtml : ''}</div>
      ${photo ? '' : contactHtml}</header>
      ${body || '<p class="r-empty">Your resume will appear here as you answer the questions.</p>'}`;
  }

  function text(r) {
    const out = [r.name, r.targetRole, [r.email, r.phone, r.city, ...(r.links || [])].filter(Boolean).join(' | ')];
    const sec = (t, lines) => lines.length && out.push('', t.toUpperCase(), ...lines);
    sec('Summary', r.summary ? [r.summary] : []);
    sec('Experience', (r.experience || []).flatMap(e => [`${[e.title, e.company].filter(Boolean).join(', ')} (${range(e.start, e.end, e.current)})`, ...(e.bullets || []).map(b => '- ' + b)]));
    sec('Education', (r.education || []).map(e => [e.degree, e.school, range(e.start, e.end), e.gpa && 'GPA ' + e.gpa].filter(Boolean).join(', ')));
    sec('Projects', (r.projects || []).flatMap(p => [[p.name, p.role, p.tools].filter(Boolean).join(', '), ...(p.bullets || []).map(b => '- ' + b)]));
    sec('Skills', [...(r.skills?.length ? [r.skills.join(', ')] : []), ...(r.languages?.length ? ['Languages: ' + r.languages.join(', ')] : [])]);
    sec('Certifications and awards', [...(r.certifications || []), ...(r.awards || [])].map(x => '- ' + x));
    sec('Volunteering', (r.volunteer || []).map(x => '- ' + x));
    return out.filter(x => x !== undefined && x !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  const DRAFT_KEY = 'rh-draft';
  function loadDraft() {
    try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); return d && d.resume ? d : null; } catch { return null; }
  }
  function saveDraft(d) { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch {} }

  return { esc, TEMPLATES, EMPTY, SAMPLE, render, text, range, loadDraft, saveDraft, DRAFT_KEY };
})();
