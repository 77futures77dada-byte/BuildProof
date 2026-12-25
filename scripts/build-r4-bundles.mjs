import { readFile, writeFile } from 'node:fs/promises'

const specs = [['032', 'client_review_privacy', 7], ['033', 'issue_author_roles', 8], ['034', 'demo_reseed_contract', 13], ['035', 'validated_photo_uploads', 6]]
for (const [number, slug, expected] of specs) {
  const migration = (await readFile(`supabase/migrations/${number}_${slug}.sql`, 'utf8')).replaceAll('\r\n', '\n')
  const test = (await readFile(`supabase/tests/qa_${number}.sql`, 'utf8')).replaceAll('\r\n', '\n')
  if (!test.includes(`select plan(${expected});`) || [...test.matchAll(/^select (?:is|ok|throws_ok|lives_ok|results_eq)\(/gm)].length !== expected)
    throw new Error(`${number}: assertion count must match the reviewed fixed plan ${expected}`)
  const body = test.replace(/^begin;\s*/, '').replace(/rollback;\s*$/, '')
    .replace(/^select (?=(?:plan|is|ok|throws_ok|lives_ok|results_eq)\()/gm, 'insert into pg_temp._r4_tap(line) select ')
    .replace('select * from finish();', 'insert into pg_temp._r4_tap(line) select * from finish();')
  const apply = `-- ${number}: run after the preceding migration. Atomic and idempotent. No seed execution.\nbegin;\n${migration}\ncommit;\n`
  const editor = `-- ${number}: SQL Editor as postgres, after the preceding APPLY.
-- Both outcomes intentionally raise an exception, rolling back migration and fixtures.
-- Success is exactly "${number} PASSED / ПРОШЛО: ${expected}/${expected}". Any other error is a failure.
begin;
${migration}
do $editor$
declare v_lines text[]; v_line text; v_ok int:=0; v_bad int:=0; v_plans int:=0; v_detail text:=''; v_runtime text;
begin
  begin
    create temp table _r4_tap(seq bigint generated always as identity,line text not null) on commit drop;
    grant insert on pg_temp._r4_tap to authenticated,anon,service_role;
    grant usage on sequence pg_temp._r4_tap_seq_seq to authenticated,anon,service_role;
    execute $test_body$
${body}
$test_body$;
    select array_agg(line order by seq) into v_lines from pg_temp._r4_tap;
    raise exception using errcode='Z0032',message='rollback test fixtures';
  exception when others then
    if sqlstate<>'Z0032' then v_runtime:=sqlstate||': '||sqlerrm; end if;
  end;
  if v_runtime is not null then raise exception '${number} FAILED / УПАЛО: %. Ничего не сохранено.',v_runtime; end if;
  foreach v_line in array coalesce(v_lines,array[]::text[]) loop
    if v_line='1..${expected}' then v_plans:=v_plans+1;
    elsif v_line ~ '^ok [0-9]+' then v_ok:=v_ok+1;
    else
      if v_line ~ '^not ok' then v_bad:=v_bad+1; end if;
      v_detail:=v_detail||E'\\n'||v_line;
    end if;
  end loop;
  if v_plans=1 and v_bad=0 and v_ok=${expected} and v_detail='' then
    raise exception '${number} PASSED / ПРОШЛО: %/${expected}. Ничего не сохранено; APPLY запускается отдельно.',v_ok;
  else
    raise exception '${number} FAILED / УПАЛО: % passed, % failed, % plans. Ничего не сохранено.%',v_ok,v_bad,v_plans,left(v_detail,10000);
  end if;
end $editor$;
rollback;
`
  for (const [file, contents] of [[`${number}_APPLY.sql`, apply], [`${number}_TEST_with_rollback.sql`, editor]]) {
    const path = `supabase/${file}`
    if (process.argv.includes('--check')) {
      if ((await readFile(path, 'utf8')).replaceAll('\r\n', '\n') !== contents) throw new Error(`${file} is stale`)
    } else await writeFile(path, contents, 'utf8')
  }
  console.log(`${number}: bundles ${process.argv.includes('--check') ? 'verified' : 'written'}, ${expected} assertions`)
}
