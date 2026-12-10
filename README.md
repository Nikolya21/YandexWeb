# CampusNode — База знаний и конспектов студентов МФТИ

**CampusNode** — это full-stack веб-платформа и Telegram-бот для структурированного хранения, обмена и рецензирования учебных материалов (лекций, семинаров, билетов к экзаменам) по физтех-школам (факультетам) и курсам МФТИ.

### Основные возможности
* **Доменная верификация и онбординг студентов:** регистрация и вход доступны только по корпоративной почте `@phystech.edu`. После первого входа выполняется транзакционное заполнение курса (1–6) и факультета МФТИ из утверждённого списка.
* **Каталог по факультетам и курсам:** иерархическая навигация (`Факультет -> Курс -> Предмет -> Файлы`). Создавать папки предметов студент может строго для своего факультета и курса.
* **Файловое S3-хранилище:** загрузка и скачивание оригинальных документов (PDF, DOCX, архивы, изображения) с сохранением в MinIO.
* **Система рецензирования и рейтингов:** лайки (звёзды) материалам, сообщения об опечатках (`typo`), жалобы (`report`) с защитой от дубликатов, личный профиль автора с редактированием (`PATCH`) и таблица «Топ-10 авторов» с ранжированием (`RANK()`).
* **Интеграция с Telegram-ботом (функция повышенной сложности):** привязка Telegram-аккаунта в один клик, загрузка фотографий конспектов с автоматической склейкой нескольких снимков в единый PDF-документ и мгновенные push-уведомления авторам об опечатках и жалобах.

---

## Ссылки на развёрнутые части проекта

* **Frontend (веб-приложение на GitHub Pages):** `https://<ваш-ник>.github.io/<имя-репозитория>/app.html`
* **Landing Page (промо-страница):** `https://<ваш-ник>.github.io/<имя-репозитория>/`
* **Backend REST API (Yandex Cloud + Caddy HTTPS):** `https://<ваш-домен-или-ip>.sslip.io/api`
* **Telegram-бот:** `https://t.me<username_вашего_бота>`
* **Метрики сервера (Prometheus):** `https://<ваш-домен-или-ip>.sslip.io/metrics`

---

## Архитектура Frontend и Backend

### Frontend (`frontend/`)
* **Стек:** React 19, TypeScript, Redux Toolkit (`createAsyncThunk`), React Router, Vite.
* **Структура:**
  * `src/api/` — типизированный HTTP-клиент (`client.ts` с автоматической подстановкой JWT-токена и разбором ошибок сервера), модули `subjectsApi.ts` и `materialsApi.ts`.
  * `src/store/` — Redux Store (`store.ts`) и асинхронный слайс `materialsSlice.ts` (`fetchMaterials`, `createMaterial`, `deleteMaterial`, `toggleStar`, `submitTypo`, `submitReport`).
  * `src/pages/` и `src/catalaogPage/` — 6 маршрутов (`CatalogPage`, `SubjectPage`, `ProfilePage`, `LeaderboardPage`, `LoginPage`, `RegisterPage`) с отображением состояний загрузки (`loading`), успеха (`succeeded`), пустого результата и ошибки (`error`).
  * `src/components/` — переиспользуемые функциональные компоненты (`Sidebar`, `FolderCard`, `FileCardItem`, `OnboardingModal`).

### Backend (`backend/` и `bot/`)
* **Стек:** Go 1.23+, роутер `chi/v5`, PostgreSQL 16 (`pgx/v5`), MinIO (`minio-go/v7`), JWT (`golang-jwt/jwt/v5`), `bcrypt`, Prometheus, Python 3.12 (`aiogram 3`, `aiohttp`, `img2pdf`).
* **Трёхслойная архитектура Go-сервера:**
  1. **Транспортный слой и маршрутизация (`main.go`, `middleware/`):** настройка CORS, логирование, проверка JWT (`AuthRequired`) и секретного ключа бота (`BotAuthRequired`).
  2. **Слой бизнес-логики и валидации (`handlers/`):** `authHandler.go`, `subject_handler.go`, `material_handler.go`, `bot_handler.go` — валидация входных данных, проверка прав доступа автора, формирование HTTP-статусов.
  3. **Слой доступа к данным (`repository/` и `storage/`):** `user_repo.go`, `subject_repo.go` (изолированные SQL-запросы и транзакции PostgreSQL) и `storage/minio.go` (работа с S3-бакетом).

---

## Модель данных

Реляционные данные хранятся в **PostgreSQL 16**, бинарные файлы — в объектном хранилище **MinIO** (связь через поле `storage_key`):

1. **`users`** — учётные записи и профили студентов:
   * `id` (`SERIAL PRIMARY KEY`), `username` (`VARCHAR`), `email` (`VARCHAR UNIQUE`, только `@phystech.edu`), `password_hash` (`TEXT`), `course` (`INT`, 1–6), `faculty` (`VARCHAR`), `bio` (`TEXT`), `telegram_chat_id` (`BIGINT UNIQUE`), `telegram_link_code` (`VARCHAR`), `created_at` (`TIMESTAMPTZ`).
2. **`subjects`** — папки учебных предметов:
   * `id` (`UUID PRIMARY KEY`), `faculty` (`VARCHAR`), `course` (`VARCHAR`), `name` (`VARCHAR`), `goal` (`TEXT`), `author_id` (`INT REFERENCES users(id) ON DELETE CASCADE`), `created_at` (`TIMESTAMPTZ`).
   * Уникальный индекс `idx_subjects_unique_name` по `(faculty, course, LOWER(name))`.
3. **`materials`** — метаданные загруженных файлов:
   * `id` (`UUID PRIMARY KEY`), `subject_id` (`UUID REFERENCES subjects(id) ON DELETE CASCADE`), `author_id` (`INT REFERENCES users(id) ON DELETE CASCADE`), `file_name` (`VARCHAR`), `file_size` (`VARCHAR`), `file_extension` (`VARCHAR`), `storage_key` (`TEXT`), `created_at` (`TIMESTAMPTZ`).
4. **`material_stars`** — лайки материалов (связь «многие ко многим»):
   * `user_id` (`INT REFERENCES users(id) ON DELETE CASCADE`), `material_id` (`UUID REFERENCES materials(id) ON DELETE CASCADE`), `PRIMARY KEY (user_id, material_id)`.
5. **`material_feedback`** — опечатки и жалобы на материалы:
   * `id` (`UUID PRIMARY KEY`), `material_id` (`UUID REFERENCES materials(id) ON DELETE CASCADE`), `author_name` (`VARCHAR`), `type` (`'typo' | 'report'`), `text` (`TEXT`), `created_at` (`TIMESTAMPTZ`).

---

## Документация основных API-маршрутов

Базовый префикс: `/api`. Защищённые маршруты требуют заголовок `Authorization: Bearer <JWT>`.

| Метод | Маршрут | Описание | Доступ | Коды ответа |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/register` | Регистрация студента (`@phystech.edu`) | Публичный | `201`, `400`, `409` |
| `POST` | `/api/login` | Авторизация и выдача JWT-токена | Публичный | `200`, `400`, `401` |
| `GET` | `/api/profile` | Данные профиля, сумма звёзд, место в рейтинге, отзывы | JWT | `200`, `401`, `404` |
| `PATCH` | `/api/profile` | Транзакционное обновление имени, курса, факультета и «о себе» | JWT | `200`, `400`, `401` |
| `GET` | `/api/leaderboard` | Топ-10 авторов по количеству звёзд | Публичный | `200`, `500` |
| `GET` | `/api/subjects` | Список всех папок предметов | Публичный | `200`, `500` |
| `POST` | `/api/subjects` | Создание папки (только для своего факультета и курса) | JWT | `201`, `400`, `403`, `409` |
| `PATCH` | `/api/subjects/{id}` | Обновление названия или цели папки | JWT (автор) | `200`, `403`, `404` |
| `DELETE` | `/api/subjects/{id}` | Удаление папки предмета | JWT (автор) | `200`, `403`, `404` |
| `GET` | `/api/materials` | Список всех материалов и ID лайкнутых пользователем | Публичный / JWT | `200`, `500` |
| `POST` | `/api/materials` | Загрузка файла (`multipart/form-data`) в MinIO и БД | JWT (автор папки) | `201`, `400`, `403` |
| `GET` | `/api/materials/{id}/download` | Скачивание оригинального файла из MinIO | Публичный | `200`, `404` |
| `POST` | `/api/materials/{id}/star` | Поставить / снять лайк материалу | JWT | `200`, `401` |
| `POST` | `/api/materials/{id}/feedback/{type}` | Добавить опечатку (`typo`) или жалобу (`report`) | Публичный | `201`, `400`, `409` |
| `DELETE` | `/api/materials/{id}` | Удаление файла из MinIO и БД | JWT (автор) | `200`, `403`, `404` |
| `POST` | `/api/auth/telegram-link` | Генерация одноразовой ссылки привязки Telegram | JWT | `200`, `401` |

---

## Подготовка базы данных и локальный запуск

### 1. Подготовка переменных окружения
В репозитории находится шаблон **`.env.example`** без реальных секретов. Скопируйте его в `.env` в корне проекта и заполните значения:
```bash
cp .env.example .env
```

**Список необходимых переменных окружения:**
* `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL` — параметры подключения к PostgreSQL.
* `PORT`, `JWT_SECRET`, `CORS_ORIGINS` — порт Go-сервера, секретный ключ подписи JWT и разрешённые домены CORS.
* `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` — реквизиты S3-хранилища MinIO.
* `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `BACKEND_URL`, `BOT_API_SECRET` — настройки Telegram-бота и секрет межсервисной авторизации.
* `DOMAIN_NAME` — домен для автоматического выпуска SSL-сертификата Caddy при продакшен-деплое.

### 2. Подготовка и запуск базы данных (PostgreSQL + MinIO)
При первом запуске Docker Compose автоматически инициализирует схему БД из файла `backend/migrations/init.sql`, а Go-сервер при старте автоматически создаёт бакет в MinIO:
```bash
docker compose up -d db minio
```
*(Для полного запуска всего стека в контейнерах, включая backend, бот и Caddy: `docker compose up -d --build`).*

### 3. Локальный запуск сервера (Backend)
```bash
cd backend
go mod download
go run main.go
```
Сервер запустится по адресу `http://localhost:8080`.

### 4. Локальный запуск клиента (Frontend)
```bash
cd frontend
npm install
npm run dev
```
Клиент откроется по адресу `http://localhost:5173/app.html`.

### 5. Локальный запуск Telegram-бота
```bash
cd bot
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 bot.py
```

---

## Команды запуска тестов

* **Backend — Unit- и интеграционные API-тесты (`go test` + `httptest`):**
  ```bash
  cd backend
  go test -v -cover ./...
  ```
* **Frontend — Unit- и компонентные тесты с отчётом о покрытии (`Vitest`):**
  ```bash
  cd frontend
  npx vitest run --coverage
  ```
* **End-to-End (E2E) тест полного пользовательского сценария (`Playwright`, при запущенных Backend и Frontend):**
  ```bash
  cd frontend
  npx playwright test
  ```

---

## Обоснование ключевых технических решений
1. **Go для Backend:** выбран благодаря высокой производительности при обработке `multipart/form-data` потоков, строгой статической типизации, встроенной конкурентности (горутины используются для асинхронной отправки push-уведомлений в Telegram без задержки HTTP-ответа клиенту) и компиляции в единый легковесный бинарный файл для Docker.
2. **Связка PostgreSQL + MinIO (S3):** хранить PDF-конспекты и сканы внутри таблиц БД неэффективно. Метаданные, связи и рейтинги хранятся в PostgreSQL, а сами файлы — в S3-совместимом хранилище MinIO, что обеспечивает быструю потоковую отдачу файлов и масштабируемость.
3. **Redux Toolkit + `createAsyncThunk`:** централизует состояние каталога материалов и пользовательских лайков, избавляет от дублирования сетевых запросов при навигации между страницами и унифицирует обработку состояний `pending / fulfilled / rejected`.
4. **Caddy Reverse Proxy:** обеспечивает автоматический выпуск и продление TLS-сертификатов (HTTPS) без ручной настройки Certbot, что необходимо для безопасной связи фронтенда на GitHub Pages (`https://`) с сервером в Yandex Cloud.

---

## Реализованная функция повышенной сложности
**Двусторонний Telegram-мост с конвертацией конспектов и push-уведомлениями (`bot/bot.py` + `backend/handlers/bot_handler.go`):**
1. **Безопасная привязка аккаунта:** на сайте генерируется криптостойкий одноразовый токен (`link_<hex>`), который открывает бота по ссылке `t.me/<bot>?start=link_...`. Бот подтверждает связку через защищённый внутренний эндпоинт `/api/bot/link` с заголовком `X-Bot-Secret`.
2. **Пакетная склейка фотографий в PDF (`img2pdf`):** студент может сфотографировать несколько страниц рукописного конспекта подряд и отправить их в бота (как медиагруппой, так и по отдельности). Бот собирает снимки в буфер, конвертирует их в единый многостраничный PDF-документ, запрашивает у Go-сервера список папок студента и загружает готовый файл напрямую в выбранный предмет (в MinIO и PostgreSQL).
3. **Асинхронные push-уведомления авторам:** когда другой студент на сайте отмечает опечатку или отправляет жалобу на материал, Go-бэкенд в отдельной горутине проверяет привязку `telegram_chat_id` автора и мгновенно отправляет ему уведомление в Telegram с названием файла и текстом замечания.
