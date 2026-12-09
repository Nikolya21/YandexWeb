package handlers

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"

	"yandexWeb/middleware"
	"yandexWeb/models"
	"yandexWeb/utils"

	"github.com/jackc/pgx/v5/pgxpool"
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
	DB        *pgxpool.Pool
	JWTSecret []byte
}

func NewAuthHandler(db *pgxpool.Pool, jwtSecret []byte) *AuthHandler {
	return &AuthHandler{DB: db, JWTSecret: jwtSecret}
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

	var userID int
	err = h.DB.QueryRow(
		context.Background(),
		`INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id`,
		req.Username, req.Email, string(hashedPassword),
	).Scan(&userID)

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
		User: models.UserInfo{
			ID:       userID,
			Username: req.Username,
			Email:    req.Email,
		},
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

	var user models.UserInfo
	var passwordHash string
	var faculty *string
	var bio *string

	err := h.DB.QueryRow(
		context.Background(),
		`SELECT id, username, email, password_hash, course, faculty, bio FROM users WHERE email = $1`,
		req.Email,
	).Scan(&user.ID, &user.Username, &user.Email, &passwordHash, &user.Course, &faculty, &bio)

	if err != nil {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Аккаунт с такой почтой не найден"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password)); err != nil {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Неверный пароль"})
		return
	}

	if faculty != nil {
		user.Faculty = *faculty
	}
	if bio != nil {
		user.Bio = *bio
	}

	token, err := utils.GenerateJWT(user.ID, user.Email, h.JWTSecret)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка генерации токена"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, models.AuthResponse{
		Token: token,
		User:  user,
	})
}

// GET /api/profile — получить данные профиля, общую сумму звезд и отзывы на материалы автора
func (h *AuthHandler) GetProfile(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)
	ctx := context.Background()

	var user models.UserInfo
	var faculty, bio *string
	err := h.DB.QueryRow(ctx, `
		SELECT id, username, email, course, faculty, bio
		FROM users WHERE id = $1
	`, userID).Scan(&user.ID, &user.Username, &user.Email, &user.Course, &faculty, &bio)

	if err != nil {
		utils.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "Пользователь не найден"})
		return
	}
	if faculty != nil {
		user.Faculty = *faculty
	}
	if bio != nil {
		user.Bio = *bio
	}

	var totalStars int
	_ = h.DB.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM material_stars ms
		JOIN materials m ON ms.material_id = m.id
		WHERE m.author_id = $1
	`, userID).Scan(&totalStars)

	reviews := make([]models.ProfileReview, 0)
	rows, err := h.DB.Query(ctx, `
		SELECT mf.id::text, m.file_name, mf.type, mf.author_name, mf.text, mf.created_at
		FROM material_feedback mf
		JOIN materials m ON mf.material_id = m.id
		WHERE m.author_id = $1
		ORDER BY mf.created_at DESC
	`, userID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var rev models.ProfileReview
			var createdAt time.Time
			if err := rows.Scan(&rev.ID, &rev.MaterialName, &rev.Type, &rev.AuthorName, &rev.Text, &createdAt); err == nil {
				rev.CreatedAt = createdAt.Format(time.RFC3339)
				reviews = append(reviews, rev)
			}
		}
	}

	utils.WriteJSON(w, http.StatusOK, models.ProfileResponse{
		User:       user,
		TotalStars: totalStars,
		Reviews:    reviews,
	})
}

// PATCH /api/profile — транзакционно обновить имя, курс, факультет и "о себе"
func (h *AuthHandler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	userID := r.Context().Value(middleware.UserIDKey).(int)
	ctx := context.Background()

	var req models.UpdateProfileRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный формат данных"})
		return
	}

	tx, err := h.DB.Begin(ctx)
	if err != nil {
		log.Println("Ошибка UpdateProfile:", err)
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка старта транзакции"})
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Валидация факультета (если передан)
	facultyTrimmed := strings.TrimSpace(req.Faculty)
	if facultyTrimmed != "" {
		// Ищем точное совпадение без учета регистра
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

	var updated models.UserInfo
	var resFaculty, resBio *string
	err = tx.QueryRow(ctx, `
		UPDATE users
		SET username = COALESCE(NULLIF($1, ''), username),
		    course   = COALESCE($2, course),
		    faculty  = COALESCE(NULLIF($3, ''), faculty),
		    bio      = $4
		WHERE id = $5
		RETURNING id, username, email, course, faculty, bio
	`, usernameTrimmed, req.Course, facultyTrimmed, strings.TrimSpace(req.Bio), userID).Scan(
		&updated.ID, &updated.Username, &updated.Email, &updated.Course, &resFaculty, &resBio,
	)

	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка обновления профиля"})
		return
	}
	if resFaculty != nil {
		updated.Faculty = *resFaculty
	}
	if resBio != nil {
		updated.Bio = *resBio
	}

	if err := tx.Commit(ctx); err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка фиксации транзакции"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, updated)
}
