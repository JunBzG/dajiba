#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把作者题库目录打包成 App 可导入的预览题库包（qmb-bank，仅标准库）。

作者写完/校验后运行：
  python3 pack_preview.py --course courses/math-analysis --out math-analysis-preview.json

然后打开随包 App（期末大绩霸V2.1.3.html）→ 我的 → 导入自定义题库包 → 选择该 JSON → 确认导入；
切到本课程即可看到与正式内置一致的题型、公式、材料、要点自评、知识卡、模考与报告（导入课程不包含旧题号别名）。
正式入库仍由维护方把 course.json 与题目 JSON 放入仓库并构建；本脚本只用于作者自看效果。
"""
import argparse, glob, json, os, sys


def main():
    ap = argparse.ArgumentParser(description='打包成本地预览用的 qmb-bank（作者自看效果）')
    ap.add_argument('--course', required=True, help='课程目录（含 course.json 与题目 JSON）')
    ap.add_argument('--out', required=True, help='输出 qmb-bank JSON 路径')
    args = ap.parse_args()
    course_dir = os.path.abspath(args.course)
    meta_path = os.path.join(course_dir, 'course.json')
    if not os.path.exists(meta_path):
        print(f'找不到 {meta_path}', file=sys.stderr); sys.exit(2)
    course = json.load(open(meta_path, encoding='utf-8'))
    files = sorted(p for p in glob.glob(os.path.join(course_dir, '*.json')) if os.path.basename(p) not in ('course.json', 'knowledge.json'))
    questions = []
    for p in files:
        data = json.load(open(p, encoding='utf-8'))
        if not isinstance(data, list):
            print(f'{os.path.basename(p)}: 顶层不是数组', file=sys.stderr); sys.exit(2)
        for q in data:
            if isinstance(q, dict):
                q = dict(q)
                q.pop('course', None)
                q.pop('key', None)
                questions.append(q)
    pkg = {'format': 'qmb-bank', 'formatVersion': 1, 'course': course, 'questions': questions}
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(pkg, f, ensure_ascii=False, indent=2)
    has_kn = bool(course.get('knowledge') or os.path.exists(os.path.join(course_dir, 'knowledge.json')))
    note = '；知识卡随预览包导入' if has_kn else ''
    print(f'已生成预览包：{args.out}（{len(questions)} 题{note}；导入后为“导入”课程，用于自看效果；正式入库由维护方完成）')


if __name__ == '__main__':
    main()
