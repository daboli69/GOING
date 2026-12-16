"""Public labels for outside sources. GOING's site and the public source-ledger branch name sources only as
"Source A", "Source B", ...; the mapping stays in STORE/posts/aliases.json on the server, never in the repository.
A new handle gets the next free letter the first time it is seen.
Usage: python3 anon.py STORE ledger IN OUT   (post ledger with handles replaced)
       python3 anon.py STORE text IN OUT     (any text file with handles replaced, e.g. REPORT.md)"""
import sys, os, json, string

def load(store):
    path = os.path.join(store, 'posts', 'aliases.json')
    return path, (json.load(open(path)) if os.path.exists(path) else {})

def alias(store, handle, A=None):
    path, A = load(store) if A is None else (os.path.join(store, 'posts', 'aliases.json'), A)
    key = (handle or '').lower()
    if key not in A:
        used = {v['id'] for v in A.values()}
        free = [c for c in string.ascii_uppercase if c not in used] + [f'A{i}' for i in range(2, 100)]
        A[key] = {'id': free[0], 'kind': 'outside source'}
        json.dump(A, open(path, 'w'), indent=1)
    return 'Source ' + A[key]['id'], A[key].get('kind', 'outside source')

if __name__ == '__main__':
    store, mode, src, dst = sys.argv[1:5]
    _, A = load(store)
    if mode == 'ledger':
        out = []
        for line in open(src):
            r = json.loads(line); r['handle'] = alias(store, r['handle'], A)[0]; out.append(json.dumps(r))
        open(dst, 'w').write('\n'.join(out) + ('\n' if out else ''))
    else:
        text = open(src).read()
        for h in sorted(A, key=len, reverse=True):
            text = text.replace(h, 'Source ' + A[h]['id'])
        open(dst, 'w').write(text)
