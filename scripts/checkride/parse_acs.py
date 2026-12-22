#!/usr/bin/env python3
"""Turns `pdftotext -layout` output of an FAA ACS into structured JSON.

Usage: parse_acs.py <acs.txt> <prefix e.g. IR> <out.json> <document> <title>
Codes and wording are copied from the FAA document; nothing is inferred.
"""
import json, re, sys

src, prefix, out, document, title = sys.argv[1:6]
lines = open(src, encoding='utf-8').read().replace('\f', '\n').split('\n')

code_re = re.compile(r'^\s+(%s\.([IVX]+)\.([A-Z])\.([KRS])(\d+)([a-z]?))\s+(.*)$' % prefix)
task_re = re.compile(r'^Task ([A-Z])\.\s+(.*?)\s*$')
area_re = re.compile(r'^Area of Operation ([IVX]+)\.\s+(.*?)\s*$')
noise_re = re.compile(r'Airman Certification Standards|\(FAA-S-ACS-|^Area of Operation [IVX]+\.')

areas, tasks, elements = {}, {}, []
area = None
pending = None  # task header waiting for its first element code
current = None
last_task_header = None

def flush():
    global current
    if current:
        current['text'] = re.sub(r'\s+', ' ', current['text']).strip()
        elements.append(current)
    current = None

i = 0
while i < len(lines):
    line = lines[i]
    stripped = line.strip()
    m = area_re.match(stripped)
    if m and '....' not in stripped:
        flush(); area = m.group(1); areas.setdefault(area, m.group(2)); i += 1; continue
    m = task_re.match(stripped)
    if m and '....' not in stripped:
        flush()
        name = m.group(2)
        j = i + 1
        while j < len(lines) and lines[j].strip() and not lines[j].strip().startswith(('References', 'Objective', 'Note')):
            name += ' ' + lines[j].strip(); j += 1
        refs = ''
        while j < len(lines) and not lines[j].strip().startswith('References'):
            if code_re.match(lines[j]): break
            j += 1
        if j < len(lines) and lines[j].strip().startswith('References'):
            refs = lines[j].split(':', 1)[1].strip()
            k = j + 1
            while k < len(lines) and lines[k].strip() and not lines[k].strip().startswith(('Objective', 'Note')):
                refs += ' ' + lines[k].strip(); k += 1
        last_task_header = (area, m.group(1), name, refs)
        i += 1; continue
    m = code_re.match(line)
    if m and last_task_header:  # revision-history rows precede the first Task
        flush()
        code, a, t, kind, num, sub, text = m.groups()
        key = f'{a}.{t}'
        if key not in tasks:
            h = last_task_header
            if not h or h[0] != a or h[1] != t:
                sys.exit(f'task header mismatch for {code}: {h}')
            tasks[key] = {'area': a, 'task': t, 'title': re.sub(r'\s+', ' ', h[2]).strip(), 'references': re.sub(r'\s+', ' ', h[3]).strip()}
        current = {'code': code, 'area': a, 'task': t, 'type': kind, 'number': int(num), 'sub': sub or None, 'text': text}
        i += 1; continue
    if current is not None:
        if not stripped:
            # wrapped element text is contiguous; a blank line ends it
            flush()
        elif noise_re.search(stripped) or stripped.startswith(('Risk', 'Management', 'Skills', 'Knowledge', 'Note')):
            flush()
        else:
            current['text'] += ' ' + stripped
    i += 1
flush()

codes = [e['code'] for e in elements]
dupes = sorted({c for c in codes if codes.count(c) > 1})
if dupes:
    sys.exit(f'duplicate codes: {dupes}')

removed = [e['code'] for e in elements if re.match(r'\[?(Archived|Removed)\]?\.?$', e['text'], re.I)]
elements = [e for e in elements if e['code'] not in removed]
parents = {e['code'][:-1] for e in elements if e['sub']}
for e in elements:
    e['has_sub_elements'] = e['code'] in parents

def class_tags(title):
    m = re.search(r'\(((?:AS|AM)E[LS](?:,\s*(?:AS|AM)E[LS])*)\)\s*$', title)
    return [c.strip() for c in m.group(1).split(',')] if m else ['ASEL', 'ASES', 'AMEL', 'AMES']

for t in tasks.values():
    t['classes'] = class_tags(t['title'])

json.dump({
    'document': document, 'title': title, 'prefix': prefix,
    'areas': [{'area': a, 'title': n} for a, n in areas.items()],
    'tasks': list(tasks.values()), 'elements': elements,
}, open(out, 'w'), indent=1, ensure_ascii=False)
print(out, 'areas', len(areas), 'tasks', len(tasks), 'elements', len(elements), 'removed', len(removed))
