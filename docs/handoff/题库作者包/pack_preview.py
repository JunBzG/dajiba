#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把作者课程目录打包成 qmb-bank 预览包，或检查/刷新已有课程包（仅标准库）。

V2.4.0 默认输出 formatVersion 2：
  - 新包顶层可带 packVersion / updatedAt / author / authorUrl / license / homepage /
    credits / changelog / minAppVersion / packFormatVersion / sha256；
  - 课程目录方式会从 course.json 的 version / updatedAt / author / authorUrl / license /
    homepage / credits 推导包级元数据，也可用 --meta 或命令行覆盖；
  - 默认自动计算并写入顶层 sha256（去掉顶层 sha256 后，sort_keys + 紧凑 JSON 的 UTF-8 哈希）；
  - 旧 formatVersion 1 仍可输出（--format-version 1）与检查；旧包可原样重新输出。

用法：
  # 课程目录 -> 预览包（V2）
  python3 pack_preview.py --course courses/math-analysis --out math-analysis-preview.json
  python3 pack_preview.py courses/math-analysis --out math-analysis-preview.json

  # 已有包：只展示元数据/大小/题量/知识卡/sha 状态（不写文件）
  python3 pack_preview.py sample-bank.json

  # 已有包：重新输出（V2 会自动补/刷新 sha256；--no-sha 可去掉）
  python3 pack_preview.py sample-bank.json --out sample-bank-refreshed.json

注意：sha256 仅用于完整性记录，不是官方认证、不做签名；包内 origin/official 等自声明
不会被 App 采信；来源由安装渠道/Registry 判定，离线手工导入=本地/未验证。
"""
import argparse
import glob
import hashlib
import json
import os
import sys

PACK_FORMAT = 'qmb-bank'
MAX_PACK_BYTES = 3 * 1024 * 1024
MAX_QUESTIONS = 3000
PACK_META_KEYS = (
    'packVersion', 'updatedAt', 'author', 'authorUrl', 'license', 'homepage',
    'credits', 'changelog', 'minAppVersion', 'packFormatVersion',
)
COURSE_TO_PACK = {
    'packVersion': 'version',
    'updatedAt': 'updatedAt',
    'author': 'author',
    'authorUrl': 'authorUrl',
    'license': 'license',
    'homepage': 'homepage',
    'credits': 'credits',
    # App 也接受 course 级回退；这里一并推导到包顶层，避免被默认值覆盖
    'changelog': 'changelog',
    'minAppVersion': 'minAppVersion',
    'packFormatVersion': 'packFormatVersion',
}
SELF_CLAIM_KEYS = ('origin', 'official', 'isOfficial', 'is_official', 'verified', 'trusted', 'signature', 'signed')
DEFAULT_MIN_APP = '2.4.0'


def canonical_sha256(obj):
    """去掉顶层 sha256 后，按 sort_keys + 紧凑分隔符序列化 UTF-8 再哈希（与 validate_bank.py 同口径）。"""
    clone = dict(obj)
    clone.pop('sha256', None)
    raw = json.dumps(clone, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    return hashlib.sha256(raw).hexdigest()


def count_knowledge(knowledge):
    if not isinstance(knowledge, dict):
        return 0
    n = 0
    for v in knowledge.values():
        if isinstance(v, dict) and isinstance(v.get('cards'), list):
            n += sum(1 for c in v['cards'] if isinstance(c, dict))
    return n


def fmt_size(n):
    if n >= 1024 * 1024:
        return f'{n:,} 字节（{n / 1024 / 1024:.2f} MB）'
    return f'{n:,} 字节（{n / 1024:.1f} KB）'


def short_text(s, limit=120):
    s = ' '.join(str(s).split())
    return s if len(s) <= limit else s[:limit] + '…'


def _reject_json_constant(name):
    raise ValueError(f'JSON 不允许 {name}（非标准 JSON）')


def load_json_file(path, what='JSON'):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f, parse_constant=_reject_json_constant)
    except Exception as e:  # noqa: BLE001
        print(f'读取{what}失败：{path}: {e}', file=sys.stderr)
        sys.exit(2)


def print_summary(pkg, path, size, knowledge_count, heading='预览包信息'):
    fv = pkg.get('formatVersion')
    course = pkg.get('course') if isinstance(pkg.get('course'), dict) else {}
    qs = pkg.get('questions') if isinstance(pkg.get('questions'), list) else []
    cid = course.get('id') or '?'
    cname = course.get('name') or ''
    print(f'{heading}：{path}')
    print(f'  格式：{PACK_FORMAT} · formatVersion {fv}' + ('（旧格式，兼容）' if fv == 1 else ''))
    over_size = '；⚠️ 超过 3 MB 上限' if size > MAX_PACK_BYTES else ''
    over_q = '；⚠️ 超过 3000 题上限' if len(qs) > MAX_QUESTIONS else ''
    print(f'  大小：{fmt_size(size)}{over_size} · 题量：{len(qs)} 题{over_q} · 知识卡：{knowledge_count} 张')
    print(f'  课程：{cid} · {cname}')

    labels = (
        ('packVersion', '包版本'), ('updatedAt', '内容更新'), ('author', '作者'),
        ('license', '许可'), ('minAppVersion', '最低 App'), ('packFormatVersion', 'packFormatVersion'),
    )
    bits = []
    for key, label in labels:
        v = pkg.get(key)
        if v not in (None, ''):
            bits.append(f'{label}：{v}')
    if bits:
        print('  ' + ' · '.join(bits))
    else:
        print('  包元数据：未提供（均为可选；旧 formatVersion 1 包可缺省）')
    if pkg.get('authorUrl'):
        print(f'  作者链接：{pkg["authorUrl"]}')
    if pkg.get('homepage'):
        print(f'  主页：{pkg["homepage"]}')
    if pkg.get('credits'):
        print(f'  致谢/来源：{short_text(pkg["credits"], 160)}')
    if pkg.get('changelog') not in (None, ''):
        cl = pkg['changelog']
        if not isinstance(cl, str):
            cl = json.dumps(cl, ensure_ascii=False, sort_keys=True)
        print(f'  更新摘要：{short_text(cl, 140)}')

    # 课程级新增元数据：与包级不同/包级缺失时展示，避免重复
    c_bits = []
    for label, ck, pk in (
        ('版本', 'version', 'packVersion'), ('更新', 'updatedAt', 'updatedAt'),
        ('作者', 'author', 'author'), ('许可', 'license', 'license'),
        ('作者链接', 'authorUrl', 'authorUrl'), ('主页', 'homepage', 'homepage'),
        ('致谢/来源', 'credits', 'credits'),
    ):
        cv = course.get(ck)
        if cv not in (None, '') and str(cv) != str(pkg.get(pk) or ''):
            c_bits.append(f'{label}：{short_text(cv, 80)}')
    if c_bits:
        print('  课程元数据：' + ' · '.join(c_bits))
    aliases = course.get('idAliases')
    if isinstance(aliases, dict) and aliases:
        print(f'  旧题号别名：{len(aliases)} 条（course.idAliases，旧题号 → 新题号；可选）')

    computed = canonical_sha256(pkg)
    given = pkg.get('sha256')
    if isinstance(given, str) and given:
        if given.lower() == computed:
            print(f'  sha256：{given}（与当前内容一致；仅完整性记录）')
        else:
            print(f'  sha256：{given}')
            print(f'      ⚠️ 与当前内容不一致；当前规范值 {computed}（仅完整性提示，不会因此拒绝）')
    else:
        print(f'  sha256：未提供（可选；当前内容规范值 {computed}）')

    claims = [k for k in SELF_CLAIM_KEYS if k in pkg or k in course]
    if claims:
        print(f'  ⚠️ 检测到包内自声明字段 {claims}：不会被采信；来源由安装渠道/Registry 判定。')
    print('  来源声明：来源由安装渠道/Registry 判定，不信任包内 origin/official 自声明；')
    print('            离线手工导入=本地/未验证，官方渠道在线安装=官方来源。')
    print('  sha256：仅用于完整性/版本记录，不是官方认证、不做签名；App 不应因 sha 不匹配而拒绝。')


def read_pack_questions(course_dir):
    files = sorted(
        p for p in glob.glob(os.path.join(course_dir, '*.json'))
        if os.path.basename(p) not in ('course.json', 'knowledge.json')
    )
    questions = []
    for p in files:
        data = load_json_file(p, '题目文件')
        if not isinstance(data, list):
            print(f'{os.path.basename(p)}: 顶层不是数组（题目文件必须为 JSON 数组）', file=sys.stderr)
            sys.exit(2)
        for q in data:
            if isinstance(q, dict):
                q = dict(q)
                q.pop('course', None)
                q.pop('key', None)
                questions.append(q)
    return files, questions


def build_from_course(target, args):
    course_dir = os.path.abspath(target)
    meta_path = os.path.join(course_dir, 'course.json')
    if not os.path.exists(meta_path):
        print(f'找不到 {meta_path}', file=sys.stderr)
        sys.exit(2)
    course = load_json_file(meta_path, 'course.json')
    if not isinstance(course, dict):
        print('course.json 顶层必须是对象', file=sys.stderr)
        sys.exit(2)
    if not args.out:
        print('课程目录方式需要用 --out 指定输出文件', file=sys.stderr)
        sys.exit(2)
    fv = args.format_version if args.format_version is not None else 2

    meta = {}
    if args.meta:
        m = load_json_file(args.meta, '包元数据文件')
        if not isinstance(m, dict):
            print('--meta 文件顶层必须是对象', file=sys.stderr)
            sys.exit(2)
        ignored = [k for k in m if k not in PACK_META_KEYS and k not in ('format', 'formatVersion', 'course', 'questions', 'sha256')]
        if ignored:
            print(f'⚠️ --meta 中以下字段不在 V2.4.0 包元数据约定内，已忽略：{ignored}', file=sys.stderr)
        for k in PACK_META_KEYS:
            if k in m and m[k] is not None:
                meta[k] = m[k]
    # course.json 中的新元数据可作为包级元数据默认来源
    for pk, ck in COURSE_TO_PACK.items():
        if pk not in meta and course.get(ck) not in (None, ''):
            meta[pk] = course[ck]
    # 命令行覆盖（仅课程目录方式）
    if args.pack_version is not None:
        meta['packVersion'] = args.pack_version
    if args.updated_at is not None:
        meta['updatedAt'] = args.updated_at
    if args.changelog is not None:
        meta['changelog'] = args.changelog
    if args.min_app_version is not None:
        meta['minAppVersion'] = args.min_app_version
    if fv == 2:
        meta.setdefault('packFormatVersion', 2)
        meta.setdefault('minAppVersion', DEFAULT_MIN_APP)
    elif args.meta or args.pack_version or args.updated_at or args.changelog or args.min_app_version:
        print('⚠️ formatVersion 1 为旧格式：已忽略 --meta 与 V2 包级元数据覆盖项（不写入 V2 元数据/sha256）', file=sys.stderr)

    legacy = os.path.join(course_dir, 'knowledge.json')
    if os.path.exists(legacy):
        print('⚠️ 检测到旧 knowledge.json：作者包只使用 course.json 的 knowledge；旧文件不会写入预览包（仅内置课程兼容读取）。', file=sys.stderr)

    files, questions = read_pack_questions(course_dir)
    if not questions:
        print('没有找到题目 JSON（题目文件需为非空数组）；未生成预览包。', file=sys.stderr)
        sys.exit(2)
    if len(questions) > MAX_QUESTIONS:
        print(f'题目 {len(questions)} 道，超过单包上限 {MAX_QUESTIONS} 道；未生成预览包。', file=sys.stderr)
        sys.exit(2)

    pkg = {'format': PACK_FORMAT, 'formatVersion': fv}
    if fv == 2:
        for k in PACK_META_KEYS:
            if k in meta and meta[k] is not None:
                pkg[k] = meta[k]
    pkg['course'] = course
    pkg['questions'] = questions
    if fv == 2 and not args.no_sha:
        pkg['sha256'] = canonical_sha256(pkg)

    out_path = os.path.abspath(args.out)
    text = json.dumps(pkg, ensure_ascii=False, indent=2) + '\n'
    size = len(text.encode('utf-8'))
    if size > MAX_PACK_BYTES:
        print(f'生成的包 {fmt_size(size)} 超过单包上限 3 MB；未写入。请拆分/删减题目或资源。', file=sys.stderr)
        sys.exit(2)
    parent = os.path.dirname(out_path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write(text)

    kn = count_knowledge(course.get('knowledge'))
    print(f'已生成预览包：{out_path}（来自课程目录：{course_dir}；{len(files)} 个题目文件）')
    if fv == 1:
        print('ℹ️ formatVersion 1（旧格式）：未写入 V2 包级元数据/sha256；旧 App 可用，新 App 也兼容。')
    elif args.no_sha:
        print('ℹ️ 已按 --no-sha 省略顶层 sha256（可选）。')
    else:
        print('ℹ️ 已自动计算并写入顶层 sha256（仅完整性记录，不是官方认证）。')
    print_summary(pkg, out_path, size, kn, heading='预览包信息')
    print('ℹ️ 导入后为“本地/未验证”课程；同 id 包会替换/覆盖旧包并提示（以 V2.4.0 App 实际界面为准）；'
          '知识卡随 course.knowledge 进入包；旧 knowledge.json 不随包。')


def inspect_or_refresh_pack(target, args):
    pack_path = os.path.abspath(target)
    if any(x is not None for x in (args.meta, args.format_version, args.pack_version, args.updated_at,
                                   args.min_app_version, args.changelog)):
        print('已有 qmb-bank 包模式不支持 --meta / --format-version / 包元数据覆盖项；请直接编辑包，'
              '或只使用 --out / --no-sha。', file=sys.stderr)
        sys.exit(2)
    pkg = load_json_file(pack_path, '课程包')
    if not isinstance(pkg, dict):
        print('课程包顶层必须是对象（qmb-bank）', file=sys.stderr)
        sys.exit(2)
    if pkg.get('format') != PACK_FORMAT:
        print(f'format 必须为 "{PACK_FORMAT}"（当前 {pkg.get("format")!r}）', file=sys.stderr)
        sys.exit(2)
    if pkg.get('formatVersion') not in (1, 2):
        print(f'formatVersion 必须为 1 或 2（当前 {pkg.get("formatVersion")!r}）', file=sys.stderr)
        sys.exit(2)
    course = pkg.get('course')
    if not isinstance(course, dict):
        print('缺少 course 对象', file=sys.stderr)
        sys.exit(2)
    qs = pkg.get('questions')
    if not isinstance(qs, list):
        print('缺少 questions 数组', file=sys.stderr)
        sys.exit(2)
    fv = pkg['formatVersion']
    kn = count_knowledge(course.get('knowledge'))
    size = os.path.getsize(pack_path)

    if not args.out:
        # 只检查/预览信息，不改文件
        print_summary(pkg, pack_path, size, kn, heading='预览包信息')
        if len(qs) > MAX_QUESTIONS:
            print(f'⚠️ 题目 {len(qs)} 道，超过单包上限 {MAX_QUESTIONS} 道；App 会拒绝导入。')
        if size > MAX_PACK_BYTES:
            print('⚠️ 文件超过 3 MB 上限；App 会拒绝导入。')
        if fv == 1:
            print('ℹ️ 旧 formatVersion 1 包：兼容可导入；如需 V2 元数据/sha，请用课程目录方式生成，或直接编辑包。')
        return

    # 重新输出（可用于刷新 sha）。读入后再写，允许 --out 与输入同路径。
    out_pkg = dict(pkg)
    if args.no_sha:
        out_pkg.pop('sha256', None)
    else:
        if fv == 2:
            out_pkg['sha256'] = canonical_sha256(out_pkg)
        elif isinstance(out_pkg.get('sha256'), str):
            out_pkg['sha256'] = canonical_sha256(out_pkg)
    if len(qs) > MAX_QUESTIONS:
        print(f'题目 {len(qs)} 道，超过单包上限 {MAX_QUESTIONS} 道；未写入。', file=sys.stderr)
        sys.exit(2)
    out_path = os.path.abspath(args.out)
    text = json.dumps(out_pkg, ensure_ascii=False, indent=2) + '\n'
    out_size = len(text.encode('utf-8'))
    if out_size > MAX_PACK_BYTES:
        print(f'输出包 {fmt_size(out_size)} 超过单包上限 3 MB；未写入。', file=sys.stderr)
        sys.exit(2)
    parent = os.path.dirname(out_path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write(text)
    print(f'已刷新/输出预览包：{out_path}（来自：{pack_path}）')
    if args.no_sha:
        print('ℹ️ 已按 --no-sha 移除顶层 sha256。')
    elif fv == 2:
        print('ℹ️ 已自动计算并写入顶层 sha256（仅完整性记录，不是官方认证）。')
    elif isinstance(out_pkg.get('sha256'), str):
        print('ℹ️ 旧 formatVersion 1 包：已按当前内容重算原有 sha256；未新增 V2 元数据。')
    else:
        print('ℹ️ 旧 formatVersion 1 包：保持无 sha256（旧格式可选）；未新增 V2 元数据。')
    print_summary(out_pkg, out_path, out_size, kn, heading='预览包信息')


def main():
    ap = argparse.ArgumentParser(
        description='把课程目录打包成 qmb-bank V2.4.0 预览包，或检查/刷新已有课程包（仅标准库）'
    )
    ap.add_argument('target', nargs='?', help='课程目录（含 course.json 与题目 JSON）或已有 qmb-bank JSON 文件')
    ap.add_argument('--course', help='课程目录（等价于位置参数传目录；兼容旧用法）')
    ap.add_argument('--out', help='输出 qmb-bank JSON；已有包只检查时可省略（不写文件）')
    ap.add_argument('--meta', metavar='FILE', help='包级元数据 JSON（仅课程目录方式；覆盖从 course.json 推导的值）')
    ap.add_argument('--format-version', type=int, choices=(1, 2), default=None,
                    help='输出 formatVersion（仅课程目录方式；默认 2；1 为旧格式）')
    ap.add_argument('--no-sha', action='store_true', help='不写入顶层 sha256（V2 默认自动计算并写入；已有包输出时移除）')
    ap.add_argument('--pack-version', help='包版本（仅课程目录方式；覆盖推导值）')
    ap.add_argument('--updated-at', help='内容更新日期 YYYY-MM-DD（仅课程目录方式；覆盖推导值）')
    ap.add_argument('--min-app-version', help='最低 App 版本（仅课程目录方式；默认 2.4.0）')
    ap.add_argument('--changelog', help='更新摘要字符串（仅课程目录方式）')
    args = ap.parse_args()

    if args.course and args.target:
        ap.error('位置参数与 --course 只能指定一个')
    target = args.course or args.target
    if not target:
        ap.error('请指定课程目录或已有 qmb-bank JSON 文件（也可用 --course 指定目录）')
    if not os.path.exists(target):
        print(f'找不到：{target}', file=sys.stderr)
        sys.exit(2)
    if os.path.isdir(target):
        build_from_course(target, args)
    else:
        inspect_or_refresh_pack(target, args)


if __name__ == '__main__':
    main()
