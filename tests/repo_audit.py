"""Read-only local Git inventory. Does not inspect personal content or fetch refs."""
from collections import defaultdict
from subprocess import check_output
from pathlib import Path
import sys

def git(*args):
    return check_output(['git', *args], cwd=Path(__file__).resolve().parents[1]).decode().strip()

ref = sys.argv[1] if len(sys.argv) > 1 else 'HEAD'
rev = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}')
print('Revision', rev, 'shallow', git('rev-parse', '--is-shallow-repository'))
for scope in (rev, '--all'):
    print(scope, 'commits', git('rev-list', '--count', scope),
          'reachable object bytes', git('rev-list', '--objects', '--disk-usage', scope))
groups = defaultdict(list)
sizes = {}
for entry in git('ls-tree', '-rlz', rev).rstrip('\0').split('\0'):
    head, path = entry.split('\t', 1)
    _, kind, oid, size = head.split()
    if kind == 'blob':
        groups[oid].append(path)
        sizes[path] = int(size)
print('Tracked files', len(sizes), 'uncompressed bytes', sum(sizes.values()))
for path in sorted(sizes, key=sizes.get, reverse=True)[:8]:
    print(sizes[path], path)
duplicates = [paths for paths in groups.values() if len(paths)>1]
print('Identical groups', len(duplicates))
for paths in duplicates:
    print(*paths)
