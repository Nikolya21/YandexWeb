package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"yandexWeb/middleware"
	"yandexWeb/models"
	"yandexWeb/repository"
	"yandexWeb/utils"

	"github.com/prometheus/client_golang/prometheus"
	"golang.org/x/crypto/bcrypt"
)

var allowedFaculties = map[string]bool{
	"ВШПИ": true, "ФПМИ": true, "ФРКТ": true, "ФЭФМ": true,
	"ЛФИ": true, "ВШБТ": true, "ФАКТ": true, "ПИШ ФАЛТ": true, "КНТ": true,
}

var registeredUsersCounter = prometheus.NewCounter(prometheus.CounterOpts{
	Name: "campusnode_registered_users_total",
	Help: "Total number of registered users in CampusNode",
})

func init() {
	prometheus.MustRegister(registeredUsersCounter)
}

type AuthHandler struct {
	Repo      *repository.UserRepository
	JWTSecret []byte
}

func NewAuthHandler(repo *repository.UserRepository, jwtSecret []byte) *AuthHandler {
	return &AuthHandler{Repo: repo, JWTSecret: jwtSecret}
}

func isPhystechEmail(email string) bool {
	return strings.HasSuffix(email, "@phystech.edu") && len(email) > len("@phystech.edu")
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req models.RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный формат данных"})
		return
	}

	req.Username = strings.TrimSpace(req.Username)
	req.Email = strings.TrimSpace(strings.ToLower(req.Email))

	if !isPhystechEmail(req.Email) {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Регистрация доступна только с почтой @phystech.edu"})
		return
	}
	if len(req.Username) < 2 || len(req.Password) < 6 {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Имя должно быть от 2 символов, а пароль — от 6"})
		return
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка шифрования пароля"})
		return
	}

	userID, err := h.Repo.CreateUser(context.Background(), req.Username, req.Email, string(hashedPassword))
	if err != nil {
		if strings.Contains(err.Error(), "unique") {
			utils.WriteJSON(w, http.StatusConflict, map[string]string{"error": "Аккаунт с такой почтой уже зарегистрирован"})
			return
		}
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка сохранения в базу данных"})
		return
	}

	registeredUsersCounter.Inc()

	token, err := utils.GenerateJWT(userID, req.Email, h.JWTSecret)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка генерации токена"})
		return
	}

	utils.WriteJSON(w, http.StatusCreated, models.AuthResponse{
		Token: token,
		User:  models.UserInfo{ID: userID, Username: req.Username, Email: req.Email},
	})
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный формат данных"})
		return
	}

	req.Email = strings.TrimSpace(strings.ToLower(req.Email))
	if !isPhystechEmail(req.Email) {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Вход разрешен только по физтеховской почте @phystech.edu"})
		return
	}

	user, passwordHash, err := h.Repo.GetByEmail(context.Background(), req.Email)
	if err != nil {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Аккаунт с такой почтой не найден"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password)); err != nil {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Неверный пароль"})
		return
	}

	token, err := utils.GenerateJWT(user.ID, user.Email, h.JWTSecret)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка генерации токена"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, models.AuthResponse{Token: token, User: user})
}

func (h *AuthHandler) GetProfile(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value(middleware.UserIDKey).(int)
	if !ok {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Требуется авторизация"})
		return
	}

	profile, err := h.Repo.GetProfileData(context.Background(), userID)
	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Пользователь не найден"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, profile)
}

func (h *AuthHandler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value(middleware.UserIDKey).(int)
	if !ok {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Требуется авторизация"})
		return
	}

	var req models.UpdateProfileRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный формат данных"})
		return
	}

	facultyTrimmed := strings.TrimSpace(req.Faculty)
	if facultyTrimmed != "" {
		matchedFaculty := ""
		for valid := range allowedFaculties {
			if strings.EqualFold(valid, facultyTrimmed) {
				matchedFaculty = valid
				break
			}
		}
		if matchedFaculty == "" {
			utils.WriteJSON(w, http.StatusBadRequest, map[string]string{
				"error": "Факультет не найден. Доступные: ВШПИ, ФПМИ, ФРКТ, ФЭФМ, ЛФИ, ВШБТ, ФАКТ, ПИШ ФАЛТ, КНТ",
			})
			return
		}
		facultyTrimmed = matchedFaculty
	}

	if req.Course != nil && (*req.Course < 1 || *req.Course > 6) {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Курс должен быть числом от 1 до 6"})
		return
	}

	usernameTrimmed := strings.TrimSpace(req.Username)
	if req.Username != "" && len(usernameTrimmed) < 2 {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Имя должно содержать минимум 2 символа"})
		return
	}

	updated, err := h.Repo.UpdateProfileTx(context.Background(), userID, usernameTrimmed, req.Course, facultyTrimmed, req.Bio)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка обновления профиля"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, updated)
}

func (h *AuthHandler) GetLeaderboard(w http.ResponseWriter, r *http.Request) {
	list, err := h.Repo.GetLeaderboard(context.Background())
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка загрузки рейтинга"})
		return
	}
	utils.WriteJSON(w, http.StatusOK, list)
}
