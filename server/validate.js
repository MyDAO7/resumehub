// Cleans and limits resume data coming from the browser.
// Anything unknown is dropped; strings are trimmed and capped.

export const TEMPLATES = ['classic', 'modern', 'minimal', 'student'];
export const LEVELS = ['student', 'early', 'experienced', 'changer'];
const EMAIL_RE = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[a-z]{2,}$/i;

const str = (v, max = 200) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max) : '');
const list = (v, max, fn) => (Array.isArray(v) ? v.slice(0, max).map(fn).filter(Boolean) : []);
const lines = (v, maxItems, maxLen) => list(v, maxItems, x => str(x, maxLen));
const bool = v => v === true;
const PHOTO_RE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/;
export const MAX_PHOTO = 400_000; // characters of base64 (about 300 KB)
const photo = v => (typeof v === 'string' && v.length <= MAX_PHOTO && PHOTO_RE.test(v) ? v : '');

export function isEmail(v) {
  return typeof v === 'string' && v.length <= 254 && EMAIL_RE.test(v.trim());
}

export function normalizeResume(input = {}) {
  const r = input && typeof input === 'object' ? input : {};
  return {
    template: TEMPLATES.includes(r.template) ? r.template : 'modern',
    level: LEVELS.includes(r.level) ? r.level : '',
    targetRole: str(r.targetRole, 120),
    name: str(r.name, 120),
    email: str(r.email, 254),
    phone: str(r.phone, 40),
    city: str(r.city, 120),
    links: lines(r.links, 4, 200),
    photo: photo(r.photo),
    summary: str(r.summary, 1200),
    education: list(r.education, 6, e => {
      if (!e || typeof e !== 'object') return null;
      const o = { degree: str(e.degree, 160), school: str(e.school, 160), start: str(e.start, 30), end: str(e.end, 30), gpa: str(e.gpa, 20), details: str(e.details, 400) };
      return o.degree || o.school ? o : null;
    }),
    experience: list(r.experience, 10, e => {
      if (!e || typeof e !== 'object') return null;
      const o = { title: str(e.title, 160), company: str(e.company, 160), location: str(e.location, 120), start: str(e.start, 30), end: str(e.end, 30), current: bool(e.current), bullets: lines(e.bullets, 8, 300) };
      return o.title || o.company ? o : null;
    }),
    projects: list(r.projects, 8, p => {
      if (!p || typeof p !== 'object') return null;
      const o = { name: str(p.name, 160), role: str(p.role, 120), tools: str(p.tools, 200), link: str(p.link, 200), bullets: lines(p.bullets, 5, 300) };
      return o.name ? o : null;
    }),
    skills: lines(r.skills, 40, 60),
    languages: lines(r.languages, 10, 60),
    certifications: lines(r.certifications, 12, 200),
    awards: lines(r.awards, 12, 200),
    volunteer: lines(r.volunteer, 8, 300),
    step: Number.isInteger(r.step) && r.step >= 0 && r.step < 100 ? r.step : 0
  };
}
