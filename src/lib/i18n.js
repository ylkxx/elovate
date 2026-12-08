/* Elovate — локализация: русский (исходный текст в коде), English, українська.
   Как работает: интерфейс пишется по-русски, а этот модуль переводит готовый текст в узлах
   (страница настроек, попап и всё, что расширение рисует на FACEIT внутри .fz-root).
   Ищутся известные русские фразы — целиком или кусками внутри строки, длинные раньше коротких,
   так что «Загружаю игроков… 3/10» или «Последние 30 матчей» переводятся по частям.
   Нет перевода — остаётся русский текст. */
(() => {
  const FZ = (globalThis.FZ = globalThis.FZ || {});
  // 'русский': ['English', 'Українська']
  const D = {
    // --- общее
    'Статистика': ['Stats', 'Статистика'], 'Фон': ['Background', 'Фон'], 'Тема': ['Theme', 'Тема'], 'Уровни': ['Levels', 'Рівні'],
    'Автобан': ['Auto-ban', 'Автобан'], '«Играть»': ['“Play”', '«Грати»'], 'Играть': ['Play', 'Грати'], 'Ещё': ['More', 'Ще'],
    'Все настройки': ['All settings', 'Усі налаштування'], 'Открыть настройки': ['Open settings', 'Відкрити налаштування'],
    'Elovate — настройки': ['Elovate — settings', 'Elovate — налаштування'], 'Elovate включён': ['Elovate is on', 'Elovate увімкнено'],
    'Elovate выключен': ['Elovate is off', 'Elovate вимкнено'], 'настройки сохраняются, вкладки FACEIT перезагрузятся': ['settings are kept, FACEIT tabs will reload', 'налаштування зберігаються, вкладки FACEIT перезавантажаться'],
    'открой faceit.com': ['open faceit.com', 'відкрий faceit.com'], 'Сохранено': ['Saved', 'Збережено'], 'Применить': ['Apply', 'Застосувати'],
    'Удалить': ['Delete', 'Видалити'], 'Сбросить всё': ['Reset everything', 'Скинути все'], 'Экспорт настроек': ['Export settings', 'Експорт налаштувань'],
    'Импорт…': ['Import…', 'Імпорт…'], 'Очистить кэш': ['Clear cache', 'Очистити кеш'], 'Данные': ['Data', 'Дані'], 'Вид': ['Look', 'Вигляд'],
    'Режим': ['Mode', 'Режим'], 'Пауза': ['Pause', 'Пауза'], 'Текст': ['Text', 'Текст'], 'Файл': ['File', 'Файл'], 'файл': ['file', 'файл'],
    'Аккаунт': ['Account', 'Акаунт'], 'Подключить': ['Connect', 'Підключити'], 'Отключить': ['Disconnect', 'Відключити'], 'Стиль': ['Style', 'Стиль'],
    'Демо': ['Demo', 'Демо'], 'черновик': ['draft', 'чернетка'], 'ошибка': ['error', 'помилка'], 'проверяю…': ['checking…', 'перевіряю…'],
    'авто': ['auto', 'авто'], 'сразу': ['instantly', 'одразу'], 'подсказка': ['hint', 'підказка'], 'Звук': ['Sound', 'Звук'],
    'Уведомление': ['Notification', 'Сповіщення'], 'если вкладка FACEIT в фоне': ['if the FACEIT tab is in the background', 'якщо вкладка FACEIT у фоні'],
    'Выключен': ['Off', 'Вимкнено'], 'Выключена': ['Off', 'Вимкнено'], 'Вручную': ['Manual', 'Вручну'], 'Стандартный': ['Standard', 'Стандартний'],
    'нет данных': ['no data', 'немає даних'], 'Нет данных по матчу': ['No match data', 'Немає даних про матч'], 'Не удалось загрузить данные': ['Could not load data', 'Не вдалося завантажити дані'],
    'Подожди минуту и обнови': ['Wait a minute and refresh', 'Зачекай хвилину й онови'], 'FACEIT временно ограничил запросы': ['FACEIT is rate-limiting requests for now', 'FACEIT тимчасово обмежив запити'],
    'Ключ API не подходит': ['The API key does not work', 'Ключ API не підходить'], 'Проверь его в настройках': ['Check it in the settings', 'Перевір його в налаштуваннях'],
    'Нужен FACEIT API ключ': ['A FACEIT API key is needed', 'Потрібен ключ FACEIT API'], 'Нет API ключа — статистика не загрузится': ['No API key — stats will not load', 'Немає ключа API — статистика не завантажиться'],
    'Создай бесплатный ключ на developers.faceit.com (App Studio → API keys) и вставь его в настройках расширения': ['Create a free key at developers.faceit.com (App Studio → API keys) and paste it into the extension settings', 'Створи безкоштовний ключ на developers.faceit.com (App Studio → API keys) і встав його в налаштуваннях розширення'],
    'Аккаунт определяется сам, когда ты открываешь faceit.com': ['Your account is detected automatically when you open faceit.com', 'Акаунт визначається сам, коли ти відкриваєш faceit.com'],
    // --- время и числа
    'мин назад': ['min ago', 'хв тому'], 'ч назад': ['h ago', 'год тому'], 'дн назад': ['d ago', 'дн тому'], 'дн': ['d', 'дн'],
    'день': ['day', 'день'], 'дня': ['days', 'дні'], 'дней': ['days', 'днів'], 'матч': ['match', 'матч'], 'матча': ['matches', 'матчі'], 'матчей': ['matches', 'матчів'],
    'матчей всего': ['matches total', 'матчів загалом'], '100 матчей': ['100 matches', '100 матчів'], '300 матчей': ['300 matches', '300 матчів'],
    '500 матчей': ['500 matches', '500 матчів'], '1000 матчей': ['1000 matches', '1000 матчів'], 'аккаунту': ['account age', 'акаунту'],
    // --- статистика / профиль
    'Панель статистики': ['Stats panel', 'Панель статистики'], 'Статистика игроков': ['Player stats', 'Статистика гравців'], 'Статистика матчрума': ['Match room stats', 'Статистика матчруму'],
    'Профиль игрока': ['Player profile', 'Профіль гравця'], 'Все': ['All', 'Усі'], 'Соло': ['Solo', 'Соло'], 'соло': ['solo', 'соло'], 'Пати': ['Party', 'Паті'], 'пати': ['party', 'паті'],
    'Убийства': ['Kills', 'Вбивства'], 'Смерти': ['Deaths', 'Смерті'], 'Ассисты': ['Assists', 'Асисти'], 'Мультикиллы': ['Multi-kills', 'Мультикіли'],
    'Серия': ['Streak', 'Серія'], 'Винрейт': ['Win rate', 'Вінрейт'], 'Рейтинг': ['Rating', 'Рейтинг'], 'за матч': ['per match', 'за матч'],
    'Форма': ['Form', 'Форма'], 'Карты': ['Maps', 'Карти'], 'Карта': ['Map', 'Карта'], 'Последние матчи': ['Recent matches', 'Останні матчі'],
    'Последние': ['Last', 'Останні'], 'матчи · WR · K/D': ['matches · WR · K/D', 'матчі · WR · K/D'], 'нет данных по картам': ['no map data', 'немає даних по картах'],
    'Нет матчей': ['No matches', 'Немає матчів'], 'Соло-матчей среди последних нет': ['No solo matches among the recent ones', 'Соло-матчів серед останніх немає'],
    'Матчей в пати среди последних нет': ['No party matches among the recent ones', 'Матчів у паті серед останніх немає'], 'Активность': ['Activity', 'Активність'],
    'Игры': ['Games', 'Ігри'], 'На FACEIT': ['On FACEIT', 'На FACEIT'], 'Загружаю статистику…': ['Loading stats…', 'Завантажую статистику…'],
    'Статистика: последние': ['Stats: last', 'Статистика: останні'], 'Учитывать матчей': ['Matches to count', 'Враховувати матчів'],
    'сколько последних матчей брать для статистики': ['how many recent matches the stats use', 'скільки останніх матчів брати для статистики'],
    'все / соло / пати, форма, карты и последние матчи': ['all / solo / party, form, maps and recent matches', 'усі / соло / паті, форма, карти й останні матчі'],
    'Убрать родные «Недавние результаты» и «Недавние матчи»': ['Hide FACEIT’s own “Recent results” and “Recent matches”', 'Прибрати рідні «Нещодавні результати» й «Нещодавні матчі»'],
    'они дублируют панель Elovate': ['they duplicate the Elovate panel', 'вони дублюють панель Elovate'], 'Компактная левая колонка': ['Compact left column', 'Компактна ліва колонка'],
    'Elo, K/D и WR прямо на странице (в режиме панели': ['Elo, K/D and WR right on the page (in panel mode', 'Elo, K/D і WR просто на сторінці (у режимі панелі'],
    'За всё время: K/D': ['All time: K/D', 'За весь час: K/D'], 'Победа': ['Win', 'Перемога'], 'Поражение': ['Loss', 'Поразка'], 'победа': ['win', 'перемога'],
    'поражение': ['loss', 'поразка'], 'ПОБЕДА': ['WIN', 'ПЕРЕМОГА'], 'ПОРАЖЕНИЕ': ['LOSS', 'ПОРАЗКА'], 'Счёт': ['Score', 'Рахунок'], 'Когда': ['When', 'Коли'],
    // --- общие матчи
    'Вы и': ['You and', 'Ви і'], 'Вы и этот игрок': ['You and this player', 'Ви і цей гравець'], 'ваших последних матчей': ['of your recent matches', 'ваших останніх матчів'],
    'Ищу ваши общие матчи…': ['Looking for your shared matches…', 'Шукаю ваші спільні матчі…'], 'Вместе': ['Together', 'Разом'], 'вместе': ['together', 'разом'],
    'Против': ['Against', 'Проти'], 'против': ['against', 'проти'], 'Твои K/D/A': ['Your K/D/A', 'Твої K/D/A'], 'Твой K/D в общих матчах': ['Your K/D in shared matches', 'Твій K/D у спільних матчах'],
    'Общих матчей не найдено. Можно увеличить глубину поиска в настройках': ['No shared matches found. You can increase the search depth in the settings', 'Спільних матчів не знайдено. Можна збільшити глибину пошуку в налаштуваннях'],
    'Просмотрено ваших матчей': ['Your matches checked', 'Переглянуто ваших матчів'], 'Где искать общие матчи': ['Where to look for shared matches', 'Де шукати спільні матчі'],
    'глубина твоей истории': ['depth of your history', 'глибина твоєї історії'], 'сколько матчей вы сыграли вместе и против': ['how many matches you played together and against each other', 'скільки матчів ви зіграли разом і проти'],
    'Войди в свой аккаунт на faceit.com — Elovate сам узнает твой ник и покажет матчи, сыгранные с этим игроком и против него': ['Sign in on faceit.com — Elovate will pick up your nickname and show the matches you played with and against this player', 'Увійди в акаунт на faceit.com — Elovate сам дізнається твій нік і покаже матчі, зіграні з цим гравцем і проти нього'],
    'Частые тиммейты': ['Frequent teammates', 'Часті тімейти'], 'Частые соперники': ['Frequent opponents', 'Часті суперники'], 'Нет повторяющихся тиммейтов': ['No repeat teammates', 'Немає тімейтів, що повторюються'],
    'Ваши тиммейты': ['Your teammates', 'Ваші тімейти'],
    // --- матчрум
    'Матчрум': ['Match room', 'Матчрум'], 'В матчруме': ['In the match room', 'У матчрумі'], 'Загружаю матч…': ['Loading match…', 'Завантажую матч…'],
    'Загружаю игроков…': ['Loading players…', 'Завантажую гравців…'], 'ср. Elo': ['avg Elo', 'сер. Elo'], 'ср': ['avg', 'сер'], 'шанс': ['chance', 'шанс'], 'шанс по Elo': ['Elo-based chance', 'шанс за Elo'],
    'Шанс победы по Elo': ['Win chance by Elo', 'Шанс перемоги за Elo'], 'примерно, по Elo обеих команд': ['roughly, from both teams’ Elo', 'приблизно, за Elo обох команд'],
    'Elo за победу и поражение': ['Elo for a win and a loss', 'Elo за перемогу й поразку'], 'ВЫ': ['YOU', 'ВИ'], 'Вы': ['You', 'Ви'], 'Команда': ['Team', 'Команда'],
    'WR команд за всё время': ['teams’ all-time WR', 'WR команд за весь час'], '— WR команд (сумма матчей': ['— teams’ WR (total matches', '— WR команд (сума матчів'],
    'Скопировать составы': ['Copy line-ups', 'Скопіювати склади'], 'Составы скопированы': ['Line-ups copied', 'Склади скопійовано'], 'Открыть панель': ['Open panel', 'Відкрити панель'],
    'Состав по пати': ['Line-up by party', 'Склад за паті'], 'кто зашёл вместе — по общим недавним матчам': ['who queued together — from shared recent matches', 'хто зайшов разом — за спільними нещодавніми матчами'],
    'K/D, винрейт, Elo и карты каждого игрока в лобби': ['K/D, win rate, Elo and maps of every player in the lobby', 'K/D, вінрейт, Elo й карти кожного гравця в лобі'],
    'Смурф-детектор': ['Smurf detector', 'Смурф-детектор'], 'мало матчей': ['few matches', 'мало матчів'], 'мало матчей + высокий K/D': ['few matches + high K/D', 'мало матчів + високий K/D'],
    'мало матчей, высокий K/D, свежий аккаунт': ['few matches, high K/D, new account', 'мало матчів, високий K/D, свіжий акаунт'], 'свежий аккаунт': ['new account', 'свіжий акаунт'],
    'быстрый рост Elo': ['fast Elo growth', 'швидкий ріст Elo'], 'Elovate · нет данных': ['Elovate · no data', 'Elovate · немає даних'],
    'Elovate: не нашёл карточки игроков — статистика в панели справа': ['Elovate: could not find the player cards — stats are in the panel on the right', 'Elovate: не знайшов картки гравців — статистика в панелі праворуч'],
    'Развернуть панель': ['Expand panel', 'Розгорнути панель'], 'Свернуть панель': ['Collapse panel', 'Згорнути панель'], 'В боковой панели': ['In the side panel', 'У бічній панелі'],
    'В карточках игроков': ['In the player cards', 'У картках гравців'], 'Сводка после матча': ['After-match summary', 'Підсумок після матчу'],
    'результат, K/D, Elo ±, новый уровень': ['result, K/D, Elo ±, new level', 'результат, K/D, Elo ±, новий рівень'], 'Новый уровень': ['New level', 'Новий рівень'],
    'Уровень понижен до': ['Level dropped to', 'Рівень знижено до'], 'Elo в одном уровне': ['Elo within one level', 'Elo в одному рівні'],
    // --- матч найден / сервер
    'Матч найден': ['Match found', 'Матч знайдено'], 'Матч найден!': ['Match found!', 'Матч знайдено!'], 'Не забудь принять матч': ['Don’t forget to accept the match', 'Не забудь прийняти матч'],
    'Принимаю автоматически…': ['Accepting automatically…', 'Приймаю автоматично…'], 'Elovate: матч принят': ['Elovate: match accepted', 'Elovate: матч прийнято'],
    'Авто-принятие матча': ['Auto-accept match', 'Автоприйняття матчу'], 'Принимать автоматически': ['Accept automatically', 'Приймати автоматично'], 'Принять': ['Accept', 'Прийняти'],
    'Сервер готов': ['Server ready', 'Сервер готовий'], 'Подключаюсь к матчу…': ['Connecting to the match…', 'Підключаюся до матчу…'], 'Автоконнект': ['Auto-connect', 'Автоконект'],
    'Автоконнект к серверу': ['Auto-connect to the server', 'Автоконект до сервера'], 'Задержка автоконнекта': ['Auto-connect delay', 'Затримка автоконекту'],
    'жмёт «Подключиться», когда сервер готов (раз на матч': ['presses “Connect” when the server is ready (once per match', 'тисне «Підключитися», коли сервер готовий (раз на матч'],
    'Zen спросит про Steam — поставь «Всегда разрешать»': ['Zen will ask about Steam — choose “Always allow”', 'Zen спитає про Steam — постав «Завжди дозволяти»'],
    'Elovate: сервер готов — подключаюсь': ['Elovate: server ready — connecting', 'Elovate: сервер готовий — підключаюся'], 'через': ['in', 'через'],
    // --- вето
    'Вето карт': ['Map veto', 'Вето карт'], 'Автобан карт': ['Map auto-ban', 'Автобан карт'], 'Банить автоматически': ['Ban automatically', 'Банити автоматично'],
    'Подсказывать (подсветка': ['Suggest (highlight', 'Підказувати (підсвітка'], 'Какую карту банить': ['Which map to ban', 'Яку карту банити'], 'Порядок банов': ['Ban order', 'Порядок банів'],
    'Сверху — баню первым. Перетаскивай или жми стрелки': ['Top is banned first. Drag or use the arrows', 'Згори — баню першою. Перетягуй або тисни стрілки'],
    'По моему списку': ['By my list', 'За моїм списком'], 'Умно — по статистике': ['Smart — by stats', 'Розумно — за статистикою'], 'по списку': ['by list', 'за списком'],
    'по статистике': ['by stats', 'за статистикою'], '«умно» — карта с наибольшим перевесом соперника по WR': ['“smart” — the map where the opponent’s WR edge is biggest', '«розумно» — карта з найбільшою перевагою суперника за WR'],
    'Задержка перед баном': ['Delay before a ban', 'Затримка перед баном'], 'когда ход не твой — ничего не нажимается': ['nothing is clicked when it is not your turn', 'коли хід не твій — нічого не натискається'],
    'Ваш ход: рекомендую бан': ['Your turn: I suggest banning', 'Ваш хід: раджу бан'], 'Elovate · бан': ['Elovate · ban', 'Elovate · бан'], 'жду вето': ['waiting for the veto', 'чекаю на вето'],
    'бан?': ['ban?', 'бан?'], 'пик': ['pick', 'пік'], 'Прятать выбывшие карты': ['Hide dropped maps', 'Ховати вибулі карти'], 'забаненные исчезают из списка вето': ['banned maps disappear from the veto list', 'забанені зникають зі списку вето'],
    'Войди в аккаунт на faceit.com — тогда будет подсказка, что банить': ['Sign in on faceit.com — then you’ll get a hint on what to ban', 'Увійди в акаунт на faceit.com — тоді буде підказка, що банити'],
    // --- «Сегодня»
    'Сегодня': ['Today', 'Сьогодні'], '«Сегодня»': ['“Today”', '«Сьогодні»'], 'Виджет «Сегодня»': ['“Today” widget', 'Віджет «Сьогодні»'],
    'матчи, W/L, Elo ± и K/D за день': ['matches, W/L, Elo ± and K/D for the day', 'матчі, W/L, Elo ± і K/D за день'], 'Сегодня ещё не играл — удачи!': ['No matches today yet — good luck!', 'Сьогодні ще не грав — успіху!'],
    'Elo на начало': ['Elo at start', 'Elo на початок'], '→ сейчас': ['→ now', '→ зараз'], 'Виджеты': ['Widgets', 'Віджети'],
    // --- страница «Играть»
    'Вид страницы «Играть»': ['“Play” page look', 'Вигляд сторінки «Грати»'], 'Как на FACEIT': ['As on FACEIT', 'Як на FACEIT'], 'Чистый фейсит': ['Clean FACEIT', 'Чистий FACEIT'],
    '«Чистый» убирает лишнее, Zero — компактный минимализм': ['“Clean” removes clutter, Zero is compact minimalism', '«Чистий» прибирає зайве, Zero — компактний мінімалізм'],
    'Без «Ладдеров»': ['No “Ladders”', 'Без «Ладерів»'], 'Шапка без миссий и медали': ['Header without missions and medal', 'Шапка без місій і медалі'], 'Страница по центру': ['Centered page', 'Сторінка по центру'],
    'Компактные типы матча': ['Compact match types', 'Компактні типи матчу'], 'три кнопки без описаний': ['three buttons, no descriptions', 'три кнопки без описів'],
    'шкала уровня на всю ширину': ['full-width level bar', 'шкала рівня на всю ширину'], 'крупнее и без пустого места снизу': ['bigger and without the empty space below', 'більше й без порожнього місця знизу'],
    'Сворачиваемая левая панель': ['Collapsible left panel', 'Згортана ліва панель'], 'кнопка ‹ у логотипа': ['the ‹ button by the logo', 'кнопка ‹ біля логотипа'],
    'Анимация поиска матча': ['Match search animation', 'Анімація пошуку матчу'], 'пульсирующий радар вместо синей плашки': ['a pulsing dot sphere instead of the blue bar', 'пульсуюча сфера замість синьої плашки'],
    'Выбрать режим': ['Choose mode', 'Вибрати режим'], 'Загружаю режимы…': ['Loading modes…', 'Завантажую режими…'], 'Ждём лидера': ['Waiting for the leader', 'Чекаємо на лідера'],
    'Настройки меняет лидер': ['The leader changes the settings', 'Налаштування змінює лідер'], 'Готов': ['Ready', 'Готовий'], 'В очереди': ['In queue', 'У черзі'], 'Поиск': ['Search', 'Пошук'],
    'Идёт матч': ['Match in progress', 'Йде матч'], 'Завершён': ['Finished', 'Завершено'], 'Отменён': ['Cancelled', 'Скасовано'], 'Чек-ин': ['Check-in', 'Чек-ін'],
    'Пик игроков': ['Player pick', 'Пік гравців'], 'Настройка сервера': ['Server setup', 'Налаштування сервера'], 'Замены': ['Substitutions', 'Заміни'], 'По инвайтам': ['By invite', 'За запрошенням'],
    'Супер матч': ['Super match', 'Супер матч'], 'суперматч': ['super match', 'суперматч'], 'стандартный матч': ['standard match', 'стандартний матч'], 'премиум матч': ['premium match', 'преміум матч'], 'Премиум': ['Premium', 'Преміум'],
    // --- уровни
    'Иконки уровней': ['Level icons', 'Іконки рівнів'], 'Свои иконки уровней на сайте': ['Custom level icons on the site', 'Свої іконки рівнів на сайті'],
    'в панелях Elovate выбранный стиль используется всегда': ['Elovate panels always use the chosen style', 'у панелях Elovate вибраний стиль використовується завжди'],
    'Картинка для каждого уровня (PNG, SVG, GIF). Пустые — «Кольцо»': ['An image for each level (PNG, SVG, GIF). Empty ones use “Ring”', 'Картинка для кожного рівня (PNG, SVG, GIF). Порожні — «Кільце»'],
    'Выше 10 уровня': ['Above level 10', 'Вище 10 рівня'], 'Уровни 11–20': ['Levels 11–20', 'Рівні 11–20'], 'после 2000': ['after 2000', 'після 2000'],
    'шкала Elovate после 2000 Elo и полоска прогресса у 10+': ['Elovate scale after 2000 Elo and a progress bar for 10+', 'шкала Elovate після 2000 Elo і смужка прогресу для 10+'],
    'У самого FACEIT после 2001 Elo всегда 10 уровень — иконки 11–20 видно у тебя и у друзей с Elovate': ['FACEIT itself stays at level 10 after 2001 Elo — icons 11–20 are seen by you and friends with Elovate', 'У самого FACEIT після 2001 Elo завжди 10 рівень — іконки 11–20 бачиш ти й друзі з Elovate'],
    '150 · 20 уровень с 3351': ['150 · level 20 from 3351', '150 · 20 рівень з 3351'], '200 · 20 уровень с 4001': ['200 · level 20 from 4001', '200 · 20 рівень з 4001'], '250 · 20 уровень с 4501': ['250 · level 20 from 4501', '250 · 20 рівень з 4501'],
    'Elovate: это иконка уровня': ['Elovate: this is a level icon', 'Elovate: це іконка рівня'], 'Elovate: запомнил иконку уровня — теперь заменяю такие везде': ['Elovate: level icon remembered — replacing these everywhere now', 'Elovate: запам’ятав іконку рівня — тепер замінюю такі всюди'],
    'Elovate: не вижу здесь цифру уровня 1–10 — кликни прямо по иконке': ['Elovate: no level number 1–10 here — click right on the icon', 'Elovate: не бачу тут цифри рівня 1–10 — клацни прямо по іконці'],
    'Elovate: у этого элемента нет классов, запомнить не получится': ['Elovate: this element has no classes, can’t remember it', 'Elovate: у цього елемента немає класів, запам’ятати не вийде'],
    'Бейджи рядом с никами': ['Badges next to nicknames', 'Бейджі біля ніків'],
    // --- тема
    'Тема FACEIT': ['FACEIT theme', 'Тема FACEIT'], 'Свой акцент вместо оранжевого': ['Your own accent instead of orange', 'Свій акцент замість помаранчевого'],
    'кнопки и подсветка FACEIT': ['FACEIT buttons and highlights', 'кнопки й підсвітка FACEIT'], 'Перекрашивать карточки': ['Recolor cards', 'Перефарбовувати картки'],
    'фоны блоков FACEIT в цвета темы': ['FACEIT block backgrounds in theme colors', 'фони блоків FACEIT у кольори теми'], 'Готовые темы': ['Ready-made themes', 'Готові теми'],
    'Авто — под цвета фона': ['Auto — match the background', 'Авто — під кольори фону'], 'По фону': ['From background', 'За фоном'], 'По картинке…': ['From an image…', 'За картинкою…'],
    'Подобрать цвета': ['Pick colors', 'Підібрати кольори'], 'Подбираю…': ['Picking…', 'Підбираю…'], 'Цвета из картинки': ['Colors from an image', 'Кольори з картинки'],
    'по текущему фону или по любой картинке': ['from the current background or any image', 'за поточним фоном або будь-якою картинкою'],
    'Загрузи фон или картинку — тут появятся её цвета': ['Upload a background or image — its colors will show up here', 'Завантаж фон або картинку — тут з’являться її кольори'],
    'клик — акцент, Shift+клик — второй акцент': ['click — accent, Shift+click — second accent', 'клік — акцент, Shift+клік — другий акцент'],
    'Не получилось достать цвета из фона': ['Could not get colors from the background', 'Не вдалося дістати кольори з фону'], '✓ Тема подобрана по фону': ['✓ Theme matched to the background', '✓ Тему підібрано за фоном'],
    'цвета акцента, карточек и текста': ['accent, card and text colors', 'кольори акценту, карток і тексту'], 'Акцент': ['Accent', 'Акцент'], 'Акцент 2': ['Accent 2', 'Акцент 2'],
    'Карточки': ['Cards', 'Картки'], 'Вторичный текст': ['Secondary text', 'Другорядний текст'], 'Свои': ['Custom', 'Свої'], 'свои': ['custom', 'свої'], '🎨 от темы': ['🎨 from theme', '🎨 від теми'],
    // --- фон
    'Фон на FACEIT': ['Background on FACEIT', 'Фон на FACEIT'], 'картинка, GIF, видео, живые обои или анимация': ['image, GIF, video, live wallpaper or animation', 'картинка, GIF, відео, живі шпалери або анімація'],
    'Свой файл / Wallpaper Engine': ['Your file / Wallpaper Engine', 'Свій файл / Wallpaper Engine'], 'Анимированный пресет': ['Animated preset', 'Анімований пресет'], 'По ссылке': ['By link', 'За посиланням'],
    'Без фона': ['No background', 'Без фону'], 'Свой фон': ['Your background', 'Свій фон'], 'Перетащи файл сюда или нажми': ['Drop a file here or click', 'Перетягни файл сюди або натисни'],
    'JPG · PNG · WebP · GIF · MP4 · WebM — до 150 МБ': ['JPG · PNG · WebP · GIF · MP4 · WebM — up to 150 MB', 'JPG · PNG · WebP · GIF · MP4 · WebM — до 150 МБ'],
    'https://…/wallpaper.gif или .mp4': ['https://…/wallpaper.gif or .mp4', 'https://…/wallpaper.gif або .mp4'], 'Нужна ссылка http(s)://': ['An http(s):// link is needed', 'Потрібне посилання http(s)://'],
    'Чтобы тема подстроилась под ссылку, сайт должен разрешать CORS — иначе загрузи файл': ['For the theme to match a link, the site must allow CORS — otherwise upload the file', 'Щоб тема підлаштувалася під посилання, сайт має дозволяти CORS — інакше завантаж файл'],
    '✓ Фон по ссылке применён': ['✓ Background from link applied', '✓ Фон за посиланням застосовано'], '✓ Фон «': ['✓ Background “', '✓ Фон «'], '» сохранён': ['” saved', '» збережено'],
    '· цвета не извлечь (сайт не даёт CORS) — для автотемы загрузи файл': ['· colors can’t be read (no CORS) — upload the file for the auto theme', '· кольори не дістати (сайт не дає CORS) — для автотеми завантаж файл'],
    '· тема подобрана под картинку': ['· theme matched to the image', '· тему підібрано під картинку'], '· тема подобрана под превью': ['· theme matched to the preview', '· тему підібрано під прев’ю'],
    'Фон выключен — сначала поставь фон': ['The background is off — set one first', 'Фон вимкнено — спершу постав фон'], 'Сохраняю файл…': ['Saving file…', 'Зберігаю файл…'], 'Сохраняю «': ['Saving “', 'Зберігаю «'],
    'Не удалось прочитать файл': ['Could not read the file', 'Не вдалося прочитати файл'], 'МБ — больше 150 МБ, возьми полегче или сожми видео': ['MB — over 150 MB, pick a lighter one or compress the video', 'МБ — більше 150 МБ, візьми легший або стисни відео'],
    '» весит': ['” weighs', '» важить'], 'МБ': ['MB', 'МБ'], 'изображение': ['image', 'зображення'], 'видео': ['video', 'відео'], 'Видео': ['Video', 'Відео'], 'Картинка': ['Image', 'Картинка'],
    'Затемнение': ['Dim', 'Затемнення'], 'Размытие': ['Blur', 'Розмиття'], 'Стекло': ['Glass', 'Скло'],
    'Хорошо читается: затемнение 45–60%, стекло 14–22px, карточки 55–75%': ['Reads well: dim 45–60%, glass 14–22px, cards 55–75%', 'Добре читається: затемнення 45–60%, скло 14–22px, картки 55–75%'],
    'Непрозрачная страница': ['Opaque page', 'Непрозора сторінка'], 'Без прозрачности Zen': ['No Zen transparency', 'Без прозорості Zen'],
    'выключает прозрачность Zen и стили Zen Internet на FACEIT': ['turns off Zen transparency and Zen Internet styles on FACEIT', 'вимикає прозорість Zen і стилі Zen Internet на FACEIT'],
    'Родной баннер на «Играть»': ['FACEIT’s banner on “Play”', 'Рідний банер на «Грати»'], 'картинка FACEIT с затемнением сверху — закрывает верх твоего фона': ['FACEIT’s image with a top fade — covers the top of your background', 'картинка FACEIT із затемненням зверху — закриває верх твого фону'],
    'Когда браузер не в фокусе': ['When the browser is not focused', 'Коли браузер не у фокусі'], 'ты в игре или в другом окне — фон не тратит ресурсы': ['you’re in game or another window — the background uses no resources', 'ти в грі чи в іншому вікні — фон не витрачає ресурси'],
    'В скрытой вкладке фон на паузе всегда. GIF браузер остановить не даёт': ['In a hidden tab the background is always paused. The browser won’t pause GIFs', 'У прихованій вкладці фон завжди на паузі. GIF браузер зупинити не дає'],
    // --- Wallpaper Engine
    'Обои': ['Wallpaper', 'Шпалери'], 'Обои из Wallpaper Engine': ['Wallpapers from Wallpaper Engine', 'Шпалери з Wallpaper Engine'], 'Выбрать папку…': ['Choose folder…', 'Вибрати папку…'],
    'выбери папку с обоями или папку одной обоины': ['pick a folder of wallpapers or a single wallpaper’s folder', 'вибери папку зі шпалерами або папку однієї шпалери'], 'Живые обои': ['Live wallpapers', 'Живі шпалери'],
    'сцены и веб-обои целиком; на слабом ПК — экономия или превью': ['scenes and web wallpapers in full; on a weak PC — eco or preview', 'сцени й веб-шпалери повністю; на слабкому ПК — економія або прев’ю'],
    'Максимум · 60 кадров/с': ['Max · 60 fps', 'Максимум · 60 кадрів/с'], 'Баланс · 30 кадров/с': ['Balanced · 30 fps', 'Баланс · 30 кадрів/с'], 'Экономия · 24 кадра/с, 75%': ['Eco · 24 fps, 75%', 'Економія · 24 кадри/с, 75%'],
    'Минимум · 15 кадров/с, 50%': ['Min · 15 fps, 50%', 'Мінімум · 15 кадрів/с, 50%'], 'Только превью': ['Preview only', 'Лише прев’ю'], 'Реакция на мышь': ['Mouse reaction', 'Реакція на мишу'],
    'параллакс и интерактивные веб-обои': ['parallax and interactive web wallpapers', 'паралакс та інтерактивні веб-шпалери'], 'Найдено обоев': ['Wallpapers found', 'Знайдено шпалер'],
    'В этой папке нет обоев Wallpaper Engine (project.json': ['No Wallpaper Engine wallpapers in this folder (project.json', 'У цій папці немає шпалер Wallpaper Engine (project.json'],
    'Сцена': ['Scene', 'Сцена'], 'Веб': ['Web', 'Веб'], 'Прил. · превью': ['App · preview', 'Застос. · прев’ю'], '· живая сцена': ['· live scene', '· жива сцена'],
    '· живые, с мышью': ['· live, with mouse', '· живі, з мишею'], '· ставится превью': ['· preview is used', '· ставиться прев’ю'], '· слишком большие': ['· too large', '· завеликі'],
    'Wallpaper Engine · сцена': ['Wallpaper Engine · scene', 'Wallpaper Engine · сцена'], 'Wallpaper Engine · веб': ['Wallpaper Engine · web', 'Wallpaper Engine · веб'],
    'живая сцена установлена': ['live scene set', 'живу сцену встановлено'], 'веб-обои установлены': ['web wallpaper set', 'веб-шпалери встановлено'],
    'превью из старой версии — выбери обои заново, чтобы они ожили': ['preview from an older version — pick the wallpaper again to bring it to life', 'прев’ю зі старої версії — вибери шпалери знову, щоб вони ожили'],
    'МБ — больше 200 МБ, такие не потяну': ['MB — over 200 MB, too big for me', 'МБ — більше 200 МБ, такі не потягну'], 'файлов)…': ['files)…', 'файлів)…'], 'файлов…': ['files…', 'файлів…'],
    'Не удалось прочитать папку': ['Could not read the folder', 'Не вдалося прочитати папку'], 'Не удалось сохранить обои': ['Could not save the wallpaper', 'Не вдалося зберегти шпалери'], 'Читаю': ['Reading', 'Читаю'],
    'тип обоев не поддерживается': ['wallpaper type not supported', 'тип шпалер не підтримується'], 'в сцене нечего рисовать': ['nothing to draw in the scene', 'у сцені нічого малювати'],
    'Где лежат обои и что поддерживается': ['Where wallpapers live and what’s supported', 'Де лежать шпалери і що підтримується'], 'Подписки из Мастерской': ['Workshop subscriptions', 'Підписки з Майстерні'],
    'В самом Wallpaper Engine: ПКМ по обоине → «Открыть в проводнике»': ['In Wallpaper Engine itself: right-click a wallpaper → “Open in Explorer”', 'У самому Wallpaper Engine: ПКМ по шпалері → «Відкрити в провіднику»'],
    'Видео и веб-обои ставятся целиком. Сцены: слои, родные эффекты, маски, частицы, анимация, тексты, часы и дата (скрипты обоев работают в песочнице). Пока без звука и аудиовизуализации. У обоев-приложений (.exe) — только превью': ['Video and web wallpapers run in full. Scenes: layers, native effects, masks, particles, animation, texts, clock and date (wallpaper scripts run in a sandbox). No sound or audio visualization yet. Application wallpapers (.exe) — preview only', 'Відео й веб-шпалери ставляться повністю. Сцени: шари, рідні ефекти, маски, частинки, анімація, тексти, годинник і дата (скрипти шпалер працюють у пісочниці). Поки без звуку й аудіовізуалізації. У шпалер-застосунків (.exe) — лише прев’ю'],
    'Настройки обоев': ['Wallpaper settings', 'Налаштування шпалер'], 'Настройки обоев ·': ['Wallpaper settings ·', 'Налаштування шпалер ·'], 'Чистый вид': ['Clean look', 'Чистий вигляд'],
    'без часов, даты, подписей и виджетов (плеер и т.п.) — только картинка и анимация': ['no clock, date, captions or widgets (player etc.) — just the picture and animation', 'без годинника, дати, підписів і віджетів (плеєр тощо) — лише картинка й анімація'],
    'Без подписи': ['Unlabeled', 'Без підпису'], 'Меняется сразу на открытых вкладках FACEIT': ['Applies right away on open FACEIT tabs', 'Змінюється одразу на відкритих вкладках FACEIT'],
    'У этих обоев нет своих настроек — остаётся «Чистый вид»': ['This wallpaper has no settings of its own — “Clean look” is still available', 'У цих шпалер немає власних налаштувань — лишається «Чистий вигляд»'],
    'Подписи неполные: обои импортированы старой версией. Выбери их в списке ещё раз — появятся родные названия': ['Labels are incomplete: imported by an older version. Pick the wallpaper in the list again to get its own names', 'Підписи неповні: шпалери імпортовано старою версією. Вибери їх у списку ще раз — з’являться рідні назви'],
    // --- клики, поиск, черновые функции
    'Elovate: узнал тебя —': ['Elovate: recognized you —', 'Elovate: впізнав тебе —'], 'Elovate: не нашёл место на странице профиля — статистика в панели справа': ['Elovate: no spot on the profile page — stats are in the panel on the right', 'Elovate: не знайшов місця на сторінці профілю — статистика в панелі праворуч'],
    'Сбросить все настройки, фон и иконки?': ['Reset all settings, background and icons?', 'Скинути всі налаштування, фон та іконки?'],
    'Мини-плеер поверх FACEIT': ['Mini player over FACEIT', 'Міні-плеєр поверх FACEIT'], 'Spotify · перетащи, чтобы сдвинуть': ['Spotify · drag to move', 'Spotify · перетягни, щоб посунути'],
    'Spotify: управление только с Premium': ['Spotify: controls need Premium', 'Spotify: керування лише з Premium'], 'Spotify: открой плеер на каком-нибудь устройстве': ['Spotify: open the player on some device', 'Spotify: відкрий плеєр на якомусь пристрої'],
    'Spotify не пускает этот аккаунт — добавь его email в Dashboard → User Management': ['Spotify won’t let this account in — add its email in Dashboard → User Management', 'Spotify не пускає цей акаунт — додай його email у Dashboard → User Management'],
    'не подключён': ['not connected', 'не підключено'], 'подключён · сейчас': ['connected · now', 'підключено · зараз'], 'подключён · сейчас ничего не играет': ['connected · nothing playing', 'підключено · зараз нічого не грає'],
    'подключён, но': ['connected, but', 'підключено, але'], 'подключён, проверяю доступ…': ['connected, checking access…', 'підключено, перевіряю доступ…'], 'жду вход в Spotify (вкладка откроется рядом)…': ['waiting for Spotify sign-in (a tab will open)…', 'чекаю на вхід у Spotify (вкладка відкриється поруч)…'],
    'вход отменён': ['sign-in cancelled', 'вхід скасовано'], 'окно входа закрыто': ['sign-in window closed', 'вікно входу закрито'], 'не дождался входа': ['sign-in timed out', 'не дочекався входу'], 'нет Client ID': ['no Client ID', 'немає Client ID'],
    'в Dashboard нет Redirect URI': ['no Redirect URI in the Dashboard', 'у Dashboard немає Redirect URI'], 'из Spotify Developer Dashboard': ['from the Spotify Developer Dashboard', 'зі Spotify Developer Dashboard'],
    'один для всех браузеров), а каждого, кто будет входить, добавь по email в User Management — пока приложение в Development mode, чужие аккаунты Spotify не пускает': ['one for all browsers), and add everyone who signs in by email in User Management — while the app is in Development mode, Spotify won’t let other accounts in', 'один для всіх браузерів), а кожного, хто входитиме, додай за email у User Management — поки застосунок у Development mode, чужі акаунти Spotify не пускає'],
    'обложка, трек, перемотка; управление нужно Premium': ['cover, track, seeking; controls need Premium', 'обкладинка, трек, перемотка; керування потребує Premium'],
    'друзья онлайн (из панели «Общение»), бегают внизу страницы; поймал — «Пригласить в команду»': ['online friends (from the “Social” panel) run along the bottom of the page; catch one — “Invite to team”', 'друзі онлайн (з панелі «Спілкування») бігають унизу сторінки; зловив — «Запросити в команду»'],
    'Друзья бегают по низу': ['Friends run along the bottom', 'Друзі бігають унизу'], '«Чаттерсы»': ['“Chatters”', '«Чатерси»'], 'Где показывать': ['Where to show', 'Де показувати'],
    'Только на экране поиска матча': ['Only on the match search screen', 'Лише на екрані пошуку матчу'], 'На всех страницах FACEIT': ['On every FACEIT page', 'На всіх сторінках FACEIT'],
    'Бегают по низу': ['Run along the bottom', 'Бігають унизу'], 'Аим-лабс: летающие шарики': ['Aim lab: flying balls', 'Аім-лабс: літаючі кульки'],
    'человечки внизу или шарики-мишени вокруг карточек пати': ['little people at the bottom or target balls around the party cards', 'чоловічки внизу або кульки-мішені навколо карток паті'],
    '«Друг в сети — позвать?»': ['“Friend online — invite?”', '«Друг у мережі — покликати?»'], 'карточка с кнопкой, когда друг заходит онлайн': ['a card with a button when a friend comes online', 'картка з кнопкою, коли друг заходить онлайн'],
    'показать бегунков без друзей онлайн — посмотреть, как выглядит': ['show runners with no friends online — to see how it looks', 'показати бігунців без друзів онлайн — подивитися, як виглядає'],
    'Позвать': ['Invite', 'Покликати'], 'в сети': ['online', 'у мережі'], 'Приглашение': ['Invite', 'Запрошення'], 'Поймай — пригласим в пати': ['Catch — we’ll invite to the party', 'Злови — запросимо в паті'],
    'Попади — пригласим в пати': ['Hit — we’ll invite to the party', 'Влуч — запросимо в паті'], 'Демо: поймал': ['Demo: caught', 'Демо: зловив'], '— тут ушло бы приглашение': ['— an invite would be sent here', '— тут пішло б запрошення'],
    'уже нельзя пригласить': ['can no longer be invited', 'вже не можна запросити'], 'Elovate: не открылась панель «Общение»': ['Elovate: the “Social” panel did not open', 'Elovate: не відкрилася панель «Спілкування»'],
    // --- подсказки и мелкие подписи на FACEIT
    'Обновить': ['Refresh', 'Оновити'], 'Закрыть': ['Close', 'Закрити'], 'Свернуть': ['Collapse', 'Згорнути'], 'Настройки Elovate': ['Elovate settings', 'Налаштування Elovate'], 'Настройки': ['Settings', 'Налаштування'],
    'Профиль': ['Profile', 'Профіль'], 'Текущая серия': ['Current streak', 'Поточна серія'], 'за всё время': ['all time', 'за весь час'], 'За всё время': ['All time', 'За весь час'],
    'Вероятно, играют вместе (пати из': ['Probably playing together (party of', 'Імовірно, грають разом (паті з'], '— по общим недавним матчам': ['— from shared recent matches', '— за спільними нещодавніми матчами'],
    'Вы играли вместе': ['You played together', 'Ви грали разом'], 'Вы играли против': ['You played against', 'Ви грали проти'], 'из': ['of', 'з'], 'на': ['on', 'на'], 'WR на': ['WR on', 'WR на'],
    '— WR команд (сумма матчей)': ['— teams’ WR (total matches)', '— WR команд (сума матчів)'], 'запас': ['buffer', 'запас'], 'твой K/D:': ['your K/D:', 'твій K/D:'], 'обычно': ['usually', 'зазвичай'],
    'последний общий матч:': ['last shared match:', 'останній спільний матч:'], 'K/D обоих в этом матче': ['Both players’ K/D in this match', 'K/D обох у цьому матчі'], 'Открыть матч': ['Open match', 'Відкрити матч'],
    'Общих матчей не найдено.': ['No shared matches found.', 'Спільних матчів не знайдено.'], 'Общих матчей не найдено': ['No shared matches found', 'Спільних матчів не знайдено'],
    'Elovate: сегодня (Elo — с первого захода за день). Перетащи, чтобы сдвинуть': ['Elovate: today (Elo since your first visit of the day). Drag to move', 'Elovate: сьогодні (Elo — з першого заходу за день). Перетягни, щоб посунути'],
    'Скрыть до перезагрузки': ['Hide until reload', 'Сховати до перезавантаження'], 'Elo на начало:': ['Elo at start:', 'Elo на початок:'], 'сейчас': ['now', 'зараз'],
    'до': ['to', 'до'], 'г.': ['y', 'р.'], 'Максимальный уровень': ['Max level', 'Максимальний рівень'], 'Уровень': ['Level', 'Рівень'],
    'Превью': ['Preview', 'Прев’ю'],
    '· сейчас включён режим «только превью»': ['· “preview only” mode is on right now', '· зараз увімкнено режим «лише прев’ю»'],
    'Elovate: обои Wallpaper Engine не запустились — оставляю превью': ['Elovate: the Wallpaper Engine wallpaper didn’t start — keeping the preview', 'Elovate: шпалери Wallpaper Engine не запустилися — лишаю прев’ю'],
    // --- 3.3.23
    'Матчи': ['Matches', 'Матчі'], 'на удачу': ['for luck', 'на удачу'], 'Сортировать по уровню': ['Sort by level', 'Сортувати за рівнем'], 'клик — проверить снова': ['click to check again', 'клік — перевірити знову'], 'сек': ['s', 'с'], 'Сервер': ['Server', 'Сервер'], 'Раскидки для этой карты': ['Nades for this map', 'Розкидки для цієї карти'],
    'Stratify — раскидки гранат': ['Stratify — grenade lineups', 'Stratify — розкидки гранат'],
    'Шапка матча без арта карты': ['Match header without map art', 'Шапка матчу без арту карти'], 'остаются команды, счёт, карта и сервер': ['teams, score, map and server stay', 'лишаються команди, рахунок, карта й сервер'],
    'Кнопка «Раскидки для этой карты»': ['“Nades for this map” button', 'Кнопка «Розкидки для цієї карти»'], 'в шапке матча, ведёт на Stratify': ['in the match header, opens Stratify', 'у шапці матчу, веде на Stratify'],
    'Античит — значок на карточке': ['Anti-cheat — badge on the card', 'Античіт — значок на картці'],
    'вместо плашки «нужно запустить античит» — пульсирующий щиток на карточке игрока': ['instead of the “launch the anti-cheat” bar — a pulsing shield on the player’s card', 'замість плашки «треба запустити античіт» — пульсуючий щиток на картці гравця'],
    'Пати из': ['Party of', 'Паті з'], 'кто зашёл вместе — цветная скобка слева от карточек': ['who queued together — a colored bracket left of the cards', 'хто зайшов разом — кольорова дужка ліворуч від карток'],
    'Игроки по уровню': ['Players by level', 'Гравці за рівнем'], 'сильнейшие сверху — в «Обзоре» (пати вместе) и в «Статистике» матча': ['strongest on top — in “Overview” (parties together) and in the match “Stats”', 'найсильніші згори — в «Огляді» (паті разом) і в «Статистиці» матчу'], 'сильнейшие сверху; пати остаются вместе': ['strongest on top; parties stay together', 'найсильніші згори; паті лишаються разом'],
    'Победы': ['Wins', 'Перемоги'], 'Карты команд': ['Team maps', 'Карти команд'], 'Равный матч': ['Even match', 'Рівний матч'], 'Небольшой перевес': ['Slight edge', 'Невелика перевага'],
    'Явный перевес': ['Clear edge', 'Явна перевага'], 'Сумма Elo команды': ['Team Elo total', 'Сума Elo команди'], 'Разница со средним Elo соперников': ['Difference from the opponents’ average Elo', 'Різниця із середнім Elo суперників'],
    'средний K/D игроков на карте, за всё время': ['players’ average K/D on the map, all time', 'середній K/D гравців на карті, за весь час'], 'WR игроков на карте, за всё время': ['players’ WR on the map, all time', 'WR гравців на карті, за весь час'],
    'Вид статистики': ['Stats look', 'Вигляд статистики'], 'полоски под карточками или плитки прямо в карточке игрока + радар карт': ['strips under the cards or tiles right in the player card + map radar', 'смужки під картками або плитки просто в картці гравця + радар карт'],
    'Полоски': ['Strips', 'Смужки'],
    // --- стили уровней и мелочи
    'Кольцо прогресса': ['Progress ring', 'Кільце прогресу'], 'Неон': ['Neon', 'Неон'], 'Гекс': ['Hex', 'Гекс'], 'Кристалл': ['Crystal', 'Кристал'], 'Щит': ['Shield', 'Щит'],
    'Орбита': ['Orbit', 'Орбіта'], 'Пиксель 8-bit': ['Pixel 8-bit', 'Піксель 8-bit'], 'Минимал': ['Minimal', 'Мінімал'], 'Кольцо темы': ['Theme ring', 'Кільце теми'],
    'Сегменты темы': ['Theme segments', 'Сегменти теми'], 'Стекло темы': ['Theme glass', 'Скло теми'], 'Гекс темы': ['Theme hex', 'Гекс теми'], 'Свои картинки': ['Custom images', 'Свої картинки'],
    'Кольцо': ['Ring', 'Кільце'], '«Кольцо»': ['“Ring”', '«Кільце»'],
    'страна, Steam, игры и активность одной карточкой; без «о себе» и гостевой книги': ['country, Steam, games and activity in one card; no “about me” or guestbook', 'країна, Steam, ігри та активність однією карткою; без «про себе» і гостьової книги'],
    'Остаются ранг, друзья и кнопка «Играть». Режим матча — стрелкой рядом с кнопкой; карты и очередь — те, что были выбраны.': ['Rank, friends and the “Play” button stay. Match mode is under the arrow next to the button; maps and queue stay as they were chosen.', 'Лишаються ранг, друзі й кнопка «Грати». Режим матчу — стрілкою біля кнопки; карти й черга — ті, що були вибрані.'],
    'Режим матча': ['Match mode', 'Режим матчу'],
    'Язык': ['Language', 'Мова'], 'Язык интерфейса': ['Interface language', 'Мова інтерфейсу'], 'Как в браузере': ['Same as browser', 'Як у браузері'],
  };

  const L = { en: 0, uk: 1 };
  let lang = 'ru', re = null;
  const pickLang = (pref) => {
    if (pref === 'ru' || pref === 'en' || pref === 'uk') return pref;
    const n = String((globalThis.navigator && navigator.language) || 'en').toLowerCase();
    return n.startsWith('uk') ? 'uk' : n.startsWith('ru') || n.startsWith('be') ? 'ru' : 'en';
  };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function build() {
    const keys = Object.keys(D).sort((a, b) => b.length - a.length);
    // границы — не буквы: «матч» не трогает «матчей», «с» не режет слова
    re = new RegExp(`(?<![\\p{L}])(?:${keys.map(esc).join('|')})(?![\\p{L}])`, 'gu');
  }
  FZ.t = (s) => {
    if (lang === 'ru' || s == null) return s;
    const str = String(s);
    if (!/[А-Яа-яЁё]/.test(str)) return str;
    if (!re) build();
    return str.replace(re, (m) => (D[m] ? D[m][L[lang]] : m));
  };
  const ATTR = ['title', 'placeholder', 'aria-label'];
  const done = new WeakMap(); // узел → текст, который мы уже поставили (украинский тоже кириллица)
  FZ.i18nTree = (root) => {
    if (lang === 'ru' || !root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const todo = [];
    while (w.nextNode()) if (/[А-Яа-яЁё]/.test(w.currentNode.nodeValue)) todo.push(w.currentNode);
    for (const n of todo) { if (done.get(n) === n.nodeValue) continue; const v = FZ.t(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; done.set(n, v); }
    if (root.querySelectorAll) for (const el of [root, ...root.querySelectorAll('[title],[placeholder],[aria-label]')]) {
      for (const a of ATTR) {
        const v = el.getAttribute && el.getAttribute(a);
        if (!v || !/[А-Яа-яЁё]/.test(v)) continue;
        const nv = FZ.t(v);
        if (nv !== v) el.setAttribute(a, nv); // только если поменялось — иначе наблюдатель зациклится
      }
    }
  };
  /* Следить за деревом. sel — только внутри этих элементов (на FACEIT: '.fz-root'), без sel — всё дерево */
  FZ.i18nWatch = (root, sel) => {
    if (lang === 'ru' || !root) return;
    const inside = (n) => !sel || !!(n.closest && n.closest(sel));
    const scan = (n) => {
      if (!n) return;
      if (n.nodeType === 3) { if (inside(n.parentElement)) FZ.i18nTree(n.parentElement); return; }
      if (n.nodeType !== 1) return;
      if (inside(n)) FZ.i18nTree(n);
      else if (sel) n.querySelectorAll(sel).forEach((x) => FZ.i18nTree(x));
    };
    scan(root);
    let q = new Set(), t = 0;
    const flush = () => { t = 0; const list = q; q = new Set(); for (const n of list) if (n.isConnected) scan(n); };
    new MutationObserver((recs) => {
      for (const r of recs) {
        if (r.type === 'childList') r.addedNodes.forEach((a) => q.add(a));
        else q.add(r.type === 'characterData' ? r.target.parentElement : r.target);
      }
      if (q.size && !t) t = requestAnimationFrame(flush);
    }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  };
  FZ.setLang = (pref) => { lang = pickLang(pref); if (globalThis.document && document.documentElement) document.documentElement.lang = lang; return lang; };
  FZ.getLang = () => lang;
  FZ.setLang('auto');
})();
