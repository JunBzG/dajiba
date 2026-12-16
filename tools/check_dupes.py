# -*- coding: utf-8 -*-
"""检查题库内的重复与近似重复题干。

用法：
    python tools/check_dupes.py [阈值，默认 0.72]
"""
import glob
import itertools
import json
import os
import re
import sys


def norm(s):
    s = re.sub(r'[\s，。、；：？！“”‘’（）()\[\]【】,.;:?!\'"`*_]', '', str(s or '')).lower()
    return s


def bigrams(s):
    return {s[i:i + 2] for i in range(len(s) - 1)} or {s}


def jac(a, b):
    A, B = bigrams(a), bigrams(b)
    return len(A & B) / max(1, len(A | B))


def main():
    th = float(sys.argv[1]) if len(sys.argv) > 1 else 0.72
    items = []
    for p in sorted(glob.glob('courses/ai-cs-a/c[1-9].json')):
        with open(p, encoding='utf-8') as f:
            for q in json.load(f):
                items.append((q['id'], norm(q.get('stem')), str(q.get('stem', '')).replace('\n', ' ')[:50]))
    print('题目总数:', len(items))

    seen = {}
    exact = 0
    for qid, n, _ in items:
        if n in seen:
            exact += 1
            print('  完全重复:', seen[n], '<->', qid)
        else:
            seen[n] = qid
    print('完全重复:', exact)

    pairs = []
    for (a, na, sa), (b, nb, sb) in itertools.combinations(items, 2):
        if abs(len(na) - len(nb)) > 25:
            continue
        j = jac(na, nb)
        if j >= th:
            pairs.append((j, a, b, sa, sb))
    pairs.sort(reverse=True)
    print('近似重复（>= %.2f）: %d 对' % (th, len(pairs)))
    for j, a, b, sa, sb in pairs[:40]:
        print('  %.2f  %s | %s\n        %s\n        %s' % (j, a, b, sa, sb))


if __name__ == '__main__':
    main()
