import fs from 'node:fs';
import { lintBrief, findingsSummary } from '../assets/brief.js';
for (const f of ['data/sample-brief-ko.md','data/sample-good-ko.md','data/sample-brief-en.md','data/sample-good-en.md']) {
  const t = fs.readFileSync(f,'utf8');
  const r = lintBrief(t);
  console.log('==', f, 'score', r.score, r.grade, 'gate', JSON.stringify(r.gate));
  console.log('sections', r.sections.map(s=>`${s.key}:${s.present?'Y':'n'}`).join(' '));
  console.log('stats', JSON.stringify(r.stats));
  console.log('findings', r.findings.map(x=>`${x.severity}/${x.code}@${x.line}`).join(' '));
  console.log('summary', JSON.stringify(findingsSummary(r)));
  if (r.skeleton) console.log('skeleton:\n'+r.skeleton);
  console.log();
}
