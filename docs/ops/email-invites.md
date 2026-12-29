# Письма-приглашения: почему не приходят и как починить

Для владельца BuildProof. Проверено 29.12.2026. Ключи и пароли сюда и в репозиторий не вносить.

## Коротко

1. **Встроенная почта Supabase не годится для клиентов.** Она отправляет письма только участникам вашей команды в Supabase и не больше 2 писем в час на весь проект. Тариф этого не меняет. На любой другой адрес она отвечает `Email address not authorized`.
2. **Форма приглашения по почте на сайте сейчас скрыта.** В сборке, которая стояла на https://build-proof-three.vercel.app 29.12.2026, нет переменной `VITE_EMAIL_GATE_OPEN`. Без неё «Люди» предлагают рабочему ссылку, а вход по коду из письма выключен.
3. Нужны оба шага, в таком порядке: свой SMTP (раздел 3), затем `VITE_EMAIL_GATE_OPEN=true` (раздел 4).

Точную причину сбоя с 22.12 покажет только журнал Supabase (раздел 1). Из кода её не видно: `api/invite.ts` на любой отказ почты отвечает одинаково, `invite_failed`.

Файл `api/invite.ts` менялся 25.12 (язык письма, код «только чтение», запрет роли «клиент»). Сам вызов отправки остался прежним.

## 1. Посмотреть журнал

1. Откройте https://supabase.com/dashboard и проект BuildProof.
2. Слева **Logs**, тип журнала **Auth**.
3. Выберите период, например с 21.12. На бесплатном тарифе старые записи могут быть уже удалены.
4. Не нашли? Отправьте одно пробное приглашение и сразу обновите журнал.
5. Ищите `invite` или текст ошибки:

| В журнале | Что это значит | Что делать |
|---|---|---|
| `email_address_not_authorized`, `Email address not authorized` | Встроенная почта, адрес не из вашей команды | Раздел 3 |
| `over_email_send_rate_limit`, код 429 | Исчерпан лимит писем в час | Раздел 3, затем поднять лимит |
| `email_exists`, код 422 | У адреса уже есть аккаунт | Добавить человека из «Уже работают у вас» или взять другой адрес |
| `email_address_invalid` | Тестовый или неверный адрес | Проверить адрес |
| Ошибка SMTP: `535`, `authentication failed` | Неверный логин или ключ SMTP | Проверить ключ в разделе 3 |
| Ошибок нет, `/invite` отвечает 200 | Supabase письмо отдал | Искать в «Спаме» и в журнале Resend или Brevo |
| Записей `/invite` нет вообще | Запрос не дошёл до почты | Проверить, видна ли форма (раздел 4) |

## 2. Лимиты

| | Встроенная почта | Свой SMTP |
|---|---|---|
| Кому | Только команде проекта в Supabase | Любому адресу |
| Писем в час на проект | 2, изменить нельзя | 30 после включения, можно изменить |
| Где менять | — | **Authentication → Rate Limits** |

Лимит общий для приглашений, кодов входа и сброса пароля. Кроме него у BuildProof есть свой: 20 приглашений в час на фирму. Неудачные попытки тоже считаются.

У почтового сервиса есть собственный лимит. Resend, бесплатный тариф: 100 писем в день и 3000 в месяц. У Brevo посмотрите лимит в своём кабинете.

## 3. Подключить свой SMTP

Нужен **свой домен** с доступом к DNS. Адрес `…vercel.app` не подойдёт, `@gmail.com` в роли отправителя тоже. Выберите один сервис.

### 3а. Домен и ключ в Resend

1. Зарегистрируйтесь на https://resend.com.
2. **Domains → Add Domain**. Лучше поддомен, например `mail.ваш-домен.ee`.
3. Скопируйте показанные записи DNS (SPF, DKIM) в панель регистратора домена.
4. Дождитесь статуса **Verified**.
5. **API Keys → Create API Key**, право только на отправку. Ключ показывается один раз: сохраните его в менеджере паролей.

### 3б. Или домен и ключ в Brevo

1. Зарегистрируйтесь на https://www.brevo.com.
2. **Senders, Domains & Dedicated IPs**: добавьте домен и записи DNS, дождитесь подтверждения.
3. Создайте отправителя, например `no-reply@mail.ваш-домен.ee`.
4. **Settings → SMTP & API → SMTP → Generate SMTP key**. Нужен именно SMTP key, а не API key.

### 3в. Включить в Supabase

1. **Authentication → Emails → SMTP Settings**, включите **Enable custom SMTP**.
2. Заполните:

| Поле | Resend | Brevo |
|---|---|---|
| Sender email | `no-reply@mail.ваш-домен.ee` | `no-reply@mail.ваш-домен.ee` |
| Sender name | `BuildProof` | `BuildProof` |
| Host | `smtp.resend.com` | `smtp-relay.brevo.com` |
| Port | `465` | `587` |
| Username | `resend` | почта вашего аккаунта Brevo |
| Password | API key | SMTP key |

3. Нажмите **Save**. Ключ хранится только здесь. В Vercel и в репозитории он не нужен.
4. **Authentication → Rate Limits**: проверьте лимит писем в час. 30 хватит для начала.

### 3г. Проверить шаблон письма

BuildProof ждёт от человека **код**, а стандартное письмо Supabase содержит только ссылку.

1. **Authentication → Emails → Templates → Invite user**.
2. Вставьте содержимое `supabase/templates/invite.html`. В тексте обязательно должно быть `{{ .Token }}`.
3. Тема: `Kutse BuildProofi`.
4. Для шаблона **Magic Link** так же возьмите `supabase/templates/magic_link.html`.

### 3д. Отметить в документах

Сервис получает имена и адреса людей. Впишите его в `emailProvider` в `src/config/legal.ts`, чтобы он попал в юридические страницы.

## 4. Открыть форму на сайте

Только после проверки SMTP и шаблона.

1. Vercel → проект → **Settings → Environment Variables**.
2. Добавьте `VITE_EMAIL_GATE_OPEN` со значением `true` для Production.
3. **Deployments → Redeploy**. Без новой сборки переменная не подействует.

Она же включает вход по коду, приглашение бригадира и «Отправить код входа».

## 5. Проверить целиком

1. Пригласите себя на адрес, которого нет в команде Supabase и в BuildProof.
2. На экране: «Приглашение отправлено на …».
3. Письмо пришло, в нём есть код.
4. Откройте `/login?mode=invite`, введите почту и код.
5. Проверьте журнал Supabase и журнал Resend или Brevo.
6. Повторите с Gmail и с корпоративной почтой, посмотрите «Спам».

## 6. Пока почта не работает

- **Рабочий:** «Люди» → «Отправить ссылку рабочему» → создать ссылку → WhatsApp. Почта и аккаунт не нужны.
- **Бригадир:** ссылки нет, ему нужен аккаунт. Что для этого должен сделать Codex: `docs/ops/invite-link-codex.md`.

## Источники

- [Supabase: свой SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase: лимиты Auth](https://supabase.com/docs/guides/auth/rate-limits)
- [Supabase: коды ошибок Auth](https://supabase.com/docs/guides/auth/debugging/error-codes)
- [Supabase: шаблоны писем](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Resend: SMTP для Supabase](https://resend.com/docs/send-with-supabase-smtp)
- [Resend: лимиты](https://resend.com/docs/knowledge-base/account-quotas-and-limits)
- [Brevo: SMTP для Supabase](https://developers.brevo.com/docs/supabase-smtp-integration)
