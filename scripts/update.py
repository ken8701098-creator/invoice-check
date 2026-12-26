"""抓財政部統一發票號碼，核對後寫入 site/numbers.json。只用 Python 內建功能。
兩個來源（XML 與官網頁面）都要讀到而且完全一致才會更新；有任何不對就不改檔案並回報失敗。"""
import json, pathlib, re, sys, time, urllib.request
import xml.etree.ElementTree as ET

BASE = 'https://invoice.etax.nat.gov.tw/'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'site' / 'numbers.json'


def get(name):
    err = None
    for n in range(3):
        try:
            q = urllib.request.Request(BASE + name, headers={'User-Agent': 'Mozilla/5.0 (invoice-check)', 'Cache-Control': 'no-cache'})
            with urllib.request.urlopen(q, timeout=30) as r:
                return r.read().decode('utf-8')
        except Exception as e:
            err = e
            time.sleep(5 * n)
    raise RuntimeError(f'連不到 {BASE + name}：{err}')


def period(roc, a, b, special, grand, first):
    roc, a, b = int(roc), int(a), int(b)
    if b != a + 1 or a % 2 == 0 or not 1 <= a <= 11:
        raise ValueError(f'月份不對：{a}-{b}')
    if len(first) != 3 or len({special, grand, *first}) != 5 or not all(re.fullmatch(r'\d{8}', n) for n in [special, grand, *first]):
        raise ValueError(f'{roc}年{a}-{b}月號碼格式不對：{special} {grand} {first}')
    y, m = roc + 1911, b + 5          # 開獎後次月 6 日起領三個月，到第三個月 5 日
    if m > 12:
        y, m = y + 1, m - 12
    return {'roc': roc, 'months': [a, b], 'special': special, 'grand': grand, 'first': first, 'due': [y, m, 5]}


def from_xml(text, count=2):
    out = []
    for item in ET.fromstring(text.encode('utf-8')).iter('item'):
        if len(out) == count:
            break
        t = re.search(r'(\d+)年\s*(\d+)\s*[~\-～]\s*(\d+)\s*月', item.findtext('title') or '')
        d = item.findtext('description') or ''
        if '增開' in d:
            raise ValueError('這期有增開獎項，網頁還不支援，請人工處理')
        f = {k: re.findall(r'\d{8}', v) for k, v in re.findall(r'<p>\s*(特別獎|特獎|頭獎)\s*[：:]([^<]*)</p>', d)}
        if not t or len(f.get('特別獎', [])) != 1 or len(f.get('特獎', [])) != 1:
            raise ValueError('XML 格式改了，讀不懂')
        out.append(period(*t.groups(), f['特別獎'][0], f['特獎'][0], f.get('頭獎', [])))
    if len(out) != count:
        raise ValueError('XML 期數不夠')
    return out


def from_html(text):
    t = re.search(r'class="etw-on"[^>]*title="(\d+)年(\d+)-(\d+)月中獎號碼單"', text)
    got = {}
    for name, cell in re.findall(r'<td[^>]*>\s*(特別獎|特獎|頭獎)\s*</td>\s*<td[^>]*>(.*?)</td>', text, re.S):
        nums = [re.sub(r'<[^>]*>|\s', '', p) for p in re.findall(r'<p class="etw-tbiggest[^>]*>(.*?)</p>', cell, re.S)]
        got[name] = nums
    if not t or len(got.get('特別獎', [])) != 1 or len(got.get('特獎', [])) != 1:
        raise ValueError('官網頁面格式改了，讀不懂')
    return period(*t.groups(), got['特別獎'][0], got['特獎'][0], got.get('頭獎', []))


def order(p):
    return p['roc'] * 100 + p['months'][0]


def main():
    new, old = from_xml(get('invoice.xml'))
    page = from_html(get('index.html'))
    if page != new:
        raise ValueError(f'兩個來源不一致，不更新。\nXML：{new}\n官網：{page}')
    if order(old) >= order(new):
        raise ValueError('期別順序不對')
    now = json.loads(OUT.read_text('utf-8'))
    if order(new) < order(now['periods'][-1]):
        raise ValueError('抓到的比現有的還舊，不更新')
    if now['periods'] == [old, new]:
        print('已經是最新一期：', new['roc'], '年', new['months'], '月')
        return
    now['periods'] = [old, new]
    rows = ',\n'.join('    ' + json.dumps(p, ensure_ascii=False) for p in now['periods'])
    OUT.write_text('{\n  "source": ' + json.dumps(now['source']) + ',\n  "periods": [\n' + rows + '\n  ]\n}\n', 'utf-8')
    print('更新完成：', new)


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print(f'::error::{e}')
        sys.exit(1)
