import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AVATARS_DIR = path.resolve(__dirname, '../../public/avatars');
const PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

const COURSE_PALETTES = {
  BSIT: { bg: '#7A0019', accent: '#D4AF37' },
  BSCS: { bg: '#1E3A8A', accent: '#60A5FA' },
  BSBA: { bg: '#065F46', accent: '#34D399' },
  BSHM: { bg: '#9A3412', accent: '#FBBF24' },
  BSA: { bg: '#4C1D95', accent: '#C4B5FD' },
};

function getInitials(name) {
  const cleaned = String(name || 'SS')
    .replace(/,/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return 'SS';
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0]}${cleaned[1][0]}`.toUpperCase();
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createAvatarsRouter(studentAdapter) {
  const router = Router();

  router.get('/:studentId', async (req, res) => {
    const studentId = decodeURIComponent(req.params.studentId);
    const safeId = studentId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (safeId) {
      for (const ext of PHOTO_EXTENSIONS) {
        const photoPath = path.join(AVATARS_DIR, `${safeId}${ext}`);
        if (fs.existsSync(photoPath)) {
          res.setHeader('Cache-Control', 'no-cache');
          return res.sendFile(photoPath);
        }
      }
    }

    const student = await studentAdapter.findByStudentId(studentId);

    const initials = getInitials(student?.full_name || studentId);
    const course = student?.course || 'SSCR';
    const palette = COURSE_PALETTES[course] || { bg: '#7A0019', accent: '#D4AF37' };

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bg}" />
      <stop offset="100%" stop-color="#1E293B" />
    </linearGradient>
  </defs>
  <rect width="240" height="240" rx="28" fill="url(#bg)" />
  <circle cx="120" cy="86" r="38" fill="rgba(255,255,255,0.16)" stroke="${palette.accent}" stroke-width="3" />
  <path d="M54 202 C54 156, 186 156, 186 202" fill="rgba(255,255,255,0.14)" stroke="${palette.accent}" stroke-width="3" stroke-linecap="round" />
  <text x="120" y="99" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="34" font-weight="800" fill="#FFFFFF">${escapeXml(initials)}</text>
  <rect x="64" y="196" width="112" height="26" rx="13" fill="${palette.accent}" />
  <text x="120" y="213" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="800" fill="#111827">${escapeXml(course)} • ${escapeXml(studentId)}</text>
</svg>`;

    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'no-cache');
    return res.send(svg);
  });

  return router;
}
