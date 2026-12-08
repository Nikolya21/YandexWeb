package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"yandexWeb/middleware"
	"yandexWeb/models"
	"yandexWeb/storage"
	"yandexWeb/utils"

	"github.com/go-chi/chi/v5"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type MaterialHandler struct {
	DB        *pgxpool.Pool
	Storage   *storage.FileStorage
	JWTSecret []byte
	BotToken  string
}

func NewMaterialHandler(db *pgxpool.Pool, st *storage.FileStorage, secret []byte, botToken string) *MaterialHandler {
	return &MaterialHandler{DB: db, Storage: st, JWTSecret: secret, BotToken: botToken}
}

func formatBytes(bytes int64) string {
	if bytes < 1024 {
		return fmt.Sprintf("%d Б", bytes)
	}
	if bytes < 1024*1024 {
		return fmt.Sprintf("%.1f КБ", float64(bytes)/1024)
	}
	return fmt.Sprintf("%.1f МБ", float64(bytes)/(1024*1024))
}

// GET /api/materials — получить все материалы и ID лайкнутых текущим пользователем
func (h *MaterialHandler) GetAll(w http.ResponseWriter, r *http.Request) {
	ctx := context.Background()

	// Пытаемся достать userID из токена (если пользователь авторизован)
	var currentUserID int
	authHeader := r.Header.Get("Authorization")
	if strings.HasPrefix(authHeader, "Bearer ") {
		tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
		if token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (any, error) { return h.JWTSecret, nil }); err == nil && token.Valid {
			if claims, ok := token.Claims.(jwt.MapClaims); ok {
				if uid, ok := claims["user_id"].(float64); ok {
					currentUserID = int(uid)
				}
			}
		}
	}

	rows, err := h.DB.Query(ctx, `
		SELECT m.id, m.subject_id, u.username, u.email, m.file_name, m.file_size, m.file_extension, m.created_at,
		       (SELECT COUNT(*) FROM material_stars ms WHERE ms.material_id = m.id) AS stars_count
		FROM materials m
		JOIN users u ON m.author_id = u.id
		ORDER BY m.created_at DESC
	`)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка загрузки материалов"})
		return
	}
	defer rows.Close()

	materials := make([]models.MaterialResponse, 0)
	for rows.Next() {
		var m models.MaterialResponse
		var createdAt time.Time
		if err := rows.Scan(&m.ID, &m.SubjectID, &m.AuthorName, &m.AuthorEmail, &m.FileName, &m.FileSize, &m.FileExtension, &createdAt, &m.StarsCount); err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка чтения материалов"})
			return
		}
		m.CreatedAt = createdAt.Format(time.RFC3339)
		m.DownloadURL = fmt.Sprintf("/api/materials/%s/download", m.ID)
		m.Typos = make([]models.FeedbackEntry, 0)
		m.Reports = make([]models.FeedbackEntry, 0)

		// Загружаем опечатки и жалобы для материала
		fbRows, err := h.DB.Query(ctx, `SELECT id, author_name, type, text, created_at FROM material_feedback WHERE material_id = $1 ORDER BY created_at DESC`, m.ID)
		if err == nil {
			for fbRows.Next() {
				var fb models.FeedbackEntry
				var fbType string
				var fbTime time.Time
				if err := fbRows.Scan(&fb.ID, &fb.AuthorName, &fbType, &fb.Text, &fbTime); err == nil {
					fb.CreatedAt = fbTime.Format(time.RFC3339)
					if fbType == "typo" {
						m.Typos = append(m.Typos, fb)
					} else {
						m.Reports = append(m.Reports, fb)
					}
				}
			}
			fbRows.Close()
		}

		materials = append(materials, m)
	}

	starredIDs := make([]string, 0)
	if currentUserID > 0 {
		starRows, err := h.DB.Query(ctx, `SELECT material_id FROM material_stars WHERE user_id = $1`, currentUserID)
		if err == nil {
			for starRows.Next() {
				var mid string
				if err := starRows.Scan(&mid); err == nil {
					starredIDs = append(starredIDs, mid)
				}
			}
			starRows.Close()
		}
	}

	utils.WriteJSON(w, http.StatusOK, models.MaterialsListResponse{
		Materials:  materials,
		StarredIDs: starredIDs,
	})
}

// POST /api/materials — загрузить реальный файл в MinIO и сохранить в БД
func (h *MaterialHandler) Upload(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)
	ctx := context.Background()

	// Лимит загрузки 50 МБ
	if err := r.ParseMultipartForm(50 << 20); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Файл слишком большой или неверный формат формы"})
		return
	}

	subjectID := strings.TrimSpace(r.FormValue("subjectId"))
	if subjectID == "" {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Не указан ID предмета"})
		return
	}

	// Проверяем, что папка существует и текущий пользователь является её автором
	var folderAuthorID int
	err := h.DB.QueryRow(ctx, `SELECT author_id FROM subjects WHERE id = $1`, subjectID).Scan(&folderAuthorID)
	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Папка предмета не найдена"})
		return
	}
	if folderAuthorID != userID {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "Добавлять файлы может только автор папки"})
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Файл не прикреплен"})
		return
	}
	defer file.Close()

	ext := strings.TrimPrefix(strings.ToUpper(filepath.Ext(header.Filename)), ".")
	if ext == "" {
		ext = "FILE"
	}

	objectKey := fmt.Sprintf("%s/%d_%s", subjectID, time.Now().UnixNano(), header.Filename)
	contentType := header.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	if err := h.Storage.Upload(ctx, objectKey, file, header.Size, contentType); err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка загрузки файла в хранилище"})
		return
	}

	var resp models.MaterialResponse
	var createdAt time.Time
	err = h.DB.QueryRow(ctx, `
		WITH inserted AS (
			INSERT INTO materials (subject_id, author_id, file_name, file_size, file_extension, storage_key)
			VALUES ($1, $2, $3, $4, $5, $6)
			RETURNING id, subject_id, author_id, file_name, file_size, file_extension, created_at
		)
		SELECT i.id, i.subject_id, u.username, u.email, i.file_name, i.file_size, i.file_extension, i.created_at
		FROM inserted i
		JOIN users u ON i.author_id = u.id
	`, subjectID, userID, header.Filename, formatBytes(header.Size), ext, objectKey).Scan(
		&resp.ID, &resp.SubjectID, &resp.AuthorName, &resp.AuthorEmail, &resp.FileName, &resp.FileSize, &resp.FileExtension, &createdAt,
	)

	if err != nil {
		_ = h.Storage.Delete(ctx, objectKey)
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка сохранения записи о файле в БД"})
		return
	}

	resp.CreatedAt = createdAt.Format(time.RFC3339)
	resp.DownloadURL = fmt.Sprintf("/api/materials/%s/download", resp.ID)
	resp.Typos = make([]models.FeedbackEntry, 0)
	resp.Reports = make([]models.FeedbackEntry, 0)

	utils.WriteJSON(w, http.StatusCreated, resp)
}

// GET /api/materials/{id}/download — скачать реальный файл из MinIO
func (h *MaterialHandler) Download(w http.ResponseWriter, r *http.Request) {
	materialID := chi.URLParam(r, "id")
	ctx := context.Background()

	var fileName, storageKey string
	err := h.DB.QueryRow(ctx, `SELECT file_name, storage_key FROM materials WHERE id = $1`, materialID).Scan(&fileName, &storageKey)
	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Файл не найден"})
		return
	}

	obj, err := h.Storage.GetObject(ctx, storageKey)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка получения файла из хранилища"})
		return
	}
	defer obj.Close()

	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, fileName))
	w.Header().Set("Content-Type", "application/octet-stream")
	_, _ = io.Copy(w, obj)
}

// POST /api/materials/{id}/star — поставить или снять лайк
func (h *MaterialHandler) ToggleStar(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)
	materialID := chi.URLParam(r, "id")
	ctx := context.Background()

	var exists bool
	_ = h.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM material_stars WHERE user_id = $1 AND material_id = $2)`, userID, materialID).Scan(&exists)

	if exists {
		_, _ = h.DB.Exec(ctx, `DELETE FROM material_stars WHERE user_id = $1 AND material_id = $2`, userID, materialID)
	} else {
		_, _ = h.DB.Exec(ctx, `INSERT INTO material_stars (user_id, material_id) VALUES ($1, $2)`, userID, materialID)
	}

	var starsCount int
	_ = h.DB.QueryRow(ctx, `SELECT COUNT(*) FROM material_stars WHERE material_id = $1`, materialID).Scan(&starsCount)

	starRows, _ := h.DB.Query(ctx, `SELECT material_id FROM material_stars WHERE user_id = $1`, userID)
	starredIDs := make([]string, 0)
	if starRows != nil {
		defer starRows.Close()
		for starRows.Next() {
			var mid string
			if err := starRows.Scan(&mid); err == nil {
				starredIDs = append(starredIDs, mid)
			}
		}
	}

	utils.WriteJSON(w, http.StatusOK, map[string]any{
		"materialId": materialID,
		"starsCount": starsCount,
		"starredIds": starredIDs,
	})
}

// POST /api/materials/{id}/feedback/{type} — добавить опечатку ('typo') или жалобу ('report')
func (h *MaterialHandler) AddFeedback(w http.ResponseWriter, r *http.Request) {
	materialID := chi.URLParam(r, "id")
	fbType := chi.URLParam(r, "type")
	if fbType != "typo" && fbType != "report" {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Неверный тип обращения"})
		return
	}

	var req models.FeedbackRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Text) == "" {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Текст сообщения не может быть пустым"})
		return
	}

	authorName := strings.TrimSpace(req.AuthorName)
	if authorName == "" {
		authorName = "Гость"
	}

	ctx := context.Background()
	var isDuplicate bool
	_ = h.DB.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM material_feedback 
			WHERE material_id = $1 AND type = $2 AND LOWER(TRIM(text)) = LOWER(TRIM($3))
		)
	`, materialID, fbType, req.Text).Scan(&isDuplicate)

	if isDuplicate {
		//log.Printf("[ERROR] SubjectHandler.Create: %v\n", err)
		utils.WriteJSON(w, http.StatusConflict, map[string]string{"error": "Такое сообщение уже было отправлено ранее"})
		return
	}

	var entry models.FeedbackEntry
	var createdAt time.Time
	err := h.DB.QueryRow(ctx, `
		INSERT INTO material_feedback (material_id, author_name, type, text)
		VALUES ($1, $2, $3, $4)
		RETURNING id, author_name, text, created_at
	`, materialID, authorName, fbType, strings.TrimSpace(req.Text)).Scan(
		&entry.ID, &entry.AuthorName, &entry.Text, &createdAt,
	)

	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка сохранения отзыва"})
		return
	}

	// Фоново отправляем пуш-уведомление в Telegram автору файла, если его аккаунт привязан
	var authorChatID *int64
	var fileName string
	_ = h.DB.QueryRow(ctx, `
		SELECT u.telegram_chat_id, m.file_name
		FROM materials m
		JOIN users u ON m.author_id = u.id
		WHERE m.id = $1
	`, materialID).Scan(&authorChatID, &fileName)

	if authorChatID != nil {
		label := "✏️ <b>Новая опечатка</b>"
		if fbType == "report" {
			label = "🚩 <b>Новая жалоба</b>"
		}
		msg := fmt.Sprintf("%s в файле <code>%s</code> от <b>%s</b>:\n«%s»", label, fileName, authorName, strings.TrimSpace(req.Text))
		go utils.SendTelegramMessage(h.BotToken, *authorChatID, msg)
	}

	entry.CreatedAt = createdAt.Format(time.RFC3339)
	utils.WriteJSON(w, http.StatusCreated, entry)
}

// DELETE /api/materials/{id} — удалить файл из MinIO и БД (только автор)
func (h *MaterialHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)
	materialID := chi.URLParam(r, "id")
	ctx := context.Background()

	var authorID int
	var storageKey string
	err := h.DB.QueryRow(ctx, `SELECT author_id, storage_key FROM materials WHERE id = $1`, materialID).Scan(&authorID, &storageKey)
	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Материал не найден"})
		return
	}
	if authorID != userID {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "Удалять файл может только его автор"})
		return
	}

	_ = h.Storage.Delete(ctx, storageKey)
	_, err = h.DB.Exec(ctx, `DELETE FROM materials WHERE id = $1`, materialID)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка удаления записи из БД"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, map[string]string{"deletedId": materialID})
}
