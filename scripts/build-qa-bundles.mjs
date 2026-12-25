import { readFile, writeFile, readdir } from 'node:fs/promises'

// SQL Editor bundles intentionally contain no psql include commands.
for (const file of (await readdir('supabase/migrations')).filter(f => /^(01[6-9]|02\d|030)_/.test(f)).sort()) {
  const number = file.slice(0, 3)
  const migration = await readFile(`supabase/migrations/${file}`, 'utf8')
  const test = (await readFile(`supabase/tests/qa_${number}.sql`, 'utf8')).replace(/^begin;\s*/, '').replace(/rollback;\s*$/, '')
  await writeFile(`supabase/${number}_APPLY.sql`, `-- Apply after the preceding numbered migration.\nbegin;\n${migration}\ncommit;\n`)
  await writeFile(`supabase/${number}_TEST_with_rollback.sql`, `-- Prerequisite: preceding numbered migration. No persistent changes.\nbegin;\n${migration}\n${test}\nrollback;\n`)
}
