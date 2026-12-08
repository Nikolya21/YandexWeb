package handlers

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"yandexWeb/middleware"
	"yandexWeb/models"
	"yandexWeb/storage"
	"yandexWeb/utils"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type BotHandler struct {
	DB          *pgxpool.Pool
	Storage     *storage.FileStorage
	BotUsername string
	BotSecret   string
}

func NewBotHandler(db *pgxpool.Pool, st *storage.FileStorage, botUsername, botSecret string) *BotHandler {
	return &BotHandler{
		DB:          db,
		Storage:     st,
		BotUsername: botUsername,
		BotSecret:   botSecret,
	}
}

// Middleware для проверки секретного ключа от Python-бота
func (h *BotHandler) BotAuthRequired(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Bot-Secret") != h.BotSecret {
			utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Неверный секретный ключ бота"})
			return
		}
		next.ServeHTTP(w, r)
	})
}

// POST /api/auth/telegram-link (вызывается с сайта по JWT)
func (h *BotHandler) GenerateLinkCode(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)

	b := make([]byte, 6)
	_, _ = rand.Read(b)
	code := "link_" + hex.EncodeToString(b)

	_, err := h.DB.Exec(context.Background(), `UPDATE users SET telegram_link_code = $1 WHERE id = $2`, code, userID)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Не удалось сгенерировать код привязки"})
		return
	}

	linkURL := "https://t.me/" + h.BotUsername + "?start=" + code
	utils.WriteJSON(w, http.StatusOK, map[string]string{
		"code": code,
		"url":  linkURL,
	})
}

// POST /api/bot/link (вызывается Python-ботом при команде /start link_...)
func (h *BotHandler) LinkAccount(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Code   string `json:"code"`
		ChatID int64  `json:"chatId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Code == "" || req.ChatID == 0 {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректные данные привязки"})
		return
	}

	ctx := context.Background()

	// Освобождаем telegram_chat_id, если он ранее был привязан к другому тестовому аккаунту
	_, _ = h.DB.Exec(ctx, `UPDATE users SET telegram_chat_id = NULL WHERE telegram_chat_id = $1`, req.ChatID)

	var username string
	err := h.DB.QueryRow(ctx, `
		UPDATE users
		SET telegram_chat_id = $1, telegram_link_code = NULL
		WHERE telegram_link_code = $2
		RETURNING username
	`, req.ChatID, req.Code).Scan(&username)

	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Код привязки не найден или уже использован"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, map[string]string{"username": username})
}

// GET /api/bot/users/{chatId}/subjects — получить папки студента для кнопок в боте
func (h *BotHandler) GetUserSubjects(w http.ResponseWriter, r *http.Request) {
	rawChatID := chi.URLParam(r, "chatId")
	log.Printf("[GO DEBUG] GetUserSubjects вызван с rawChatID='%s'", rawChatID)

	chatID, err := strconv.ParseInt(rawChatID, 10, 64)
	if err != nil {
		log.Printf("[GO ERROR] Некорректный chatId '%s': %v", rawChatID, err)
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный chatId: " + rawChatID})
		return
	}

	ctx := context.Background()
	var userID int
	var username string
	err = h.DB.QueryRow(ctx, `SELECT id, username FROM users WHERE telegram_chat_id = $1`, chatID).Scan(&userID, &username)
	if err != nil {
		log.Printf("[GO ERROR] Пользователь с chat_id=%d не найден в БД: %v", chatID, err)
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Аккаунт не привязан в БД"})
		return
	}

	rows, err := h.DB.Query(ctx, `
		SELECT id::text, faculty, course, name, goal
		FROM subjects
		WHERE author_id = $1
		ORDER BY created_at DESC
	`, userID)
	if err != nil {
		log.Printf("[GO ERROR] Ошибка выборки папок для user_id=%d: %v", userID, err)
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка чтения папок: " + err.Error()})
		return
	}
	defer rows.Close()

	subjects := make([]models.SubjectResponse, 0)
	for rows.Next() {
		var s models.SubjectResponse
		if err := rows.Scan(&s.ID, &s.Faculty, &s.Course, &s.Name, &s.Goal); err != nil {
			log.Printf("[GO ERROR] Ошибка Scan папки: %v", err)
		} else {
			subjects = append(subjects, s)
		}
	}

	log.Printf("[GO DEBUG] Найдено папок для %s (chat_id=%d): %d шт.", username, chatID, len(subjects))
	utils.WriteJSON(w, http.StatusOK, map[string]any{
		"username": username,
		"subjects": subjects,
	})
}

// POST /api/bot/upload — загрузка файла напрямую из Telegram-бота
func (h *BotHandler) UploadFromBot(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseMultipartForm(50 << 20); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Ошибка обработки файла"})
		return
	}

	chatID, err := strconv.ParseInt(r.FormValue("chatId"), 10, 64)
	subjectID := strings.TrimSpace(r.FormValue("subjectId"))
	if err != nil || subjectID == "" {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Не указан chatId или subjectId"})
		return
	}

	ctx := context.Background()
	var userID int
	if err := h.DB.QueryRow(ctx, `SELECT id FROM users WHERE telegram_chat_id = $1`, chatID).Scan(&userID); err != nil {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Пользователь не найден"})
		return
	}

	var authorID int
	if err := h.DB.QueryRow(ctx, `SELECT author_id FROM subjects WHERE id = $1`, subjectID).Scan(&authorID); err != nil || authorID != userID {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "Нет прав на загрузку в эту папку"})
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Файл не передан"})
		return
	}
	defer file.Close()

	ext := strings.TrimPrefix(strings.ToUpper(filepath.Ext(header.Filename)), ".")
	if ext == "" {
		ext = "PDF"
	}

	objectKey := fmt.Sprintf("%s/%d_%s", subjectID, time.Now().UnixNano(), header.Filename)
	if err := h.Storage.Upload(ctx, objectKey, file, header.Size, "application/octet-stream"); err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка записи в MinIO"})
		return
	}

	_, err = h.DB.Exec(ctx, `
		INSERT INTO materials (subject_id, author_id, file_name, file_size, file_extension, storage_key)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, subjectID, userID, header.Filename, formatBytes(header.Size), ext, objectKey)

	if err != nil {
		_ = h.Storage.Delete(ctx, objectKey)
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка сохранения в БД"})
		return
	}

	utils.WriteJSON(w, http.StatusCreated, map[string]string{"status": "ok"})
}
