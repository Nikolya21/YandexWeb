package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"yandexWeb/models"
	"yandexWeb/utils"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus"
	"golang.org/x/crypto/bcrypt"
)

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
	return &AuthHandler{
		DB:        db,
		JWTSecret: jwtSecret,
	}
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req models.RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректный формат данных"})
		return
	}

	req.Username = strings.TrimSpace(req.Username)
	req.Email = strings.TrimSpace(strings.ToLower(req.Email))

	if len(req.Username) < 2 || !strings.Contains(req.Email, "@") || len(req.Password) < 6 {
		utils.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "Проверьте корректность имени, почты и пароля"})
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

	var userID int
	var username, passwordHash string

	err := h.DB.QueryRow(
		context.Background(),
		`SELECT id, username, password_hash FROM users WHERE email = $1`,
		req.Email,
	).Scan(&userID, &username, &passwordHash)

	if err != nil {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Аккаунт с такой почтой не найден"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password)); err != nil {
		utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Неверный пароль"})
		return
	}

	token, err := utils.GenerateJWT(userID, req.Email, h.JWTSecret)
	if err != nil {
		utils.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "Ошибка генерации токена"})
		return
	}

	utils.WriteJSON(w, http.StatusOK, models.AuthResponse{
		Token: token,
		User: models.UserInfo{
			ID:       userID,
			Username: username,
			Email:    req.Email,
		},
	})
}
