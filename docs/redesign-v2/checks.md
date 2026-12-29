# Проверка концепта и сравнение

29 декабря 2026 года, Windows, локальный Chrome. Сетевые данные подставлены тестовыми сценариями. Доступ к работающим аккаунтам, базе, Vercel и переписке компаний для этой работы не нужен. SQL проверялся чтением и статической проверкой покрытия миграций, без выполнения в Supabase.

## Снимки

Открыть [галерею](compare/index.html) локально. Снимки также доступны непосредственно в GitHub. ET и RU, обе темы, 390 × 844 и 1440 × 900. Дополнительно 360 × 844 для рабочего до и после добавления фото. Всего 72 полосы. Каждый столбец имеет исходную ширину экрана, разделители по 16 пикселей. Страницы в строке отвечают на один и тот же вопрос, демонстрационные объекты различаются.

| Экран | RU · телефон | ET · телефон | RU · десктоп | ET · десктоп |
|---|---|---|---|---|
| Первый экран | [светлая](compare/landing-ru-light-390.webp) · [тёмная](compare/landing-ru-dark-390.webp) | [светлая](compare/landing-et-light-390.webp) · [тёмная](compare/landing-et-dark-390.webp) | [светлая](compare/landing-ru-light-1440.webp) · [тёмная](compare/landing-ru-dark-1440.webp) | [светлая](compare/landing-et-light-1440.webp) · [тёмная](compare/landing-et-dark-1440.webp) |
| Роли | [светлая](compare/how-ru-light-390.webp) · [тёмная](compare/how-ru-dark-390.webp) | [светлая](compare/how-et-light-390.webp) · [тёмная](compare/how-et-dark-390.webp) | [светлая](compare/how-ru-light-1440.webp) · [тёмная](compare/how-ru-dark-1440.webp) | [светлая](compare/how-et-light-1440.webp) · [тёмная](compare/how-et-dark-1440.webp) |
| Место и работа | [светлая](compare/worker-ru-light-390.webp) · [тёмная](compare/worker-ru-dark-390.webp) | [светлая](compare/worker-et-light-390.webp) · [тёмная](compare/worker-et-dark-390.webp) | [светлая](compare/worker-ru-light-1440.webp) · [тёмная](compare/worker-ru-dark-1440.webp) | [светлая](compare/worker-et-light-1440.webp) · [тёмная](compare/worker-et-dark-1440.webp) |
| Фото и процент | [светлая](compare/report-ru-light-390.webp) · [тёмная](compare/report-ru-dark-390.webp) | [светлая](compare/report-et-light-390.webp) · [тёмная](compare/report-et-dark-390.webp) | [светлая](compare/report-ru-light-1440.webp) · [тёмная](compare/report-ru-dark-1440.webp) | [светлая](compare/report-et-light-1440.webp) · [тёмная](compare/report-et-dark-1440.webp) |
| Список объектов | [светлая](compare/owner-ru-light-390.webp) · [тёмная](compare/owner-ru-dark-390.webp) | [светлая](compare/owner-et-light-390.webp) · [тёмная](compare/owner-et-dark-390.webp) | [светлая](compare/owner-ru-light-1440.webp) · [тёмная](compare/owner-ru-dark-1440.webp) | [светлая](compare/owner-et-light-1440.webp) · [тёмная](compare/owner-et-dark-1440.webp) |
| Обзор | [светлая](compare/overview-ru-light-390.webp) · [тёмная](compare/overview-ru-dark-390.webp) | [светлая](compare/overview-et-light-390.webp) · [тёмная](compare/overview-et-dark-390.webp) | [светлая](compare/overview-ru-light-1440.webp) · [тёмная](compare/overview-ru-dark-1440.webp) | [светлая](compare/overview-et-light-1440.webp) · [тёмная](compare/overview-et-dark-1440.webp) |
| Проверка | [светлая](compare/review-ru-light-390.webp) · [тёмная](compare/review-ru-dark-390.webp) | [светлая](compare/review-et-light-390.webp) · [тёмная](compare/review-et-dark-390.webp) | [светлая](compare/review-ru-light-1440.webp) · [тёмная](compare/review-ru-dark-1440.webp) | [светлая](compare/review-et-light-1440.webp) · [тёмная](compare/review-et-dark-1440.webp) |
| Заказчик | [светлая](compare/client-ru-light-390.webp) · [тёмная](compare/client-ru-dark-390.webp) | [светлая](compare/client-et-light-390.webp) · [тёмная](compare/client-et-dark-390.webp) | [светлая](compare/client-ru-light-1440.webp) · [тёмная](compare/client-ru-dark-1440.webp) | [светлая](compare/client-et-light-1440.webp) · [тёмная](compare/client-et-dark-1440.webp) |

Дополнительные кадры v2 — [лендинг 390](compare/v2-landing-390.webp), [лендинг 1440](compare/v2-landing-1440.webp), [этаж 390](compare/v2-floor-390.webp), [этаж 1440](compare/v2-floor-1440.webp), [цена 390](compare/v2-price-390.webp), [цена 1440](compare/v2-price-1440.webp).

- Слева первый экран публичного продакшена из [предыдущего аудита](../redesign-2027-astra/audit.md). Раздел ролей и заполненные экраны продукта взяты из локальной сборки `c49c4e0` с фикстурами, без токенов настоящих пользователей.
- По центру сохранённый снимок v1 из [правой части старого сравнения](../redesign-2027-astra/compare/). Справа снимок v2. Для v2 добавление фото и подтверждение проходят в памяти одной вкладки. У рабочего используется готовый файл без обращения к камере.
- Пять демонстрационных изображений работ в [публичной папке](../../public/astra-v2/) созданы с помощью ImageGen. Фото со сходными работами могут повторяться на нескольких этажах. Стоковые иллюстрации для остальных видов работ взяты из [набора репозитория](../../supabase/seed/photos/README.md). Постер и этажи созданы в Blender.

## Как повторить

В отдельной рабочей копии без реальных ключей из корня ветки

```powershell
npm.cmd ci
$env:ALLOW_PLACEHOLDERS = '1'
$env:VITE_SUPABASE_URL = 'https://fixture.supabase.co'
$env:VITE_SUPABASE_ANON_KEY = 'fixture-anon-key'
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 5198 --strictPort
```

Во втором терминале

```powershell
node docs/redesign-v2/smoke.mjs
node docs/redesign-v2/verify.mjs --no-capture
npm.cmd run typecheck
npm.cmd run typecheck:api
npm.cmd test
npm.cmd run test:api
npm.cmd run lint
node scripts/check-contrast.mjs
node scripts/check-ru-latin.mjs
node scripts/check-demo-seeds.mjs
python scripts/check-db-test-coverage.py
node scripts/check-bundle.mjs
node scripts/check-overflow.mjs --strict-a11y
node scripts/check-lang-mix.mjs
node scripts/check-link-sheets.mjs
node scripts/check-worker-relink.mjs
$env:QA_BASE = 'http://127.0.0.1:5198'
$env:QA_DIST = 'dist'
$env:QA_CONCURRENCY = '2'
node tests/e2e/qa-2027-01/run.mjs
```

Для перезаписи изображений убрать `--no-capture`. Через `ASTRA_V2_PORT` можно указать иной локальный порт. Во время разработки существующие сценарии запускались на 5197, а финальная сборка концепта — на 5198 из отдельного каталога `node_modules/.v2preview`. Это позволяло закончить проверки существующих маршрутов во время уточнения локальных текстов и оформления v2.

## Результаты

| Проверка | Результат |
|---|---|
| TypeScript приложения и API, сборка Vite | На тестовых переменных. В prebuild проверены импорты API. В корне api/ по-прежнему 12 обработчиков. |
| Vitest и тесты API | 40 файлов приложения, 282 теста. 80 тестов API. [Новые тесты](../../src/features/concept2/model.test.ts) покрывают 18 вариантов дома, публикацию отчётов и расчёт цены, включая високосный февраль. |
| Линтер и токены | Ноль ошибок. 19 предупреждений в прежних файлах. Токены проверены отдельно, ноль нарушений. |
| Размер сборки Brotli | Лендинг 133,1 / 140 КБ, рабочий 139,1 / 145, заказчик 131,0 / 140, приложение 218,6 / 230. Предупреждение Vite о старом HouseModel больше 500 КБ до сжатия. Бюджет скрипта для него соблюдён. |
| 3D | [Проверка ассета](3d.md). WebGL2 в Chrome с программным рендерером SwiftShader. Отдельные запуски с двумя логическими ядрами и без WebGL. Без загрузки GLB на обоих запасных путях. |
| Существующие маршруты | 40 маршрутов, 640 загрузок с `--strict-a11y`. Нет ошибок переполнения, обрезки, тем, размеров, отправки и расположения элементов. |
| Управление ссылками | Четыре случая `check-link-sheets` и пять случаев `check-worker-relink` прошли. |
| Браузерная регрессия основного продукта | В [QA 2027-01](../../tests/e2e/qa-2027-01/run.mjs) прошли 306 из 306 тестов, без пропусков. Задан QA_DIST. |
| Языки и статические проверки | 19 маршрутов, 57 загрузок без смешения языков. Проверены 118 пар контраста, 1301 строка русского интерфейса, по 29 строк демонстрационных данных на каждом языке. Статическое покрытие тестами миграций начиная с 016 проверено. |
| [Переходы](smoke.mjs) | Холодный старт /w и /concept2/w без ресурсов 3D, доступность /concept, выбор кровли на 4 × 1 и 9 × 3, переход с карточки героя на окна, смена языка и переход в /access. Заявка не отправлялась. |
| [Отдельная матрица v2](verify.mjs) | 180 проверенных состояний, ET/RU/EN. Минимальный контраст проверенных текстовых пар 5,62 к 1. Нет текста меньше 17 CSS-пикселей. У раскрытых чертежей учитывается фактический масштаб SVG с поворотом. |

Проверка текста использует вычисленные браузером цвета и ближайший непрозрачный фон. Зафиксированы также ширина документа, видимые края, обрезка, загрузка изображений и доступность управления через список. Автоматический прогон и эмуляция касаний не сертифицируют полное соответствие WCAG. Остаются ручная проверка диктором, работа в перчатках на площадке, проверка физического слабого телефона и вычитка ET.

**Ограничение сборки.** Штатная переменная тестового окружения `ALLOW_PLACEHOLDERS=1` разрешает четыре оставленные владельцу записи [legal.ts](../../src/config/legal.ts) — хостинг, провайдер почты, срок по DPA и срок удаления. Для выпускной проверки без этой переменной нужны подтверждённые значения. Их нельзя получить из дизайна. Деплой не выполнялся.
