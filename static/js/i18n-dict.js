// Интерфейс сөздігі: қазақша | орысша | ағылшынша.
// Әр жол — бір мәтін. Кілт ретінде экрандағы қазақша мәтін қолданылады (бос орынсыз).
const RAW = `
Басты бет | Главная | Home
Хабарлау | Сообщить | Report
Өтініштер | Заявки | Requests
Профиль | Профиль | Profile
Шақырулар | Вызовы | Calls
Карта | Карта | Map
Бейнебақылау | Видеонаблюдение | CCTV
Статистика | Статистика | Statistics
Тапсырмалар | Задания | Tasks
Камералар | Камеры | Cameras
Басқару | Управление | Management
Пайдаланушылар | Пользователи | Users
Патрульдер | Патрули | Patrols
Оқиға түрлері | Типы происшествий | Incident types
Аудит журналы | Журнал аудита | Audit log
Жүйе мониторингі | Мониторинг системы | System monitoring
Хаттар журналы | Журнал писем | Email log
Басқа рөлмен кіру | Войти под другой ролью | Sign in as another role
Шығу | Выход | Sign out
Жүйеден шығу | Выйти из системы | Sign out
Негізгі мәзір | Главное меню | Main menu
Мобильді мәзір | Мобильное меню | Mobile menu
Қауіпсіз қоғам – бірлескен жауапкершілік | Безопасное общество – общая ответственность | Safe society – shared responsibility
Бұл бетке рұқсатыңыз жоқ | У вас нет доступа к этой странице | You don't have access to this page
Қате | Ошибка | Error
Бетті жүктеу мүмкін болмады | Не удалось загрузить страницу | Failed to load the page
Қайталау | Повторить | Retry
Сессия аяқталды. Қайта кіріңіз. | Сеанс завершён. Войдите снова. | Session ended. Please sign in again.
Серверге қосылу мүмкін болмады. Интернетті тексеріңіз. | Не удалось подключиться к серверу. Проверьте интернет. | Could not reach the server. Check your connection.
Белгісіз қате | Неизвестная ошибка | Unknown error
Жүктелуде | Загрузка | Loading
Дерек жоқ | Нет данных | No data
Іздеу... | Поиск... | Search...
Жабу | Закрыть | Close
Растау | Подтвердить | Confirm
Бас тарту | Отмена | Cancel
Сақтау | Сохранить | Save
Сақталды | Сохранено | Saved
Өзгерту | Изменить | Change
Өңдеу | Редактировать | Edit
Өшіру | Удалить | Delete
Өшірілді | Удалено | Deleted
Қосу | Добавить | Add
Жаңарту | Обновить | Refresh
Жаңартылды | Обновлено | Updated
Тазалау | Сбросить | Clear
Ашу | Открыть | Open
Көру | Просмотр | View
Жіберу | Отправить | Send
Жіберілуде... | Отправка... | Sending...
Алдыңғы | Назад | Previous
Келесі | Далее | Next
Беттер | Страницы | Pages
Бет өлшемі | Размер страницы | Page size
10 / бет | 10 / стр. | 10 / page
20 / бет | 20 / стр. | 20 / page
50 / бет | 50 / стр. | 50 / page
Сұрыптау | Сортировка | Sort
Алдымен жаңалары | Сначала новые | Newest first
Соңғы жаңартылған | Недавно обновлённые | Recently updated
Толығырақ | Подробнее | Details
Толық ақпарат | Подробнее | Full details
← Артқа | ← Назад | ← Back
Барлығы | Все | All
Барлығы → | Все → | All →
барлығы | всего | total
жаңа ғана | только что | just now
Әзірге жоқ | Пока нет | None yet
бар | есть | yes
Иә, қайтарып алу | Да, отозвать | Yes, withdraw
Жазбаны өшіруді растайсыз ба? | Подтвердить удаление записи? | Delete this record?
Міндетті өріс | Обязательное поле | Required field
Формат қате | Неверный формат | Invalid format
Email форматы қате | Неверный формат email | Invalid email format
Формат: +7XXXXXXXXXX | Формат: +7XXXXXXXXXX | Format: +7XXXXXXXXXX
Тек a-z, 0-9 және _ | Только a-z, 0-9 и _ | Only a-z, 0-9 and _
Әріп пен сан болуы керек | Нужны буквы и цифры | Must contain letters and digits
Сәйкес келмейді | Не совпадает | Doesn't match
Азамат | Гражданин | Citizen
Оператор | Оператор | Operator
102 Оператор | Оператор 102 | 102 Operator
Патруль | Патруль | Patrol
Әкімші | Администратор | Administrator
Қызметкер | Сотрудник | Officer
Жаңа | Новая | New
Қабылданды | Принята | Accepted
Тағайындалған | Назначена | Assigned
Патруль тағайындалды | Патруль назначен | Patrol assigned
Жолда | В пути | En route
Патруль жолда | Патруль в пути | Patrol en route
Оқиға орнында | На месте | On scene
Аяқталды | Завершена | Resolved
Аяқталған | Завершённые | Resolved
Қабылданбады | Отклонена | Rejected
Қайтарылды | Отозвана | Withdrawn
Жабылған | Закрытые | Closed
Қабылдау | Принять | Accept
Қабылдамау | Отклонить | Reject
Аяқтау | Завершить | Complete
Тағайындау | Назначить | Assign
Жолға шықтым | Выехал | On my way
Оқиға орнына келдім | Прибыл на место | Arrived on scene
Оқиға орнына келді | Прибыл на место | Arrived on scene
Төмен | Низкий | Low
Орташа | Средний | Medium
Жоғары | Высокий | High
Шұғыл | Срочный | Critical
Бос | Свободен | Free
Бос емес | Занят | Busy
Желіден тыс | Не в сети | Offline
Белсенді | Активен | Active
Бұғатталған | Заблокирован | Blocked
Өшірулі | Выключено | Off
Қосулы | Включено | On
Жол-көлік оқиғасы | ДТП | Traffic accident
Ұрлық | Кража | Theft
Тұрмыстық зорлық | Бытовое насилие | Domestic violence
Қоғамдық тәртіп | Общественный порядок | Public order
Кибералаяқтық | Кибермошенничество | Cyber fraud
Адам жоғалды | Пропажа человека | Missing person
Басқа | Другое | Other
Кибер | Кибер | Cyber
Көлік | Транспорт | Vehicle
Адам | Человек | Person
Үй | Дом | Home
Қалқан | Щит | Shield
Алмалы | Алмалинский | Almaly
Әуезов | Ауэзовский | Auezov
Бостандық | Бостандыкский | Bostandyk
Медеу | Медеуский | Medeu
Жетісу | Жетысуский | Zhetysu
Түрксіб | Турксибский | Turksib
Наурызбай | Наурызбайский | Nauryzbay
Алатау | Алатауский | Alatau
QAMQOR 2.0 туралы | О QAMQOR 2.0 | About QAMQOR 2.0
QAMQOR логотипі | Логотип QAMQOR | QAMQOR logo
Полицияға оқиға туралы жедел хабарлау, 102 шақыруларын өңдеу және патрульдерді үйлестіру жүйесі. | Система оперативного сообщения в полицию о происшествиях, обработки вызовов 102 и координации патрулей. | A system for reporting incidents to the police, handling 102 calls and coordinating patrols.
Геолокация | Геолокация | Geolocation
Оқиға орнын картада белгілеп, фото мен видео жіберіңіз | Отметьте место на карте и отправьте фото и видео | Mark the location on the map and send photos and videos
Жақын патруль | Ближайший патруль | Nearest patrol
Оператор ең жақын бос экипажды бірден жібереді | Оператор сразу направит ближайший свободный экипаж | The operator dispatches the nearest free crew immediately
Тікелей байланыс | Прямая связь | Direct contact
Мәртебені бақылау және оператормен чат | Отслеживание статуса и чат с оператором | Status tracking and chat with the operator
Жүйеге кіру | Вход в систему | Sign in
Email және құпиясөзді енгізіңіз | Введите email и пароль | Enter your email and password
Құпиясөз | Пароль | Password
Кіру | Войти | Sign in
Тіркелу | Регистрация | Register
Экипаж: | Экипаж: | Crew:
Демо-аккаунттар (құпиясөз: Qamqor2026): | Демо-аккаунты (пароль: Qamqor2026): | Demo accounts (password: Qamqor2026):
Кеңес: әр рөлді жеке қойындыда ашуға болады — азамат, оператор және патруль бір уақытта жұмыс істейді. | Совет: каждую роль можно открыть в отдельной вкладке — гражданин, оператор и патруль работают одновременно. | Tip: open each role in its own tab — citizen, operator and patrol can work at the same time.
Аты-жөні | ФИО | Full name
Телефон | Телефон | Phone
Кемінде 8 таңба, әріп пен сан | Минимум 8 символов, буквы и цифры | At least 8 characters, letters and digits
Құпиясөзде әріп пен сан болуы керек | Пароль должен содержать буквы и цифры | Password must contain letters and digits
Құпиясөзді қайталаңыз | Повторите пароль | Repeat password
Құпиясөздер сәйкес келмейді | Пароли не совпадают | Passwords don't match
Аккаунтыңыз бар ма? | Уже есть аккаунт? | Already have an account?
Азамат ретінде аккаунт ашыңыз | Создайте аккаунт гражданина | Create a citizen account
Құпиясөзді ұмыттыңыз ба? | Забыли пароль? | Forgot password?
Екі факторлы растау | Двухфакторное подтверждение | Two-factor verification
Authenticator қосымшасындағы 6 санды кодты енгізіңіз | Введите 6-значный код из приложения Authenticator | Enter the 6-digit code from your Authenticator app
Бұл аккаунт екі факторлы қорғаумен қосылған. Код әр 30 секунд сайын жаңарады. | Аккаунт защищён двухфакторной аутентификацией. Код обновляется каждые 30 секунд. | This account is protected by two-factor authentication. The code changes every 30 seconds.
6 саннан тұратын кодты енгізіңіз | Введите 6-значный код | Enter the 6-digit code
Растау коды | Код подтверждения | Verification code
Уақыт өтіп кетті. Қайта кіріңіз. | Время истекло. Войдите снова. | Time expired. Please sign in again.
Құпиясөзді қалпына келтіру | Восстановление пароля | Reset password
Тіркелген email-ді енгізіңіз — оған қалпына келтіру сілтемесі жіберіледі | Введите email, указанный при регистрации, — на него придёт ссылка для восстановления | Enter your registered email — we'll send a reset link to it
Сілтеме жіберу | Отправить ссылку | Send link
Жаңа құпиясөз | Новый пароль | New password
Жаңа құпиясөзді екі рет енгізіңіз | Введите новый пароль дважды | Enter the new password twice
Жаңа құпиясөзді қайталаңыз | Повторите новый пароль | Repeat new password
Сілтеме жарамсыз немесе мерзімі өтті. Жаңа сілтеме сұраңыз. | Ссылка недействительна или устарела. Запросите новую. | The link is invalid or expired. Request a new one.
Жаңа сілтеме сұрау | Запросить новую ссылку | Request a new link
Егер бұл email жүйеде тіркелген болса, оған құпиясөзді қалпына келтіру сілтемесі жіберілді. Сілтеме 30 минут жарамды. | Если этот email зарегистрирован, на него отправлена ссылка для восстановления пароля. Ссылка действует 30 минут. | If this email is registered, a password reset link has been sent to it. The link is valid for 30 minutes.
Құпиясөз өзгертілді. Енді жаңа құпиясөзбен кіріңіз. | Пароль изменён. Войдите с новым паролем. | Password changed. Sign in with your new password.
Шұғыл жағдайда — 102 | В экстренной ситуации — 102 | In an emergency — 102
Сіздің қауіпсіздігіңіз – біздің басты міндетіміз. Өмірге қауіп төнсе — бірден қоңырау шалыңыз. | Ваша безопасность — наша главная задача. При угрозе жизни — звоните сразу. | Your safety is our top priority. If life is at risk — call immediately.
102 қоңырау шалу | Позвонить 102 | Call 102
Қоңырау шалу | Позвонить | Call
WhatsApp арқылы жазу | Написать в WhatsApp | Message on WhatsApp
WhatsApp-қа өтініш нөмірі, мекенжай және карта сілтемесі автоматты түрде жазылады. | Номер заявки, адрес и ссылка на карту автоматически добавятся в сообщение WhatsApp. | The request number, address and map link are added to the WhatsApp message automatically.
Сәлеметсіз бе! Оқиға туралы хабарлағым келеді. | Здравствуйте! Хочу сообщить о происшествии. | Hello! I'd like to report an incident.
Оқиға туралы хабарлау | Сообщить о происшествии | Report an incident
Ең жақын экипаж жіберіледі | Будет направлен ближайший экипаж | The nearest crew will be dispatched
Менің өтініштерім | Мои заявки | My requests
Соңғы өтініштерім | Мои последние заявки | My recent requests
Әзірге өтініш жоқ | Заявок пока нет | No requests yet
Өтініш беру | Подать заявку | Submit request
Жаңа өтініш | Новая заявка | New request
Өтініштер 24/7 қабылданады | Заявки принимаются 24/7 | Requests are accepted 24/7
Тәулік бойы | Круглосуточно | Around the clock
Деректеріңіз қорғалған | Ваши данные защищены | Your data is protected
Құпиялылық | Конфиденциальность | Privacy
Қызмет сапасы | Качество обслуживания | Service quality
Оқиға түрі | Тип происшествия | Incident type
Оқиға түрін таңдаңыз | Выберите тип происшествия | Choose the incident type
Мекенжай | Адрес | Address
Аудан | Район | District
Сипаттама | Описание | Description
Не болды? Зардап шеккендер бар ма? Белгілері қандай? | Что произошло? Есть ли пострадавшие? Приметы? | What happened? Anyone injured? Any descriptions?
Оқиға орны | Место происшествия | Incident location
Картадан нүктені басыңыз немесе геолокацияны қолданыңыз | Нажмите на карту или используйте геолокацию | Click the map or use geolocation
Менің орным | Моё местоположение | My location
Геолокация қолжетімсіз | Геолокация недоступна | Geolocation is unavailable
Орынды анықтау мүмкін болмады | Не удалось определить местоположение | Could not determine location
Координаттар | Координаты | Coordinates
Координаттар көрсетілмеген | Координаты не указаны | No coordinates provided
Фото / видео / құжаттар | Фото / видео / документы | Photos / videos / documents
Файл қосу | Прикрепить файл | Attach file
Ең көбі 10 файл | Не более 10 файлов | Up to 10 files
Файл 10 МБ-тан үлкен | Файл больше 10 МБ | File is larger than 10 MB
Файл жүктелді | Файл загружен | File uploaded
Алматы қ., Абылай хан даңғылы, 57 | г. Алматы, пр. Абылай хана, 57 | Almaty, 57 Abylai Khan Ave
Қосымша ақпарат (міндетті емес) | Дополнительно (необязательно) | Additional info (optional)
Түсініктеме (міндетті емес) | Комментарий (необязательно) | Comment (optional)
Өтініш мәртебесі | Статус заявки | Request status
Өтініш чаты | Чат по заявке | Request chat
Оператормен байланыс | Связь с оператором | Contact the operator
Азаматпен байланыс | Связь с гражданином | Contact the citizen
Хабарлама жазу... | Напишите сообщение... | Write a message...
Хабарлама жоқ. Сұрағыңызды жазыңыз. | Сообщений нет. Напишите свой вопрос. | No messages. Write your question.
Жаңа хабарлама | Новое сообщение | New message
Азаматтан жаңа хабарлама | Новое сообщение от гражданина | New message from citizen
Хабарлама | Сообщение | Message
Өтініш жабылған, чат тек оқу режимінде. Қосымша сұрақ болса — жаңа өтініш беріңіз немесе WhatsApp арқылы жазыңыз. | Заявка закрыта, чат доступен только для чтения. Если остались вопросы — подайте новую заявку или напишите в WhatsApp. | The request is closed; chat is read-only. For further questions, submit a new request or write on WhatsApp.
Өтініш жабылған. | Заявка закрыта. | The request is closed.
Өтінішті қайтарып алу | Отозвать заявку | Withdraw request
Өтінішті қайтарып алғыңыз келе ме? | Вы хотите отозвать заявку? | Do you want to withdraw the request?
Өтініш қайтарылды | Заявка отозвана | Request withdrawn
Өтініш табылмады | Заявка не найдена | Request not found
Өтініш қабылданды | Заявка принята | Request received
Өтініш құрылды | Заявка создана | Request created
Оқиға туралы мәлімет | Сведения о происшествии | Incident details
Негізгі ақпарат | Основная информация | Main information
Оқиға орнынан материалдар | Материалы с места происшествия | Materials from the scene
Оқиға орнынан фото/видео/аудио | Фото/видео/аудио с места происшествия | Photos/videos/audio from the scene
Материал жоқ | Материалов нет | No materials
Қызмет сапасын бағалаңыз | Оцените качество обслуживания | Rate the service
Жұлдыз санын таңдаңыз | Выберите количество звёзд | Choose a star rating
Пікіріңіз (міндетті емес) | Ваш отзыв (необязательно) | Your feedback (optional)
Рахмет! | Спасибо! | Thank you!
Бағалағаныңыз үшін рахмет! | Спасибо за оценку! | Thanks for your rating!
Баға | Оценка | Rating
Мәртебе жаңартылды | Статус обновлён | Status updated
Басымдық | Приоритет | Priority
Басымдық өзгертілді | Приоритет изменён | Priority changed
Патруль тағайындау | Назначить патруль | Assign patrol
Патрульді ауыстыру | Сменить патруль | Change patrol
Патрульді шақырудан алу | Снять патруль с вызова | Remove patrol from the call
Патрульдер жоқ | Патрулей нет | No patrols
Азаматқа қоңырау | Позвонить гражданину | Call the citizen
Жақын бейнебақылау камералары | Ближайшие камеры видеонаблюдения | Nearby CCTV cameras
Камера табылмады | Камера не найдена | Camera not found
Навигация | Навигация | Navigation
Навигацияны бастау | Начать навигацию | Start navigation
102 операторы тексерді | Проверено оператором 102 | Checked by the 102 operator
PDF / Басып шығару | PDF / Печать | PDF / Print
— бекітілмеген — | — не закреплён — | — unassigned —
— белгісіз — | — неизвестно — | — unknown —
— таңдаңыз — | — выберите — | — select —
қызметкер бекітілмеген | сотрудник не закреплён | no officer assigned
102 Оператор — шақырулар | Оператор 102 — вызовы | 102 Operator — calls
Нөмір, мекенжай, сипаттама, азамат... | Номер, адрес, описание, гражданин... | Number, address, description, citizen...
Кез келген басымдық | Любой приоритет | Any priority
Кез келген мәртебе | Любой статус | Any status
Кез келген күй | Любое состояние | Any state
Барлық мәртебе | Все статусы | All statuses
Барлық аудан | Все районы | All districts
Барлық түр | Все типы | All types
Барлық рөл | Все роли | All roles
Барлық әрекет | Все действия | All actions
Сүзгіге сәйкес шақыру жоқ | Нет вызовов по фильтру | No calls match the filter
Бос патрульдер | Свободные патрули | Free patrols
Белсенді шақыру | Активный вызов | Active call
Күйі | Состояние | State
Уақыты | Время | Time
Мәртебе | Статус | Status
Түрі | Тип | Type
Күні | Дата | Date
Басталу күні | Дата начала | Start date
Аяқталу күні | Дата окончания | End date
Басталуы | Начало | From
Аяқталуы | Окончание | To
Оқиғалар | Происшествия | Incidents
Қабаттар | Слои | Layers
Бейнебақылау (CCTV) | Видеонаблюдение (CCTV) | CCTV
Карта (оқиғалар және патрульдер) | Карта (происшествия и патрули) | Map (incidents and patrols)
Карта жүктелмеді (интернет байланысын тексеріңіз). | Карта не загрузилась (проверьте интернет). | The map failed to load (check your connection).
Жылу картасы | Тепловая карта | Heatmap
Кезең | Период | Period
7 күн | 7 дней | 7 days
30 күн | 30 дней | 30 days
90 күн | 90 дней | 90 days
1 жыл | 1 год | 1 year
Аз | Мало | Few
Көп | Много | Many
Оқиға орнына жақын | Рядом с местом происшествия | Near the scene
Менің тапсырмаларым | Мои задания | My tasks
Белсенді тапсырма жоқ | Активных заданий нет | No active tasks
Аяқталған тапсырма жоқ | Завершённых заданий нет | No completed tasks
Патруль мәртебесі | Статус патруля | Patrol status
Патрульге бекітілмегенсіз | Вы не закреплены за патрулём | You are not assigned to a patrol
Оператор тағайындаған шақырулар осында бірден шығады (дыбыстық сигналмен). | Вызовы, назначенные оператором, сразу появятся здесь (со звуковым сигналом). | Calls assigned by the operator appear here instantly (with a sound alert).
Орнымды жаңарту | Обновить местоположение | Update my location
Орын жаңартылды | Местоположение обновлено | Location updated
Орын белгісіз | Местоположение неизвестно | Location unknown
Геопозицияны автоматты жіберу | Отправлять геопозицию автоматически | Send location automatically
Орналасқан жері | Местоположение | Location
🚨 Жаңа тапсырма — QAMQOR | 🚨 Новое задание — QAMQOR | 🚨 New task — QAMQOR
Бейнебақылау камералары | Камеры видеонаблюдения | CCTV cameras
Қала камералары тікелей эфирде. Әр көру рөл бойынша тексеріледі және аудит журналына жазылады. | Городские камеры в прямом эфире. Каждый просмотр проверяется по роли и записывается в журнал аудита. | City cameras live. Every view is checked by role and recorded in the audit log.
Камера коды немесе мекенжай | Код камеры или адрес | Camera code or address
Код немесе мекенжай | Код или адрес | Code or address
Бейне ағыны | Видеопоток | Video stream
Түпнұсқа ағын | Исходный поток | Original stream
Түсті режим | Цветной режим | Color mode
Түнгі ИҚ-режим | Ночной ИК-режим | Night IR mode
Режим | Режим | Mode
Толық экран | Полный экран | Full screen
Кадрды сақтау | Сохранить кадр | Save frame
Кадр сақталды | Кадр сохранён | Frame saved
Қатынас жоқ | Нет доступа | No access
Статистика және есептер | Статистика и отчёты | Statistics and reports
Жалпы оқиғалар | Всего происшествий | Total incidents
Орташа келу уақыты | Среднее время прибытия | Average arrival time
Орташа жауап уақыты | Среднее время ответа | Average response time
Азаматтардың орташа бағасы | Средняя оценка граждан | Average citizen rating
Қабылданбаған / қайтарылған | Отклонённые / отозванные | Rejected / withdrawn
Таңдалған кезеңде дерек жоқ | За выбранный период данных нет | No data for the selected period
Оқиғалардың динамикасы | Динамика происшествий | Incident trend
Оқиғалар динамикасы | Динамика происшествий | Incident trend
Аудандар бойынша | По районам | By district
Мәртебелер бойынша | По статусам | By status
Мәртебе бойынша | По статусу | By status
Алматы қ. (барлығы) | г. Алматы (все) | Almaty (all)
Excel (CSV) | Excel (CSV) | Excel (CSV)
Жауап беру уақыты бойынша есеп | Отчёт по времени реагирования | Response time report
Орташа қабылдау уақыты | Среднее время принятия | Average acceptance time
Келу уақытының медианасы | Медиана времени прибытия | Median arrival time
Кезеңдер (өтініш түскеннен бастап) | Этапы (с момента поступления заявки) | Stages (from request received)
Келу уақытының таралуы | Распределение времени прибытия | Arrival time distribution
Басымдық бойынша | По приоритету | By priority
Патрульдер бойынша | По патрулям | By patrol
Медиана | Медиана | Median
Саны | Кол-во | Count
Оператордың қабылдауы | Принятие оператором | Operator acceptance
Патрульдің тағайындалуы | Назначение патруля | Patrol assignment
Жолға шығу | Выезд | Departure
Оқиға орнына келу | Прибытие на место | Arrival on scene
Өтініштің жабылуы | Закрытие заявки | Request closed
Пайдаланушы | Пользователь | User
Пайдаланушы қосу | Добавить пользователя | Add user
Пайдаланушы құрылды | Пользователь создан | User created
Пайдаланушы өзгерді | Пользователь изменён | User updated
Аты, email, телефон... | Имя, email, телефон... | Name, email, phone...
Рөл | Роль | Role
Тіркелген | Зарегистрирован | Registered
Соңғы кіру | Последний вход | Last sign-in
Белсенді (кіруге рұқсат) | Активен (вход разрешён) | Active (can sign in)
Өз аккаунтыңыз — өзгертуге болмайды | Ваш аккаунт — изменить нельзя | Your own account — can't be changed
Патруль қосу | Добавить патруль | Add patrol
Патруль құрылды | Патруль создан | Patrol created
Патруль өзгерді | Патруль изменён | Patrol updated
Шақыру белгісі | Позывной | Call sign
Патруль №15 | Патруль №15 | Patrol #15
Ендік (lat) | Широта (lat) | Latitude (lat)
Бойлық (lng) | Долгота (lng) | Longitude (lng)
Түр қосу | Добавить тип | Add type
Оқиға түрлері (контент) | Типы происшествий (контент) | Incident types (content)
Код | Код | Code
Код (латын, a-z_) | Код (латиница, a-z_) | Code (Latin, a-z_)
Атауы (қаз.) | Название (каз.) | Name (Kazakh)
Атауы (орыс.) | Название (рус.) | Name (Russian)
Белгіше | Иконка | Icon
Әдепкі басымдық | Приоритет по умолчанию | Default priority
Камера қосу | Добавить камеру | Add camera
Ағын | Поток | Stream
Ағын URL (http/https/rtsp) | URL потока (http/https/rtsp) | Stream URL (http/https/rtsp)
http://, https:// немесе rtsp:// сілтемесі | ссылка http://, https:// или rtsp:// | an http://, https:// or rtsp:// link
Email немесе мәлімет | Email или сведения | Email or details
Әрекет | Действие | Action
Әрекеттер | Действия | Actions
Нысан | Объект | Object
Мәлімет | Сведения | Details
Сәтті кіру | Успешный вход | Successful sign-in
Сәтсіз кіру | Неудачный вход | Failed sign-in
Мәртебе өзгерді | Статус изменён | Status changed
Басымдық өзгерді | Приоритет изменён | Priority changed
Бағаланды | Оценено | Rated
Есеп экспорты | Экспорт отчёта | Report export
2FA қосылды | 2FA включена | 2FA enabled
2FA өшірілді | 2FA отключена | 2FA disabled
2FA коды сұралды | Запрошен код 2FA | 2FA code requested
2FA коды қате | Неверный код 2FA | Wrong 2FA code
Құпиясөзді қалпына келтіру сұралды | Запрошено восстановление пароля | Password reset requested
Құпиясөз қалпына келтірілді | Пароль восстановлен | Password reset
Камера қаралды | Просмотр камеры | Camera viewed
Жүйе күйі | Состояние системы | System status
Ақау | Сбой | Fault
Жұмыс уақыты | Время работы | Uptime
HTTP сұраулар (процесс іске қосылғаннан бері) | HTTP-запросы (с момента запуска) | HTTP requests (since start)
4xx қателер | Ошибки 4xx | 4xx errors
5xx қателер | Ошибки 5xx | 5xx errors
Prometheus форматындағы толық метрикалар: | Полные метрики в формате Prometheus: | Full metrics in Prometheus format:
Деректер | Данные | Data
Барлық өтініштер | Все заявки | All requests
Ашық өтініштер | Открытые заявки | Open requests
Бизнес-оқиғалар | Бизнес-события | Business events
Сәтсіз кірулер (24 сағ) | Неудачные входы (24 ч) | Failed sign-ins (24 h)
Ескерту | Предупреждение | Warning
Кімге | Кому | To
Тақырып | Тема | Subject
Email немесе тақырып | Email или тема | Email or subject
Өтініш мәртебесі | Статус заявки | Request status
Журналда | В журнале | Logged
Кезекте | В очереди | Queued
Жіберілді | Отправлено | Sent
SMTP бапталған: хаттар нақты email-ге жіберіледі. | SMTP настроен: письма отправляются на реальный email. | SMTP configured: emails are delivered for real.
SMTP бапталмаған: хаттар тек осы журналға жазылады. Нақты жіберу үшін Render-де SMTP_HOST, SMTP_USER, SMTP_PASSWORD айнымалыларын қосыңыз. | SMTP не настроен: письма только записываются в этот журнал. Для реальной отправки добавьте в Render переменные SMTP_HOST, SMTP_USER, SMTP_PASSWORD. | SMTP not configured: emails are only stored in this log. To send them for real, add SMTP_HOST, SMTP_USER and SMTP_PASSWORD in Render.
Жеке деректер | Личные данные | Personal data
Профиль сақталды | Профиль сохранён | Profile saved
Ағымдағы құпиясөз | Текущий пароль | Current password
Құпиясөзді өзгерту | Смена пароля | Change password
Құпиясөз өзгертілді | Пароль изменён | Password changed
Екі факторлы аутентификация (2FA) | Двухфакторная аутентификация (2FA) | Two-factor authentication (2FA)
Аккаунтты қосымша қорғау: кіру кезінде құпиясөзден бөлек, телефондағы қосымша беретін 6 санды код сұралады. Оператор мен әкімшіге міндетті түрде ұсынылады. | Дополнительная защита аккаунта: при входе кроме пароля запрашивается 6-значный код из приложения на телефоне. Настоятельно рекомендуется операторам и администраторам. | Extra account protection: besides the password, sign-in asks for a 6-digit code from an app on your phone. Strongly recommended for operators and administrators.
2FA қосу | Включить 2FA | Enable 2FA
2FA-ны өшіру | Отключить 2FA | Disable 2FA
Кіру кезінде құпиясөзден кейін Authenticator қосымшасындағы код сұралады. | При входе после пароля запрашивается код из приложения Authenticator. | After the password, sign-in asks for a code from the Authenticator app.
Телефонға Google Authenticator немесе Microsoft Authenticator қосымшасын орнатыңыз. | Установите на телефон Google Authenticator или Microsoft Authenticator. | Install Google Authenticator or Microsoft Authenticator on your phone.
Телефоннан ашсаңыз — батырманы басыңыз, қосымша өзі ашылады. Компьютерден — қосымшада «Кілтті енгізу» таңдап, төмендегі кілтті жазыңыз. | С телефона — нажмите кнопку, приложение откроется само. С компьютера — выберите в приложении «Ввести ключ» и введите ключ ниже. | On a phone — tap the button and the app opens. On a computer — choose "Enter a setup key" in the app and type the key below.
Қосымшада ашу | Открыть в приложении | Open in app
Көшіру | Копировать | Copy
Көшірілді | Скопировано | Copied
Қосымша көрсеткен 6 санды кодты енгізіп, растаңыз. | Введите 6-значный код из приложения и подтвердите. | Enter the 6-digit code shown in the app and confirm.
Бұл — ортақ демо-аккаунт, сондықтан оған 2FA қосуға болмайды (басқалар кіре алмай қалады). Тексеру үшін жаңа аккаунт тіркеңіз немесе әкімші арқылы жаңа оператор құрыңыз. | Это общий демо-аккаунт, поэтому 2FA на нём включить нельзя (другие не смогут войти). Для проверки зарегистрируйте новый аккаунт или создайте нового оператора через администратора. | This is a shared demo account, so 2FA can't be enabled on it (others would be locked out). To try it, register a new account or create a new operator as admin.
Хабарламалар | Уведомления | Notifications
Рұқсат берілген | Разрешены | Allowed
Сұралмаған | Не запрошены | Not requested
Қолдау жоқ | Не поддерживаются | Not supported
Өтініш мәртебесі өзгергенде («Патруль жолға шықты», «Келді», «Аяқталды») браузер хабарламасы шығады. Хабарлама email-ге де жіберіледі. | При изменении статуса заявки («Патруль выехал», «Прибыл», «Завершено») появится уведомление браузера. Уведомление также отправляется на email. | When your request status changes ("Patrol en route", "Arrived", "Resolved") you get a browser notification. It is also sent by email.
Жаңа шақыру немесе тапсырма түскенде браузер хабарламасы мен дыбыстық сигнал беріледі. | При новом вызове или задании появится уведомление браузера и звуковой сигнал. | New calls or tasks trigger a browser notification and a sound alert.
Браузер баптауларында (мекенжай жолындағы 🔒 белгісі) хабарламаларға рұқсат беріңіз. | Разрешите уведомления в настройках браузера (значок 🔒 в адресной строке). | Allow notifications in your browser settings (the 🔒 icon in the address bar).
Хабарламаларды қосу | Включить уведомления | Enable notifications
Тексеру | Проверить | Test
Хабарламалар жұмыс істейді ✓ | Уведомления работают ✓ | Notifications work ✓
Дс | Пн | Mo
Сс | Вт | Tu
Ср | Ср | We
Бс | Чт | Th
Жм | Пт | Fr
Сн | Сб | Sa
Жс | Вс | Su
Код қате немесе мерзімі өтті | Неверный или устаревший код | Invalid or expired code
Екі факторлы қорғау бұрын қосылған | Двухфакторная защита уже включена | Two-factor protection is already on
Екі факторлы қорғау қосылмаған | Двухфакторная защита не включена | Two-factor protection is not on
Алдымен кілтті алыңыз | Сначала получите ключ | Get the key first
Құпиясөз қате | Неверный пароль | Wrong password
Ортақ демо-аккаунттың құпиясөзі мен 2FA баптауларын өзгертуге болмайды — басқалар кіре алмай қалады. Бұл мүмкіндікті тексеру үшін жаңа аккаунт тіркеңіз (әкімші оператор/әкімші аккаунтын құра алады). | Пароль и 2FA общего демо-аккаунта менять нельзя — другие не смогут войти. Для проверки зарегистрируйте новый аккаунт (администратор может создать аккаунт оператора/администратора). | The password and 2FA of a shared demo account can't be changed — others would be locked out. To try this feature, register a new account (an admin can create operator/admin accounts).
CSRF тексеруі сәтсіз аяқталды | Проверка CSRF не пройдена | CSRF check failed
Email немесе құпиясөз қате | Неверный email или пароль | Wrong email or password
JSON денесі күтілді | Ожидалось тело JSON | JSON body expected
Аккаунт бұғатталған. Әкімшіге хабарласыңыз. | Аккаунт заблокирован. Обратитесь к администратору. | Account blocked. Contact the administrator.
Әкімшіге хабарласыңыз. | Обратитесь к администратору. | Contact the administrator.
Бұл email бұрын тіркелген | Этот email уже зарегистрирован | This email is already registered
Бұл бөлімге рұқсатыңыз жоқ | У вас нет доступа к этому разделу | You don't have access to this section
Бұл әрекетке рұқсат жоқ | Это действие запрещено | This action is not allowed
Бұл кезеңде патруль тағайындау мүмкін емес | На этом этапе назначить патруль нельзя | A patrol can't be assigned at this stage
Бұл түр өтініштерде қолданылған. Оны өшірудің орнына белсенді емес етіңіз. | Этот тип используется в заявках. Вместо удаления сделайте его неактивным. | This type is used in requests. Make it inactive instead of deleting.
Белсенді шақыру аяқталмайынша мәртебені өзгертуге болмайды | Нельзя менять статус, пока не завершён активный вызов | Status can't change until the active call is finished
Деректер дұрыс толтырылмаған | Данные заполнены неверно | Invalid data
Жүйеге кіру қажет | Необходимо войти в систему | Sign-in required
Жарамсыз токен | Недействительный токен | Invalid token
Сессия аяқталған, қайта кіріңіз | Сеанс завершён, войдите снова | Session ended, please sign in again
Сессия мерзімі өтті, қайта кіріңіз | Срок сеанса истёк, войдите снова | Session expired, please sign in again
Сервердің ішкі қатесі. Кейінірек қайталаңыз. | Внутренняя ошибка сервера. Повторите позже. | Internal server error. Please try again later.
Сіз ешбір патрульге бекітілмегенсіз | Вы не закреплены ни за одним патрулём | You are not assigned to any patrol
Сізде 5 ашық өтініш бар. Олар өңделгенше күтіңіз. | У вас 5 открытых заявок. Дождитесь их обработки. | You have 5 open requests. Please wait until they are processed.
Тек аяқталған өтінішті бағалауға болады | Оценить можно только завершённую заявку | Only resolved requests can be rated
Өтініш бұрын бағаланған | Заявка уже оценена | The request has already been rated
Өтініш жабылған | Заявка закрыта | The request is closed
Өтініш жабылған, хабарлама жіберу мүмкін емес | Заявка закрыта, отправка сообщений невозможна | The request is closed; messages can't be sent
Өтініш өңделуде, оны енді тоқтату мүмкін емес | Заявка уже обрабатывается, отозвать её нельзя | The request is being processed and can't be withdrawn
Телефон нөмірі +7XXXXXXXXXX форматында болуы керек | Номер телефона должен быть в формате +7XXXXXXXXXX | Phone number must be in +7XXXXXXXXXX format
Тым көп кіру әрекеті. Бір минуттан кейін қайталаңыз. | Слишком много попыток входа. Повторите через минуту. | Too many sign-in attempts. Try again in a minute.
Тым көп әрекет. Бір минуттан кейін қайталаңыз. | Слишком много попыток. Повторите через минуту. | Too many attempts. Try again in a minute.
Файл мазмұны кеңейтуге сәйкес емес | Содержимое файла не соответствует расширению | File content doesn't match its extension
Файл таңдалмаған | Файл не выбран | No file selected
Файл тым үлкен | Файл слишком большой | File is too large
Файл түріне рұқсат жоқ (фото, видео, аудио, PDF) | Тип файла не разрешён (фото, видео, аудио, PDF) | File type not allowed (photo, video, audio, PDF)
Электрондық пошта форматы қате | Неверный формат электронной почты | Invalid email format
Құпиясөз кемінде 8 таңбадан тұруы керек | Пароль должен быть не короче 8 символов | Password must be at least 8 characters
Ағымдағы құпиясөз қате | Текущий пароль неверен | Current password is wrong
Өз рөліңізді өзгертуге немесе өзіңізді бұғаттауға болмайды | Нельзя менять свою роль или блокировать себя | You can't change your own role or block yourself
Патрульдің өтініштер тарихы бар. Оның орнына «offline» мәртебесін қойыңыз. | У патруля есть история заявок. Вместо удаления установите статус «offline». | The patrol has request history. Set it to "offline" instead.
Пайдаланушы «patrol» рөлінде болуы керек | Пользователь должен иметь роль «patrol» | The user must have the "patrol" role
Пайдаланушы бұғатталған немесе жоқ | Пользователь заблокирован или не существует | User is blocked or doesn't exist
Патруль мәртебесі қате | Неверный статус патруля | Invalid patrol status
Мұндай камера коды бар | Камера с таким кодом уже есть | A camera with this code already exists
Мұндай код бар | Такой код уже есть | This code already exists
Мұндай шақыру белгісі бар | Такой позывной уже есть | This call sign already exists
Оқиға түрі табылмады | Тип происшествия не найден | Incident type not found
Аудан тізімде жоқ | Района нет в списке | District is not in the list
Аудан қате | Неверный район | Invalid district
Басымдық қате | Неверный приоритет | Invalid priority
Рөл қате | Неверная роль | Invalid role
Координаттар қате | Неверные координаты | Invalid coordinates
Іздеу сөзі тым ұзын | Поисковый запрос слишком длинный | Search query is too long
Кезең 1 жылдан аспауы керек | Период не должен превышать 1 год | The period must not exceed 1 year
Әдіске рұқсат жоқ | Метод не разрешён | Method not allowed
Ресурс табылмады | Ресурс не найден | Resource not found
Азамат өтінішті қайтарып алды | Гражданин отозвал заявку | The citizen withdrew the request
Оқиға реттелді | Происшествие урегулировано | Incident resolved
Полиция құзыретіне жатпайды | Не относится к компетенции полиции | Not within police jurisdiction
Өтінішіңіз 102 операторымен қабылданды. | Ваша заявка принята оператором 102. | Your request was accepted by the 102 operator.
Өтінішіңізге патруль тағайындалды. | На вашу заявку назначен патруль. | A patrol has been assigned to your request.
Патруль оқиға орнына жолға шықты. | Патруль выехал на место происшествия. | The patrol is on its way to the scene.
Патруль оқиға орнына келді. | Патруль прибыл на место происшествия. | The patrol has arrived on scene.
Әкімші Жүйе | Администратор Системы | System Admin
Telegram-бот | Telegram-бот | Telegram bot
Telegram-бот әлі бапталмаған. Әкімші серверге TELEGRAM_BOT_TOKEN және TELEGRAM_BOT_USERNAME айнымалыларын қосуы керек. | Telegram-бот ещё не настроен. Администратор должен добавить на сервер переменные TELEGRAM_BOT_TOKEN и TELEGRAM_BOT_USERNAME. | The Telegram bot isn't configured yet. An admin needs to add TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME on the server.
Хабарламалар Telegram-ға келеді | Уведомления приходят в Telegram | Notifications go to Telegram
Бот: | Бот: | Bot:
Ботқа /status жазсаңыз, өтініштеріңіздің қазіргі жағдайы шығады. | Напишите боту /status, чтобы увидеть текущее состояние заявок. | Send /status to the bot to see the current state of your requests.
Telegram өшірілді | Telegram отключён | Telegram disconnected
Telegram қосылды | Telegram подключён | Telegram connected
Өтініш мәртебесі өзгергенде («Патруль жолға шықты», «Келді», «Аяқталды») хабарлама Telegram-ға келеді. | При изменении статуса заявки («Патруль выехал», «Прибыл», «Завершено») уведомление придёт в Telegram. | When your request status changes ("Patrol en route", "Arrived", "Resolved") you get a Telegram message.
Жаңа шақыру немесе тапсырма туралы хабарлама Telegram-ға бірден келеді. | Уведомление о новом вызове или задании сразу придёт в Telegram. | New calls and tasks are sent to Telegram instantly.
Telegram-ды қосу | Подключить Telegram | Connect Telegram
Telegram ашылды. Ашылмаса — төмендегі батырманы басыңыз. | Telegram открыт. Если нет — нажмите кнопку ниже. | Telegram opened. If not, press the button below.
Ботта «Start» (Бастау) батырмасын басыңыз. | Нажмите в боте кнопку «Start» («Запустить»). | Press "Start" in the bot.
Осы бет өзі жаңарады. Сілтеме 15 минут жарамды. | Эта страница обновится сама. Ссылка действует 15 минут. | This page updates itself. The link is valid for 15 minutes.
Telegram-да ашу | Открыть в Telegram | Open in Telegram
Telegram-бот бапталмаған | Telegram-бот не настроен | Telegram bot is not configured
Киберқауіпсіздік | Кибербезопасность | Cybersecurity
Киберқауіпсіздік орталығы | Центр кибербезопасности | Cybersecurity center
Киберқауіпсіздік тексерісі | Проверка кибербезопасности | Cybersecurity check
Жалған және үйлестірілген хабарламаларды анықтау: шұғыл өтініш ешқашан жойылмайды, тек тексеруге белгіленеді | Выявление ложных и скоординированных сообщений: экстренная заявка никогда не удаляется, а только помечается для проверки | Detecting fake and coordinated reports: an emergency report is never dropped, only flagged for review
Күдікті | Подозрительная | Suspicious
Тексеру қажет | Требует проверки | Needs review
Қалыпты | Обычная | Normal
Расталды | Подтверждена | Confirmed
Жалған хабарлама | Ложное сообщение | Fake report
Күдікті белгі табылмады. | Подозрительных признаков не найдено. | No suspicious signs found.
Құрылғы және желі деректері | Данные устройства и сети | Device and network data
IP-адрес | IP-адрес | IP address
IP бойынша орны | Местоположение по IP | Location by IP
Анықталмады (жергілікті желі немесе сервис қолжетімсіз) | Не определено (локальная сеть или сервис недоступен) | Unknown (local network or service unavailable)
Құрылғы | Устройство | Device
Браузер / клиент | Браузер / клиент | Browser / client
Уақыт белдеуі | Часовой пояс | Time zone
Орын көзі | Источник координат | Location source
Картадан қолмен белгіленген | Отмечено вручную на карте | Picked manually on the map
Көрсетілмеген | Не указано | Not provided
Телефон | Телефон | Phone
Компьютер | Компьютер | Computer
Планшет | Планшет | Tablet
Скрипт / бот | Скрипт / бот | Script / bot
Патруль жібермес бұрын азаматқа қоңырау шалып немесе жақын камерадан тексеріңіз. | Перед отправкой патруля позвоните гражданину или проверьте по ближайшей камере. | Before dispatching a patrol, call the citizen or check the nearest camera.
Осы желіні (IP) бұғаттау | Заблокировать эту сеть (IP) | Block this network (IP)
Желі бұғатталды | Сеть заблокирована | Network blocked
Жалған хабарлама деп белгіленді | Отмечено как ложное сообщение | Marked as fake report
Өтініш расталды | Заявка подтверждена | Report confirmed
⚠️ Бұл өтініш шабуыл науқанының бөлігі болуы мүмкін → Киберқауіпсіздік орталығы | ⚠️ Заявка может быть частью атаки → Центр кибербезопасности | ⚠️ This report may be part of an attack campaign → Cybersecurity center
Ықтимал кибершабуыл: жалған хабарламалар толқыны | Возможная кибератака: волна ложных сообщений | Possible cyberattack: wave of fake reports
Аудит журналының тұтастығы | Целостность журнала аудита | Audit log integrity
Тексеруді күтетіндер | Ожидают проверки | Awaiting review
Ескі бағаларды түзету | Исправить старые оценки | Fix old scores
Клиент IP-і дұрыс анықталмаған кезде (прокси/Cloudflare адресі жазылған) берілген өтініштердің бағасын түзету: IP-ге негізделген белгілер алынып тасталады. | Исправить оценки заявок, поданных, когда IP клиента определялся неверно (записан адрес прокси/Cloudflare): признаки на основе IP удаляются. | Fix scores of reports submitted while the client IP was detected incorrectly (a proxy/Cloudflare address was stored): IP-based signals are removed.
Осы желіден (IP) тағы 1 аккаунт өтініш жіберген | С этой сети (IP) заявку отправил ещё 1 аккаунт | 1 other account sent a report from this network (IP)
Тағы 1 аккаунттан дәл осындай мәтін келген | Такой же текст пришёл ещё с 1 аккаунта | The same text came from 1 other account
Клиент IP-ін анықтау | Определение IP клиента | Client IP detection
Сіздің IP | Ваш IP | Your IP
Сенімді тақырып | Доверенный заголовок | Trusted header
Прокси (remote_addr) | Прокси (remote_addr) | Proxy (remote_addr)
Әр жазба алдыңғы жазбаның хешімен байланысқан (HMAC-SHA256 тізбегі). Біреу дерекқорға кіріп жазбаны өзгертсе немесе өшірсе, тексеру нақты қай жазба екенін көрсетеді. | Каждая запись связана с хешем предыдущей (цепочка HMAC-SHA256). Если кто-то изменит или удалит запись прямо в базе данных, проверка покажет, какая именно запись затронута. | Each entry is linked to the hash of the previous one (an HMAC-SHA256 chain). If someone edits or deletes an entry directly in the database, the check shows exactly which entry.
Тұтастықты тексеру | Проверить целостность | Verify integrity
Бұрмалауды модельдеу | Смоделировать подделку | Simulate tampering
Қалпына келтіру | Восстановить | Restore
Журнал бүтін: ешбір жазба өзгертілмеген және өшірілмеген | Журнал цел: ни одна запись не изменена и не удалена | Log intact: no entry has been modified or deleted
Журнал бұзылған! Табылған өзгерістер: | Журнал нарушен! Обнаруженные изменения: | Log tampered! Detected changes:
Тексерілуде… | Проверка… | Checking…
тізбек басы | вершина цепочки | chain head
Журналдағы жазба дерекқорда тікелей өзгертілді | Запись журнала изменена напрямую в базе данных | Log entry was modified directly in the database
Жазба қалпына келтірілді | Запись восстановлена | Entry restored
Аккаунт бұғаттау / жаңа құрылғы | Блокировки аккаунтов / новые устройства | Account lockouts / new devices
Аккаунттарға шабуыл белгілері | Признаки атак на аккаунты | Signs of account attacks
Құпиясөзді іріктеу — бұғатталды | Подбор пароля — заблокировано | Password guessing — locked
Жаңа құрылғыдан кіру | Вход с нового устройства | Sign-in from a new device
Белсенді сессиялар | Активные сеансы | Active sessions
Басқа құрылғылардан шығу | Выйти на других устройствах | Sign out other devices
Аккаунтыңызға кірген құрылғылар. Танымайтын құрылғыны көрсеңіз — оны шығарып, құпиясөзді ауыстырыңыз. Жаңа құрылғыдан кірсе, сізге Telegram мен email-ге ескерту келеді. | Устройства, с которых выполнен вход в аккаунт. Увидели незнакомое — завершите его сеанс и смените пароль. При входе с нового устройства вы получите уведомление в Telegram и на email. | Devices signed in to your account. If you see one you don't recognise, sign it out and change your password. You'll get a Telegram and email alert when a new device signs in.
Кірген уақыты | Время входа | Signed in
Соңғы белсенділік | Последняя активность | Last active
Осы құрылғы | Это устройство | This device
Шығару | Завершить | Sign out
Сессия жабылды | Сеанс завершён | Session ended
Сессия жоқ. | Сеансов нет. | No sessions.
Аккаунт бұғатталды | Аккаунт заблокирован | Account locked
Күдікті өтініш | Подозрительная заявка | Suspicious report
Тексеру шешімі | Решение проверки | Review verdict
Бұрмалау демосы | Демо подделки | Tampering demo
Қауіпсіздік ескертуі | Оповещение безопасности | Security alert
Белгісіз браузер | Неизвестный браузер | Unknown browser
Белгісіз ОЖ | Неизвестная ОС | Unknown OS
Біріктіріп көрсету | Объединённый вид | Grouped view
Әр хат бөлек | Каждое письмо отдельно | Each email separately
Бір желіден бірнеше аккаунт | Несколько аккаунтов из одной сети | Several accounts from one network
Әртүрлі аккаунттардан бірдей мәтін | Одинаковый текст с разных аккаунтов | Identical text from different accounts
Бір түрдегі шақырулардың кенеттен көбеюі | Резкий всплеск вызовов одного типа | Sudden surge of same-type calls
Күдікті өтініштер (24 сағ) | Подозрительные заявки (24 ч) | Suspicious reports (24 h)
Тексеруді күтіп тұр | Ожидают проверки | Awaiting review
Расталған жалған хабарлама | Подтверждённые ложные сообщения | Confirmed fake reports
Бұғатталған желі / сәтсіз кіру | Заблокированные сети / неудачные входы | Blocked networks / failed sign-ins
Шабуыл науқандары (24 сағ) | Кампании атак (24 ч) | Attack campaigns (24 h)
Белсенді шабуыл анықталған жоқ | Активных атак не обнаружено | No active attacks detected
Күдікті өтініштер (72 сағ) | Подозрительные заявки (72 ч) | Suspicious reports (72 h)
Күдікті өтініш жоқ | Подозрительных заявок нет | No suspicious reports
Түрі / мекенжай | Тип / адрес | Type / address
Себептер | Причины | Reasons
Құрылғы / желі | Устройство / сеть | Device / network
Жабылды | Закрыта | Closed
Шабуылды модельдеу (демонстрация) | Моделирование атаки (демонстрация) | Attack simulation (demo)
Жүйе 3 жаңа бот-аккаунттан, бір шетелдік желіден (VPN), ұқсас мәтінмен 6 жалған «банк терминалына шабуыл» хабарламасын жасайды. Анықтау модулі оларды «Күдікті» деп белгілеп, науқан ретінде біріктіреді. | Система создаёт 6 ложных сообщений «нападение на банковский терминал» от 3 новых бот-аккаунтов из одной зарубежной сети (VPN) с похожим текстом. Модуль обнаружения помечает их как «Подозрительные» и объединяет в кампанию. | The system creates 6 fake "attack on a bank terminal" reports from 3 new bot accounts on one foreign network (VPN) with similar text. The detector flags them as "Suspicious" and groups them into a campaign.
Шабуылды бастау | Начать атаку | Start attack
Модельдеуді тоқтату | Остановить моделирование | Stop simulation
Бұғатталған желілер | Заблокированные сети | Blocked networks
IP дерекқорда тұзды хеш түрінде сақталады. Бұғатталған желіден келген өтініш жойылмайды — «Күдікті» деп белгіленеді. | IP хранится в базе в виде хеша с солью. Заявка из заблокированной сети не удаляется — она помечается как «Подозрительная». | IPs are stored as salted hashes. A report from a blocked network isn't dropped — it's flagged as "Suspicious".
Бұғатталған желі жоқ. | Заблокированных сетей нет. | No blocked networks.
Алу | Снять | Remove
Бұғат алынды | Блокировка снята | Unblocked
Аккаунт 1 сағаттан аз уақыт бұрын тіркелген | Аккаунт зарегистрирован менее часа назад | Account registered less than an hour ago
Аккаунт бүгін тіркелген | Аккаунт зарегистрирован сегодня | Account registered today
Телефон нөмірі көрсетілмеген | Номер телефона не указан | No phone number
Өтініш бұғатталған желіден келді | Заявка пришла из заблокированной сети | Report came from a blocked network
Мәтінде сілтеме бар | В тексте есть ссылка | Text contains a link
Өтініштің желі деректері | Сетевые данные заявки | Report network data
`;

export const DICT = new Map();
for (const line of RAW.split('\n')) {
  const parts = line.split(' | ');
  if (parts.length === 3) DICT.set(parts[0].trim(), [parts[1].trim(), parts[2].trim()]);
}

// Айнымалысы бар мәтіндер: [үлгі, орысша(m, tr), ағылшынша(m, tr)]; tr — ішкі бөлікті аудару.
const same = (m) => m[0];
export const PATTERNS = [
  [/^(\d+) өтініштің бағасы түзетілді$/, (m) => `Исправлено оценок: ${m[1]}`, (m) => `${m[1]} report score(s) fixed`],
  [/^(\d+) қате әрекет$/, (m) => `${m[1]} неудачных попыток`, (m) => `${m[1]} failed attempts`],
  [/^(\d+) жазба тексерілді$/, (m) => `Проверено записей: ${m[1]}`, (m) => `${m[1]} entries checked`],
  [/^Тізбек енгізілгенге дейінгі (\d+) ескі жазба қорғалмаған \(тексерілмейді\)\.$/, (m) => `${m[1]} старых записей до внедрения цепочки не защищены (не проверяются).`, (m) => `${m[1]} entries created before the chain was introduced are not protected (not checked).`],
  [/^(\d+) құрылғы шығарылды$/, (m) => `Завершено сеансов: ${m[1]}`, (m) => `${m[1]} device(s) signed out`],
  [/^Журнал жазбасы #(\d+) өзгертілген$/, (m) => `Запись журнала #${m[1]} изменена`, (m) => `Log entry #${m[1]} was modified`],
  [/^Журнал жазбасы #(\d+) өшірілген$/, (m) => `Запись журнала #${m[1]} удалена`, (m) => `Log entry #${m[1]} was deleted`],
  [/^Журнал жазбасы #(\d+) тізбекті айналып қосылған$/, (m) => `Запись журнала #${m[1]} добавлена в обход цепочки`, (m) => `Log entry #${m[1]} was inserted bypassing the chain`],
  [/^Тізбек үзілген: №(\d+)–№(\d+) звено\(лар\) өшірілген немесе орны ауысқан$/, (m) => `Цепочка разорвана: звенья №${m[1]}–№${m[2]} удалены или переставлены`, (m) => `Chain broken: links #${m[1]}–#${m[2]} deleted or reordered`],
  [/^Қате құпиясөз тым көп енгізілді\. Бұл аккаунтқа осы желіден \(IP\) кіру (\d+) минутқа бұғатталды\. Аккаунт иесіне ескерту жіберілді\.$/, (m) => `Слишком много неверных паролей. Вход в этот аккаунт из этой сети (IP) заблокирован на ${m[1]} мин. Владельцу отправлено уведомление.`, (m) => `Too many wrong passwords. Sign-in to this account from this network (IP) is locked for ${m[1]} min. The account owner has been alerted.`],
  [/^(\d+) хат$/, (m) => `${m[1]} писем`, (m) => `${m[1]} emails`],
  [/^(.+) бастап$/, (m) => `с ${m[1]}`, (m) => `since ${m[1]}`],
  [/^(\d+) өтініш · (\d+) аккаунт · (\d+) аудан ·\s*$/, (m) => `${m[1]} заявок · ${m[2]} аккаунт(ов) · ${m[3]} район(ов) · `, (m) => `${m[1]} reports · ${m[2]} accounts · ${m[3]} districts · `],
  [/^(.+) – (.+) · ең жоғары баға (\d+)$/, (m) => `${m[1]} – ${m[2]} · макс. балл ${m[3]}`, (m) => `${m[1]} – ${m[2]} · max score ${m[3]}`],
  [/^Жүйе белсенді · (.+)$/, (m) => `Система активна · ${m[1]}`, (m) => `System online · ${m[1]}`],
  [/^Өтініш №(\d+)$/, (m) => `Заявка №${m[1]}`, (m) => `Request #${m[1]}`],
  [/^Өтініш №(\d+): (.+)$/, (m, tr) => `Заявка №${m[1]}: ${tr(m[2])}`, (m, tr) => `Request #${m[1]}: ${tr(m[2])}`],
  [/^Өтініш №(\d+) бойынша сұрақ$/, (m) => `Вопрос по заявке №${m[1]}`, (m) => `Question about request #${m[1]}`],
  [/^№(\d+) өтініш жіберілді$/, (m) => `Заявка №${m[1]} отправлена`, (m) => `Request #${m[1]} submitted`],
  [/^№(\d+) · (.+)$/, (m, tr) => `№${m[1]} · ${tr(m[2])}`, (m, tr) => `#${m[1]} · ${tr(m[2])}`],
  [/^№(\d+) — (.+)$/, (m, tr) => `№${m[1]} — ${tr(m[2])}`, (m, tr) => `#${m[1]} — ${tr(m[2])}`],
  [/^#(\d+) қабылданды$/, (m) => `#${m[1]} принята`, (m) => `#${m[1]} accepted`],
  [/^Жаңа шақыру #(\d+): (.+?), (.+)$/, (m, tr) => `Новый вызов #${m[1]}: ${tr(m[2])}, ${m[3]}`, (m, tr) => `New call #${m[1]}: ${tr(m[2])}, ${m[3]}`],
  [/^Жаңа шақыру #(\d+)$/, (m) => `Новый вызов #${m[1]}`, (m) => `New call #${m[1]}`],
  [/^Жаңа тапсырма №(\d+): (.+?), (.+)$/, (m, tr) => `Новое задание №${m[1]}: ${tr(m[2])}, ${m[3]}`, (m, tr) => `New task #${m[1]}: ${tr(m[2])}, ${m[3]}`],
  [/^Жаңа тапсырма №(\d+)$/, (m) => `Новое задание №${m[1]}`, (m) => `New task #${m[1]}`],
  [/^Мәртебе: (.+)$/, (m, tr) => `Статус: ${tr(m[1])}`, (m, tr) => `Status: ${tr(m[1])}`],
  [/^(\d+) мин бұрын$/, (m) => `${m[1]} мин назад`, (m) => `${m[1]} min ago`],
  [/^(\d+) сағ бұрын$/, (m) => `${m[1]} ч назад`, (m) => `${m[1]} h ago`],
  [/^(\d+) сағ (\d+) мин$/, (m) => `${m[1]} ч ${m[2]} мин`, (m) => `${m[1]} h ${m[2]} min`],
  [/^([\d.]+) мин · ([\d.]+) км$/, (m) => `${m[1]} мин · ${m[2]} км`, (m) => `${m[1]} min · ${m[2]} km`],
  [/^([\d.]+) мин$/, (m) => `${m[1]} мин`, (m) => `${m[1]} min`],
  [/^([\d.–+]+) мин$/, (m) => `${m[1]} мин`, (m) => `${m[1]} min`],
  [/^(\d+) с$/, (m) => `${m[1]} с`, (m) => `${m[1]} s`],
  [/^([\d.]+) мс$/, (m) => `${m[1]} мс`, (m) => `${m[1]} ms`],
  [/^Келуіне ~(.+)$/, (m, tr) => `Прибудет через ~${tr(m[1])}`, (m, tr) => `Arrives in ~${tr(m[1])}`],
  [/^Жолда: (\d+)$/, (m) => `В пути: ${m[1]}`, (m) => `En route: ${m[1]}`],
  [/^(\d+) оқиға$/, (m) => `${m[1]} происшествий`, (m) => `${m[1]} incidents`],
  [/^Камера (.+): тікелей эфир$/, (m) => `Камера ${m[1]}: прямой эфир`, (m) => `Camera ${m[1]}: live`],
  [/^Камера (.+) — тікелей эфир$/, (m) => `Камера ${m[1]} — прямой эфир`, (m) => `Camera ${m[1]} — live`],
  [/^Камера (.+) ашу$/, (m) => `Открыть камеру ${m[1]}`, (m) => `Open camera ${m[1]}`],
  [/^Камера (.+)$/, (m) => `Камера ${m[1]}`, (m) => `Camera ${m[1]}`],
  [/^Патруль №(\d+)$/, (m) => `Патруль №${m[1]}`, (m) => `Patrol #${m[1]}`],
  [/^(.+) тағайындалды$/, (m, tr) => `${tr(m[1])} назначен`, (m, tr) => `${tr(m[1])} assigned`],
  [/^(.+) патрулі бос емес$/, (m, tr) => `${tr(m[1])} занят`, (m, tr) => `${tr(m[1])} is busy`],
  [/^(.+) табылмады$/, (m, tr) => `${tr(m[1])}: не найдено`, (m, tr) => `${tr(m[1])} not found`],
  [/^(.+) ауданы · (.+)$/, (m, tr) => `${tr(m[1])} район · ${m[2]}`, (m, tr) => `${tr(m[1])} district · ${m[2]}`],
  [/^(.+) ауданы$/, (m, tr) => `${tr(m[1])} район`, (m, tr) => `${tr(m[1])} district`],
  [/^Онлайн патрульдер: (\d+)$/, (m) => `Патрули онлайн: ${m[1]}`, (m) => `Patrols online: ${m[1]}`],
  [/^Белсенді шақырулар: (\d+)$/, (m) => `Активные вызовы: ${m[1]}`, (m) => `Active calls: ${m[1]}`],
  [/^Қайырлы күн, (.+)!$/, (m) => `Добрый день, ${m[1]}!`, (m) => `Good afternoon, ${m[1]}!`],
  [/^Жаңартылды: (.+)$/, (m) => `Обновлено: ${m[1]}`, (m) => `Updated: ${m[1]}`],
  [/^Ең көбі (\d+) таңба$/, (m) => `Не более ${m[1]} символов`, (m) => `At most ${m[1]} characters`],
  [/^Кемінде (\d+) таңба$/, (m) => `Минимум ${m[1]} символов`, (m) => `At least ${m[1]} characters`],
  [/^Ең көбі (\d+)$/, (m) => `Не более ${m[1]}`, (m) => `At most ${m[1]}`],
  [/^Кемінде (\d+)$/, (m) => `Не менее ${m[1]}`, (m) => `At least ${m[1]}`],
  [/^(\d+) файл$/, (m) => `${m[1]} файл(ов)`, (m) => `${m[1]} file(s)`],
  [/^(\d+) жұлдыз$/, (m) => `${m[1]} звёзд(ы)`, (m) => `${m[1]} star(s)`],
  [/^Координаттар: (.+)$/, (m) => `Координаты: ${m[1]}`, (m) => `Coordinates: ${m[1]}`],
  [/^Соңғы орын: (.+?) · (.+)$/, (m, tr) => `Последнее местоположение: ${m[1]} · ${tr(m[2])}`, (m, tr) => `Last location: ${m[1]} · ${tr(m[2])}`],
  [/^(.+) · (.+) · тіркелген (.+)$/, (m, tr) => `${m[1]} · ${tr(m[2])} · зарегистрирован ${m[3]}`, (m, tr) => `${m[1]} · ${tr(m[2])} · registered ${m[3]}`],
  [/^Дерекқор \((.+)\)$/, (m) => `База данных (${m[1]})`, (m) => `Database (${m[1]})`],
  [/^(.+): өңдеу$/, (m, tr) => `${tr(m[1])}: редактирование`, (m, tr) => `${tr(m[1])}: edit`],
  [/^(.+): (\d+) МБ-тан үлкен$/, (m) => `${m[1]}: больше ${m[2]} МБ`, (m) => `${m[1]}: larger than ${m[2]} MB`],
  [/^(.+): файл түріне рұқсат жоқ$/, (m) => `${m[1]}: тип файла не разрешён`, (m) => `${m[1]}: file type not allowed`],
  [/^JPG, PNG, MP4, MP3, PDF · (\d+) МБ дейін$/, (m) => `JPG, PNG, MP4, MP3, PDF · до ${m[1]} МБ`, (m) => `JPG, PNG, MP4, MP3, PDF · up to ${m[1]} MB`],
  [/^Қолжетімділік берілді: (.+?) · (.+?)\. Көру әрекеті аудит журналына жазылды\.$/, (m) => `Доступ предоставлен: ${m[1]} · ${m[2]}. Просмотр записан в журнал аудита.`, (m) => `Access granted: ${m[1]} · ${m[2]}. The view was recorded in the audit log.`],
  [/^Норматив: оқиға орнына (\d+) минут ішінде жету$/, (m) => `Норматив: прибытие на место за ${m[1]} минут`, (m) => `Target: arrive on scene within ${m[1]} minutes`],
  [/^(\d+) минут ішінде жеткен$/, (m) => `Прибыли за ${m[1]} минут`, (m) => `Arrived within ${m[1]} minutes`],
  [/^(.+) → №(\d+)(?: · (.+))?$/, (m, tr) => `${tr(m[1])} → №${m[2]}${m[3] ? ' · ' + tr(m[3]) : ''}`, (m, tr) => `${tr(m[1])} → #${m[2]}${m[3] ? ' · ' + tr(m[3]) : ''}`],
  [/^«(.+)» мәртебесінен «(.+)» мәртебесіне өту мүмкін емес$/, (m) => `Переход из статуса «${m[1]}» в «${m[2]}» невозможен`, (m) => `Can't change status from "${m[1]}" to "${m[2]}"`],
  [/^Бір өтінішке (\d+) файлдан артық жүктеуге болмайды$/, (m) => `К одной заявке нельзя прикрепить больше ${m[1]} файлов`, (m) => `No more than ${m[1]} files per request`],
  [/^Сәлеметсіз бе! 102 қызметі, өтініш №(\d+) бойынша хабарласып тұрмыз\.$/, (m) => `Здравствуйте! Служба 102, связываемся по заявке №${m[1]}.`, (m) => `Hello! This is the 102 service contacting you about request #${m[1]}.`],
  [/^Өтініш браузерден емес, автоматты скрипттен жіберілген \((.+)\)$/, (m) => `Заявка отправлена не из браузера, а автоматическим скриптом (${m[1]})`, (m) => `Sent by an automated script, not a browser (${m[1]})`],
  [/^Құрылғының уақыт белдеуі Қазақстаннан тыс: (.+)$/, (m) => `Часовой пояс устройства вне Казахстана: ${m[1]}`, (m) => `Device time zone is outside Kazakhstan: ${m[1]}`],
  [/^Бұрын (\d+) жалған хабарлама расталған$/, (m) => `Ранее подтверждено ложных сообщений: ${m[1]}`, (m) => `${m[1]} earlier fake report(s) confirmed`],
  [/^10 минутта осы аккаунттан (\d+) өтініш$/, (m) => `${m[1]} заявок с этого аккаунта за 10 минут`, (m) => `${m[1]} reports from this account in 10 minutes`],
  [/^Бір желіден \(IP\) тағы (\d+) аккаунт (\d+) өтініш жіберген$/, (m) => `Из той же сети (IP) ещё ${m[1]} аккаунт(а) отправили ${m[2]} заявок`, (m) => `${m[1]} other account(s) on the same network (IP) sent ${m[2]} reports`],
  [/^Тағы (\d+) аккаунттан дәл осындай мәтін келген$/, (m) => `Такой же текст пришёл ещё от ${m[1]} аккаунт(ов)`, (m) => `The same text came from ${m[1]} other account(s)`],
  [/^15 минутта осы түрдегі (\d+) шақыру, көбі жаңа аккаунттардан$/, (m) => `${m[1]} вызовов этого типа за 15 минут, в основном с новых аккаунтов`, (m) => `${m[1]} calls of this type in 15 minutes, mostly from new accounts`],
  [/^Өтініш шетелдік желіден келді: (.+)$/, (m) => `Заявка пришла из зарубежной сети: ${m[1]}`, (m) => `Report came from a foreign network: ${m[1]}`],
  [/^IP бойынша орны хабарланған жерден ~(\d+) км алыс$/, (m) => `Местоположение по IP в ~${m[1]} км от указанного места`, (m) => `IP location is ~${m[1]} km from the reported place`],
  [/^Құрылғы GPS-і(?: \(±(\d+) м\))?$/, (m) => `GPS устройства${m[1] ? ` (±${m[1]} м)` : ''}`, (m) => `Device GPS${m[1] ? ` (±${m[1]} m)` : ''}`],
  [/^Белсенді · (\d+) тексерілмеген$/, (m) => `Активна · не проверено: ${m[1]}`, (m) => `Active · ${m[1]} unreviewed`],
  [/^(Күдікті|Тексеру қажет|Қалыпты) · (\d+)\/100$/, (m, tr) => `${tr(m[1])} · ${m[2]}/100`, (m, tr) => `${tr(m[1])} · ${m[2]}/100`],
  [/^(Күдікті|Тексеру қажет) (\d+)$/, (m, tr) => `${tr(m[1])} ${m[2]}`, (m, tr) => `${tr(m[1])} ${m[2]}`],
  [/^(\d+) жалған хабарлама жасалды$/, (m) => `Создано ложных сообщений: ${m[1]}`, (m) => `${m[1]} fake reports created`],
  [/^(\d+) КБ$/, same, same],
];
