#!/usr/bin/env python3
"""Builds content/checkride-prep/sources/index.json from downloaded FAA/eCFR text.

Usage: build_source_index.py <src_dir> <out.json>
<src_dir> holds cfr<title>_<part>.txt (one "=== § N Heading" per section),
AIM.txt, and pdftotext output of each handbook.
"""
import glob, json, os, re, sys

src, out = sys.argv[1:3]

cfr = {}
for f in sorted(glob.glob(os.path.join(src, 'cfr*.txt'))):
    title = os.path.basename(f)[3:].split('_')[0]
    for m in re.finditer(r'^=== §+\s*([\d.]+[a-z]?)\s+(.*?)\.?$', open(f, encoding='utf-8').read(), re.M):
        cfr[f'{title} CFR {m.group(1)}'] = m.group(2)

aim = {}
for m in re.finditer(r'^ {0,8}(\d{1,2})[−–‐-](\d{1,2})[−–‐-](\d{1,3})\.[ \t]+(\S.*?)$', open(os.path.join(src, 'AIM.txt'), encoding='utf-8').read(), re.M):
    title = re.sub(r'[\s.]{4,}.*$', '', m.group(4)).strip()
    key = f'{m.group(1)}-{m.group(2)}-{m.group(3)}'
    aim.setdefault(key, title)

# Chapter counts are confirmed against each handbook's own "N-1" page folios.
handbooks = {
    'FAA-H-8083-25C': ('Pilot\'s Handbook of Aeronautical Knowledge', 'PHAK', 17),
    'FAA-H-8083-3C': ('Airplane Flying Handbook', 'AFH', 18),
    'FAA-H-8083-15B': ('Instrument Flying Handbook', 'IFH', 11),
    'FAA-H-8083-16B': ('Instrument Procedures Handbook', 'IPH', 7),
    'FAA-H-8083-28B': ('Aviation Weather Handbook', 'AWH', 28),
    'FAA-H-8083-2A': ('Risk Management Handbook', 'RMH', 8),
}
books = {}
for ident, (title, stem, chapters) in handbooks.items():
    text = open(os.path.join(src, stem + '.txt'), encoding='utf-8').read()
    missing = [n for n in range(1, chapters + 1) if not re.search(rf'(?<![\d-]){n}-1(?![\d-])', text)]
    if missing:
        sys.exit(f'{ident}: chapters not found {missing}')
    books[ident] = {'title': title, 'chapters': chapters}

acs_dir = os.path.join(os.path.dirname(out), '..', 'acs')
acs_text = ' '.join(t['references'] for f in glob.glob(os.path.join(acs_dir, '*.json')) for t in json.load(open(f))['tasks'])
circulars = sorted(set(re.findall(r'AC \d{2,3}(?:\.\d+)?-\d+[A-Z]?', acs_text)))

json.dump({
    'retrieved': '2026-12-22',
    'editions': {
        'ecfr_title_14_issue_date': '2026-12-11',
        'ecfr_title_49_issue_date': '2026-12-15',
        'aim': 'AIM basic with Changes 1-3, dated July 9, 2026',
    },
    'cfr': cfr, 'aim': aim, 'handbooks': books,
    'advisory_circulars_cited_by_acs': circulars,
}, open(out, 'w'), indent=1, ensure_ascii=False)
print('cfr', len(cfr), 'aim', len(aim), 'AC', len(circulars))
