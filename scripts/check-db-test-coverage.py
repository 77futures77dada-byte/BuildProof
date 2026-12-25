"""Require a CI-discovered pgTAP file for every migration from 016 onward."""
from pathlib import Path
import re


def validate(root: Path) -> list[str]:
    migrations = {
        int(p.name.split('_', 1)[0])
        for p in (root / 'supabase/migrations').glob('[0-9][0-9][0-9]_*.sql')
    }
    tests = root / 'supabase/tests'
    errors = []
    for number in sorted(n for n in migrations if n >= 16):
        path = tests / f'qa_{number:03d}.sql'
        if not path.is_file():
            errors.append(f'Migration {number:03d} needs supabase/tests/{path.name}')
            continue
        sql = path.read_text(encoding='utf-8')
        if not re.search(r'^select plan\([1-9][0-9]*\);', sql, re.M | re.I):
            errors.append(f'{path.name}: declare a fixed pgTAP plan')
        if not re.search(r'^select \* from finish\(\);', sql, re.M | re.I):
            errors.append(f'{path.name}: emit finish() for the TAP runner')
        if not re.search(r'^begin;', sql, re.M | re.I) or not re.search(r'rollback;\s*$', sql, re.I):
            errors.append(f'{path.name}: wrap fixtures in BEGIN/ROLLBACK')
    for path in tests.glob('qa_[0-9][0-9][0-9].sql'):
        number = int(path.stem.split('_')[1])
        if number not in migrations:
            errors.append(f'{path.name}: matching migration is not present yet')
    return errors


if __name__ == '__main__':
    problems = validate(Path(__file__).resolve().parents[1])
    if problems:
        raise SystemExit('\n'.join(problems))
    print('Database test coverage OK: every present migration >=016 has a standalone pgTAP file')
