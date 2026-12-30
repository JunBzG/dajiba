#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""检查内置题库所有填空题 blank 的 kind/expr 元数据。"""
import json, glob, sys
bad=[]; n=0; num=0; expr_false=0
for p in sorted(glob.glob('courses/*/*.json')):
    if p.endswith('course.json') or p.endswith('knowledge.json'): continue
    try: arr=json.load(open(p,encoding='utf-8'))
    except Exception as e: bad.append((p,'JSON',str(e))); continue
    if not isinstance(arr,list): continue
    for q in arr:
        if q.get('type')!='fill': continue
        for i,b in enumerate(q.get('blanks') or []):
            n+=1
            k=b.get('kind')
            if k not in ('number','text'):
                bad.append((q.get('id'),i,'kind='+repr(k))); continue
            if k=='number': num+=1
            if 'expr' in b:
                if k!='number' or not isinstance(b['expr'],bool):
                    bad.append((q.get('id'),i,'expr invalid'))
                elif b['expr'] is False: expr_false+=1
print(f'fill blanks={n} number={num} text={n-num} expr_false={expr_false} errors={len(bad)}')
for x in bad[:20]: print(' x',x)
sys.exit(1 if bad else 0)
