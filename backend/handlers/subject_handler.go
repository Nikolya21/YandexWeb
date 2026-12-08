package handlers

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strings"

	"yandexWeb/middleware"
	"yandexWeb/models"
	"yandexWeb/utils"

	"github.com/go-chi/chi"
	"github.com/jackc/pgx/v5/pgxpool"
)

type SubjectHandler struct {
	DB *pgxpool.Pool
}

func NewSubjectHandler(db *pgxpool.Pool) *SubjectHandler {
	return &SubjectHandler{DB: db}
}

func (h *SubjectHandler) GetAll(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(context.Background(), `
		SELECT s.id::text, s.faculty, s.course, s.name, s.goal, u.username, u.email
		FROM subjects s
		JOIN users u ON s.author_id = u.id
		ORDER BY s.created_at DESC
	`)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка загрузки предметов"})
		return
	}
	defer rows.Close()

	subjects := make([]models.SubjectResponse, 0)
	for rows.Next() {
		var item models.SubjectResponse
		if err := rows.Scan(&item.ID, &item.Faculty, &item.Course, &item.Name, &item.Goal, &item.AuthorName, &item.AuthorEmail); err != nil {
			utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка чтения данных из БД"})
			return
		}
		subjects = append(subjects, item)
	}
	log.Println("Ошибка Create subject:", err)
	utils.WriteJSON(w, http.StatusOK, subjects)
}

func (h *SubjectHandler) Create(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)

	var req models.CreateSubjectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный формат данных"})
		return
	}

	req.Faculty = strings.TrimSpace(req.Faculty)
	req.Course = strings.TrimSpace(req.Course)
	req.Name = strings.TrimSpace(req.Name)
	req.Goal = strings.TrimSpace(req.Goal)

	if req.Faculty == "" || req.Course == "" || req.Name == "" || req.Goal == "" {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Заполните все поля предмета"})
		return
	}

	var resp models.SubjectResponse
	err := h.DB.QueryRow(context.Background(), `
		WITH inserted AS (
			INSERT INTO subjects (faculty, course, name, goal, author_id)
			VALUES ($1, $2, $3, $4, $5)
			RETURNING id, faculty, course, name, goal, author_id
		)
		SELECT i.id::text, i.faculty, i.course, i.name, i.goal, u.username, u.email
		FROM inserted i
		JOIN users u ON i.author_id = u.id
	`, req.Faculty, req.Course, req.Name, req.Goal, userID).Scan(
		&resp.ID, &resp.Faculty, &resp.Course, &resp.Name, &resp.Goal, &resp.AuthorName, &resp.AuthorEmail,
	)

	if err != nil {
		if strings.Contains(err.Error(), "unique") {
			log.Printf("[ERROR] SubjectHandler.Create: %v\n", err)
			utils.WriteJSON(w, http.StatusConflict, map[string]string{"error": "Папка «" + req.Name + "» уже существует на этом курсе"})
			return
		}
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка при создании предмета"})
		return
	}
	log.Println("Ошибка Create subject:", err)
	utils.WriteJSON(w, http.StatusCreated, resp)
}

func (h *SubjectHandler) Update(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)
	subjectID := chi.URLParam(r, "id")

	var req models.UpdateSubjectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный формат данных"})
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	req.Goal = strings.TrimSpace(req.Goal)
	if req.Name == "" && req.Goal == "" {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Укажите новое название или цель"})
		return
	}

	var authorID int
	err := h.DB.QueryRow(context.Background(), `SELECT author_id FROM subjects WHERE id = $1`, subjectID).Scan(&authorID)
	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Папка предмета не найдена"})
		return
	}
	if authorID != userID {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "Редактировать папку может только её автор"})
		return
	}

	var resp models.SubjectResponse
	err = h.DB.QueryRow(context.Background(), `
		WITH updated AS (
			UPDATE subjects
			SET name = COALESCE(NULLIF($1, ''), name),
			    goal = COALESCE(NULLIF($2, ''), goal)
			WHERE id = $3
			RETURNING id, faculty, course, name, goal, author_id
		)
		SELECT up.id::text, up.faculty, up.course, up.name, up.goal, u.username, u.email
		FROM updated up
		JOIN users u ON up.author_id = u.id
	`, req.Name, req.Goal, subjectID).Scan(
		&resp.ID, &resp.Faculty, &resp.Course, &resp.Name, &resp.Goal, &resp.AuthorName, &resp.AuthorEmail,
	)

	if err != nil {
		if strings.Contains(err.Error(), "unique") {
			log.Printf("[ERROR] SubjectHandler.Create: %v\n", err)
			utils.WriteJSON(w, http.StatusConflict, map[string]string{"error": "Предмет с таким названием уже есть на этом курсе"})
			return
		}
		log.Println("Ошибка Create subject:", err)
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка обновления предмета"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, resp)
}

func (h *SubjectHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)
	subjectID := chi.URLParam(r, "id")

	var authorID int
	err := h.DB.QueryRow(context.Background(), `SELECT author_id FROM subjects WHERE id = $1`, subjectID).Scan(&authorID)
	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Папка предмета не найдена"})
		return
	}
	if authorID != userID {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "Удалять папку может только её автор"})
		return
	}

	_, err = h.DB.Exec(context.Background(), `DELETE FROM subjects WHERE id = $1`, subjectID)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка при удалении предмета"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, map[string]string{"deletedId": subjectID})
}
