package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"yandexWeb/middleware"
	"yandexWeb/models"
	"yandexWeb/repository"
	"yandexWeb/utils"

	"github.com/go-chi/chi/v5"
)

type SubjectHandler struct {
	Repo *repository.SubjectRepository
}

func NewSubjectHandler(repo *repository.SubjectRepository) *SubjectHandler {
	return &SubjectHandler{Repo: repo}
}

func (h *SubjectHandler) GetAll(w http.ResponseWriter, r *http.Request) {
	subjects, err := h.Repo.GetAll(context.Background())
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка загрузки предметов"})
		return
	}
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

	ctx := context.Background()
	userFaculty, userCourse, err := h.Repo.GetUserStudyInfo(ctx, userID)
	if err != nil {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Пользователь не найден"})
		return
	}
	if userFaculty == nil || userCourse == nil || *userFaculty == "" {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "Сначала укажите свой факультет и курс в профиле"})
		return
	}

	expectedCourseStr := fmt.Sprintf("%d курс", *userCourse)
	if !strings.EqualFold(*userFaculty, req.Faculty) || expectedCourseStr != req.Course {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{
			"error": fmt.Sprintf("Вы можете создавать материалы только для своего факультета (%s) и курса (%s)", *userFaculty, expectedCourseStr),
		})
		return
	}

	resp, err := h.Repo.Create(ctx, req.Faculty, req.Course, req.Name, req.Goal, userID)
	if err != nil {
		if strings.Contains(err.Error(), "unique") {
			utils.WriteJSON(w, http.StatusConflict, map[string]string{"error": "Папка «" + req.Name + "» уже существует на этом курсе"})
			return
		}
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка при создании предмета"})
		return
	}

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

	ctx := context.Background()
	authorID, err := h.Repo.GetAuthorID(ctx, subjectID)
	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Предмет не найден"})
		return
	}
	if authorID != userID {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "Редактировать папку может только её автор"})
		return
	}

	resp, err := h.Repo.Update(ctx, subjectID, strings.TrimSpace(req.Name), strings.TrimSpace(req.Goal))
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка обновления предмета"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, resp)
}

func (h *SubjectHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)
	subjectID := chi.URLParam(r, "id")
	ctx := context.Background()

	authorID, err := h.Repo.GetAuthorID(ctx, subjectID)
	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Предмет не найден"})
		return
	}
	if authorID != userID {
		utils.WriteJSON(w, http.StatusForbidden, map[string]string{"error": "Удалять папку может только её автор"})
		return
	}

	if err := h.Repo.Delete(ctx, subjectID); err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка удаления предмета"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, map[string]string{"deletedId": subjectID})
}
