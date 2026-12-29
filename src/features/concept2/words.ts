import type { Locale } from '../../i18n'
import { et } from '../landing/copy/et'
import { en } from '../landing/copy/en'
import { ru } from '../landing/copy/ru'
import type { Job } from './model'
import { REVIEW_THRESHOLD } from '../landing/demoObjects'

// Keep each short interface label next to its two translations for layout reviews.
export function words(lang: Locale) {
  function tr(est: string, rus: string, eng: string) { return lang === 'et' ? est : lang === 'ru' ? rus : eng }
  const trade = {
    structure: tr('Kandekonstruktsioon', 'Каркас', 'Structure'),
    facade: tr('Fassaad', 'Фасад', 'Facade'),
    windows: tr('Aknad', 'Окна', 'Windows'),
    balconies: tr('Rõdud', 'Балконы', 'Balconies'),
    services: tr('Tehnosüsteemid', 'Инженерные сети', 'Building services'),
    roof: tr('Katus', 'Кровля', 'Roof'),
  }
  const floor = (n: number) => tr(n + '. korrus', n + '-й этаж', 'Floor ' + n)
  const section = (s: string) => tr('Sektsioon ' + s, 'Секция ' + s, 'Section ' + s)
  return {
    lang, copy: { et, en, ru }[lang], trade, floor, section,
    location: (j: Job) => [section(j.section), floor(j.floor), trade[j.trade]].join(' · '),
    status: {
      confirmed: tr('Kinnitatud', 'Подтверждено', 'Confirmed'),
      pending: tr('Ootab kontrolli', 'Ждёт проверки', 'Awaiting review'),
      work: tr('Töös', 'В работе', 'In progress'),
      none: tr('Alustamata', 'Не начато', 'Not started'),
    },
    mode: tr('Vaheta teemat','Сменить тему','Switch theme'), menu: tr('Menüü','Меню','Menu'),
    close: tr('Sulge','Закрыть','Close'), next: tr('Järgmine versioon','Следующая версия','Next version'),
    roles: [tr('Tööline','Рабочий','Worker'), tr('Ettevõtte juht','Владелец','Owner'), tr('Tellija','Заказчик','Client')],
    eyebrow: tr('Ehitusettevõtetele','Для строительных фирм','For construction firms'),
    headline: tr('Tööde käik','Ход работ','Site progress'),
    second: tr('fotodel','на фото','in photos'),
    intro: tr('Tööline saadab lingi kaudu foto ja märgib valmiduse protsentides. Teie kontrollite aruandeid. Tellija näeb ainult kinnitatud töid.',
      'Рабочий отправляет фото и процент готовности по ссылке. Вы проверяете отчёты. Заказчик видит только подтверждённые работы.',
      'Workers send a photo and a completion percentage by link. You review the reports. Clients see only confirmed work.'),
    cta: tr('Taotle ligipääsu — 30 päeva tasuta','Запросить доступ — 30 дней бесплатно','Request access — 30 days free'),
    demo: tr('Ava demo','Открыть демо','Open demo'),
    billing: tr('Pärast prooviperioodi maksab ettevõte','После пробного периода фирма платит','After the trial, the company pays'),
    per: tr('aktiivse objekti eest kuus','за активный объект в месяц','per active site per month'),
    cap: tr('kuni 99 € + km kuus','до 99 € + НДС в месяц','up to €99 + VAT monthly'),
    free: tr('Töölistele ja tellijatele tasuta. Kaarti pole vaja.','Рабочим и заказчикам бесплатно. Без карты.','Free for workers and clients. No card needed.'),
    billingNote: tr('Kui te ei jätka tasulise paketiga, saate alates 31. päevast andmeid ainult vaadata. Jätkamiseks küsige arvet.',
      'Без оплаты с 31-го дня доступен только просмотр. Для продолжения запросите счёт.',
      'Without payment, access is read-only from day 31. Request an invoice to continue.'),
    day: tr('Aktiivseid päevi','Активных дней','Active days'),
    calculator: tr('Arvutage kuutasu','Рассчитайте платёж','Calculate your bill'),
    formula: tr('Ühe objekti päevahind on 29 € jagatud kalendripäevade arvuga kuus. Näites on kõik objektid aktiivsed samadel päevadel.',
      'День работы одного объекта стоит 29 € ÷ число календарных дней в месяце. В примере все объекты активны в одни и те же дни.',
      'The daily price per site is €29 divided by the calendar days in the month. All sites in this example are active on the same days.'),
    limits: tr('Kuni 10 objekti koos peatatud objektidega ja 50 GiB fotosid. Suurem maht kokkuleppel.',
      'До 10 объектов с учётом приостановленных и 50 ГиБ фото. Сверх этого — по договорённости.',
      'Up to 10 sites including paused sites and 50 GiB of photos. Larger volumes by agreement.'),
    vat: tr('+ km','+ НДС','+ VAT'), example: tr('Vannitoa remont · 21 päeva','Ремонт ванной · 21 день','Bathroom renovation · 21 days'),
    howTitle: tr('Üks aruanne, kolm vaadet','Один отчёт глазами трёх людей','One report, three views'),
    howIntro: tr('Tööline avab teie saadetud isikliku lingi. Ta ei pea sisestama parooli ega rakendust alla laadima.',
      ru.how.lead, 'The worker opens a personal link you send. No password or app download required.'),
    steps: [
      {
        title: tr('Foto ja tööetapi valmidus', 'Фото и готовность этапа', 'A photo and a progress update'),
        text: tr('Eelmine tööetapp on juba valitud. Suuri nuppe +10, +25 ja 100% on mugav vajutada ka kinnastega.',
          ru.how.steps[0].text, en.how.steps[0].text),
      },
      {
        title: tr('Millal tuleb aruanne üle vaadata?', 'Когда нужна проверка', 'When to review a report'),
        text: tr('Kui tööetapi valmidus kasvab üle ' + REVIEW_THRESHOLD + ' protsendipunkti, vaatate teie või töödejuhataja foto üle ja kinnitate aruande. Kuni ' + REVIEW_THRESHOLD + ' protsendipunkti suurune kasv läheb kohe arvesse. Kontrolli ootavad aruanded kuvatakse eraldi.',
          'Если готовность выросла больше чем на ' + REVIEW_THRESHOLD + ' процентных пунктов, вы или бригадир проверяете фото и подтверждаете отчёт. Прирост до ' + REVIEW_THRESHOLD + ' пунктов включительно сразу идёт в итог. Ожидающие проверки отчёты видны отдельно.',
          'If progress increases by more than ' + REVIEW_THRESHOLD + ' percentage points, you or the foreman review the photo and confirm the report. Increases of up to ' + REVIEW_THRESHOLD + ' points count immediately. Pending reports appear separately.'),
      },
      {
        title: tr('Tellija näeb kinnitatud töid', 'Заказчик видит проверенное', 'Confirmed work for the client'),
        text: tr('Teie valite, milliseid tööetappe tellijaga jagada. Oma lingi kaudu näeb tellija nende etappide kinnitatud valmidust ja fotosid.',
          ru.how.steps[2].text, 'You choose which stages to share. Clients use their link to see confirmed progress and photos for those stages.'),
      },
    ],
    setup: tr('Esimene aruanne','Первый отчёт','First report'),
    countedOnFloor: tr('Korrusel arvesse võetud', 'Учтено по этажу', 'Counted on this floor'),
    stateLine: tr('Enne kinnitamist jääb uus protsent tellija eest peitu.','До подтверждения заказчик не видит новый процент.','The new percentage stays private until confirmed.'),
    builder: tr('Kortermaja korruste kaupa','Готовность по этажам и секциям','Progress by floor and section'),
    description: tr('Valige korrus või töö liik. Teine vajutus või Esc sulgeb vaate.',
      'Выберите этаж или вид работ. Повторное нажатие или Esc вернёт элемент на место.',
      'Select a floor or trade. Select it again or press Esc to put it back.'),
    poster: tr('Kortermaja ehituse näidis','Пример строительства жилого дома','Sample apartment building under construction'),
    parts: tr('Sektsioonid ja korrused', 'Секции и этажи', 'Sections and floors'),
    reports: tr('Aruanded','Отчёты','Reports'), sites: tr('Objektid','Объекты','Sites'),
    check: tr('Kontrolli','Проверить','Review'), accept: tr('Kinnita','Подтвердить','Confirm'),
    defer: tr('Vaata hiljem','Отложить','Review later'),
    attention: tr('Vajab tähelepanu','Требует внимания','Needs attention'),
    queue: tr('Kontrollimist ootavad aruanded','Очередь проверки','Review queue'),
    empty: tr('Kõik aruanded on läbi vaadatud','Все отчёты проверены','All reports reviewed'),
    owner: tr('Omaniku vaade','К владельцу','Owner view'), client: tr('Tellija vaade','Вид заказчика','Client view'),
    clientTitle: tr('Kinnitatud tööd','Подтверждённые работы','Confirmed work'),
    visibility: tr('Siin on ainult ettevõtte kinnitatud ja teile avatud tööd. Protsent näitab tööde käiku ega ole maksmise alus.',
      'Здесь только подтверждённые фирмой и открытые вам работы. Процент показывает ход работ и не служит основанием для оплаты.',
      'Only work confirmed and shared with you by the contractor is shown. Progress is not a payment certificate.'),
    photo: tr('Näidisfoto','Демо-фото','Sample photo'), zoom: tr('Suurelt','Увеличить','Enlarge'),
    change: tr('Muuda','Изменить','Change'), pick: tr('Koht ja töö','Место и работа','Location and trade'),
    job: tr('Töö liik','Вид работы','Trade'), progress: tr('Valmidus','Готовность','Completion'),
    add: tr('Lisa näidisfoto','Добавить демо-фото','Add sample photo'),
    remove: tr('Eemalda','Убрать','Remove'), send: tr('Saada aruanne','Отправить отчёт','Send report'),
    sent: tr('Aruanne saadetud','Отчёт отправлен','Report sent'),
    local: tr('Demo jääb sellesse vahekaarti. Andmeid ei saadeta serverisse.',
      'Демо работает в этой вкладке. Данные не отправляются на сервер.',
      'This demo stays in this tab. No data goes to a server.'),
    last: tr('Viimane aruanne','Последний отчёт','Latest report'),
    noReport: tr('Aruandeid veel pole','Отчётов пока нет','No reports yet'),
    all: tr('Kõik','Все','All'), full: tr('Terve kuu','Полный месяц','Full month'),
    active: tr('Töös olevad objektid','Объекты в работе','Active sites'),
    more: tr('Näita kõiki','Показать все','Show all'),
    stageNow: tr('Arvestatud','Учтено','Counted'),
    claimed: tr('Töölise aruanne','По отчёту','Reported'),
    roleAction: tr('Vaata näidet','Посмотреть пример','See example'),
    opened: tr('Kinnitatud aruanne on tellijale nähtav.','Подтверждённый отчёт виден заказчику.','The confirmed report is visible to the client.'),
    private: tr('See töö ei ole tellijale avatud.','Эта работа скрыта от заказчика.','This trade is private.'),
  }
}
export type Words = ReturnType<typeof words>
export interface PageProps {
  t: Words
  url: (route?: string, site?: number) => string
}
