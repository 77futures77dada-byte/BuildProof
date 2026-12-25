import { readFile, writeFile } from 'node:fs/promises'

// Offline only. Kept separate from 016–030 so their reviewed bundles stay unchanged.
const migration = await readFile('supabase/migrations/031_stage_deadlines.sql', 'utf8')
const test = await readFile('supabase/tests/qa_031.sql', 'utf8')
const expected = 77 // Deliberate fixed plan: missing assertions must not turn green.
if (!test.includes(`select plan(${expected});`)) throw new Error('Review the 031 test plan')
const assertions = [...test.matchAll(/^select (?:is|ok|throws_ok|lives_ok|results_eq)\(/gm)]
if (assertions.length !== expected) throw new Error(`031 needs ${expected} assertions; found ${assertions.length}`)
if (test.split('-- EDITOR_REAPPLY_031_WITH_FIXTURES').length !== 2) throw new Error('031 reapply marker missing or duplicated')
const body = test.replace(/^begin;\s*/, '').replace(/rollback;\s*$/, '')
  // A replacement callback preserves SQL $$ delimiters literally.
  .replace('-- EDITOR_REAPPLY_031_WITH_FIXTURES', () => migration)
  .replace(/^select (?=(?:plan|is|ok|throws_ok|lives_ok|results_eq)\()/gm, 'insert into pg_temp._qa031_tap(line) select ')
  .replace('select * from finish();', 'insert into pg_temp._qa031_tap(line) select * from finish();')
const apply = `-- 031: prerequisite 030 applied. Atomic; safe to reapply. No seeds or backfills.\nbegin;\n${migration}\ncommit;\n`
const editorTest = `-- 031: prerequisite 030 applied. Run this entire file in SQL Editor as postgres.
-- PASS and FAIL both end with an INTENTIONAL SQL exception to roll everything back.
-- Success: "031 PASSED / ПРОШЛО: ${expected}/${expected}". Any other error is NOT a pass.
-- No permanent changes, no Storage/Auth API calls, no passwords.
begin;
${migration}
do $qa031$
declare
  v_lines text[];
  v_line text;
  v_ok integer := 0;
  v_bad integer := 0;
  v_plan integer := 0;
  v_detail text := '';
  v_runtime text := null;
begin
  begin
    create temp table _qa031_tap(at timestamptz default clock_timestamp(),line text not null) on commit drop;
    grant insert on pg_temp._qa031_tap to authenticated,anon;
    execute $qa031_body$
${body}
$qa031_body$;
    select array_agg(line order by at) into v_lines from pg_temp._qa031_tap;
    raise exception using errcode='Z0031',message='rollback 031 fixtures';
  exception when others then
    if sqlstate <> 'Z0031' then
      v_runtime := sqlstate || ': ' || sqlerrm;
    end if;
  end;
  -- The subtransaction above restores roles, GUCs and fixtures. Variables survive.
  if v_runtime is not null then
    raise exception '031 FAILED / УПАЛО: runtime error %. Nothing saved (rolled back).',v_runtime;
  end if;
  foreach v_line in array coalesce(v_lines,array[]::text[]) loop
    if v_line = '1..${expected}' then
      v_plan := v_plan + 1;
    end if;
    if v_line ~ '^ok [0-9]+' then
      v_ok := v_ok + 1;
    elsif v_line ~ '^not ok' then
      v_bad := v_bad + 1;
    end if;
    if v_line !~ '^ok [0-9]+' and v_line <> '1..${expected}' then
      v_detail := v_detail || E'\\n' || v_line;
    end if;
  end loop;
  if v_plan=1 and v_bad=0 and v_ok=${expected} and v_detail='' then
    raise exception '031 PASSED / ПРОШЛО: %/${expected} checks. Nothing saved (rolled back). Run 031_APPLY.sql separately when approved.',v_ok;
  else
    raise exception '031 FAILED / УПАЛО: % ok, % failed, expected ${expected}, plans %. Nothing saved (rolled back).%',v_ok,v_bad,v_plan,left(v_detail,10000);
  end if;
end $qa031$;
rollback;
`

for (const [file, contents] of [['supabase/031_APPLY.sql', apply], ['supabase/031_TEST_with_rollback.sql', editorTest]]) {
  if (process.argv.includes('--check')) {
    if ((await readFile(file, 'utf8')).replaceAll('\r\n', '\n') !== contents.replaceAll('\r\n', '\n')) {
      throw new Error(`${file} is stale; run node scripts/build-stage-deadlines-bundles.mjs`)
    }
  } else {
    await writeFile(file, contents)
  }
}
console.log(`031 bundles ${process.argv.includes('--check') ? 'match sources' : 'written'}; ${expected} planned pgTAP assertions (not executed)`)
