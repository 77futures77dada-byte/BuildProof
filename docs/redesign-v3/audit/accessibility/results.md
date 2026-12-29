# Замеры по экранам

LCP в мс и CLS представлены медианой и максимумом. Подробности каждого запуска находятся в JSON внутри папки версии. В столбцах «мелко», «контраст» и «фон ?» указано число текстовых элементов. Фокус — число остановок Tab с видимой по CSS обводкой или тенью из числа проверенных. Движение — активные анимации до и после reduce.

| Версия | Экран | n | LCP мед / макс | CLS мед / макс | Мин. px | Мелко / всего | Мин. контраст | Контраст < нормы | Фон ? | Фокус | Движение |
|---|---|---|---|---|---|---|---|---|---|---|---|
| prod | [access](prod/access.webp) | 3 | 7712 / 9080 | 0 / 0 | 17 | 0 / 30 | 8.14 | 0 | 0 | [8 / 8](prod/access-tab.webp) | 0 → 0 |
| prod | [contact](prod/contact.webp) | 3 | 9864 / 14652 | 0 / 0 | 18 | 0 / 22 | 7.555 | 0 | 0 | [8 / 8](prod/contact-tab.webp) | 0 → 0 |
| prod | [dpa](prod/dpa.webp) | 3 | 8608 / 11408 | 0 / 0 | 18 | 0 / 40 | 7.555 | 0 | 0 | [8 / 8](prod/dpa-tab.webp) | 0 → 0 |
| prod | [landing](prod/landing.webp) | 3 | 18068 / 27200 | 0.00554 / 0.00554 | 10.12 | 71 / 324 | 6.284 | 0 | 0 | [8 / 8](prod/landing-tab.webp) | 9 → 0 |
| prod | [privacy](prod/privacy.webp) | 3 | 5836 / 9720 | 0 / 0 | 18 | 0 / 51 | 7.555 | 0 | 0 | [8 / 8](prod/privacy-tab.webp) | 0 → 0 |
| prod | [terms](prod/terms.webp) | 3 | 7240 / 10116 | 0 / 0 | 18 | 0 / 46 | 7.555 | 0 | 0 | [8 / 8](prod/terms-tab.webp) | 0 → 0 |
| main | [client](main/client.webp) | 3 | 3304 / 6284 | 0.0004 / 0.0004 | 18 | 0 / 25 | 8.917 | 0 | 0 | [8 / 8](main/client-tab.webp) | 0 → 0 |
| main | [landing](main/landing.webp) | 3 | 3272 / 4864 | 0.00554 / 0.00554 | 10.12 | 71 / 324 | 6.329 | 0 | 0 | [8 / 8](main/landing-tab.webp) | 9 → 0 |
| main | [overview](main/overview.webp) | 3 | 5276 / 7140 | 0.09258 / 0.09258 | 18 | 0 / 66 | 8.994 | 0 | 0 | [8 / 8](main/overview-tab.webp) | 0 → 0 |
| main | [owner](main/owner.webp) | 3 | 6236 / 14292 | 0 / 0 | 18 | 0 / 34 | 8.062 | 0 | 0 | [7 / 8](main/owner-tab.webp) | 0 → 0 |
| main | [worker](main/worker.webp) | 3 | 4288 / 4700 | 0 / 0.03176 | 18 | 0 / 33 | 9.318 | 0 | 0 | [8 / 8](main/worker-tab.webp) | 0 → 0 |
| v1 | [client](v1/client.webp) | 3 | 2204 / 7672 | 0.00005 / 0.00005 | 17 | 0 / 17 | 6.66 | 0 | 0 | [7 / 8](v1/client-tab.webp) | 0 → 0 |
| v1 | [landing](v1/landing.webp) | 3 | 3988 / 13848 | 0.00091 / 0.00091 | 17 | 0 / 25 | 5.884 | 0 | 0 | [8 / 8](v1/landing-tab.webp) | 0 → 0 |
| v1 | [overview](v1/overview.webp) | 3 | 2776 / 12600 | 0.00038 / 0.00038 | 17 | 0 / 29 | 6.148 | 0 | 0 | [7 / 8](v1/overview-tab.webp) | 0 → 0 |
| v1 | [owner](v1/owner.webp) | 3 | 4312 / 4388 | 0.00047 / 0.00047 | 17 | 0 / 22 | 6.148 | 0 | 0 | [8 / 8](v1/owner-tab.webp) | 0 → 0 |
| v1 | [worker](v1/worker.webp) | 3 | 2956 / 7416 | 0.00004 / 0.00004 | 17 | 0 / 14 | 6.803 | 0 | 0 | [8 / 8](v1/worker-tab.webp) | 0 → 0 |
| v2 | [client](v2/client.webp) | 3 | 3276 / 16352 | 0.00032 / 0.00032 | 17 | 0 / 53 | 6.062 | 0 | 0 | [8 / 8](v2/client-tab.webp) | 0 → 0 |
| v2 | [landing](v2/landing.webp) | 3 | 4144 / 9100 | 0.00323 / 0.00323 | 17 | 0 / 159 | 5.889 | 0 | 0 | [8 / 8](v2/landing-tab.webp) | 0 → 0 |
| v2 | [overview](v2/overview.webp) | 3 | 2304 / 6160 | 0.00027 / 0.01547 | 17 | 0 / 47 | 5.889 | 0 | 0 | [8 / 8](v2/overview-tab.webp) | 0 → 0 |
| v2 | [owner](v2/owner.webp) | 3 | 3080 / 3304 | 0.00118 / 0.00118 | 17 | 0 / 23 | 5.889 | 0 | 0 | [8 / 8](v2/owner-tab.webp) | 0 → 0 |
| v2 | [worker](v2/worker.webp) | 3 | 3088 / 5580 | 0.00018 / 0.00018 | 17 | 0 / 11 | 5.621 | 0 | 0 | [8 / 8](v2/worker-tab.webp) | 0 → 0 |
