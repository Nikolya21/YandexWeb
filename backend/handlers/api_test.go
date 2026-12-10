package handlers_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"yandexWeb/handlers"
	authmw "yandexWeb/middleware"
	"yandexWeb/models"
	"yandexWeb/repository"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
)

func setupTestRouter(t *testing.T) (*chi.Mux, *pgxpool.Pool) {
	_ = godotenv.Load("../.env", "../../.env")
	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		dbURL = "postgres://campus_admin:super_secret_password@localhost:5432/campusnode?sslmode=disable"
	}

	pool, err := pgxpool.New(context.Background(), dbURL)
	if err != nil || pool.Ping(context.Background()) != nil {
		t.Skip("PostgreSQL недоступен для интеграционного теста")
	}

	secret := []byte("test_secret_2026")
	userRepo := repository.NewUserRepository(pool)
	subjectRepo := repository.NewSubjectRepository(pool)

	authH := handlers.NewAuthHandler(userRepo, secret)
	subjH := handlers.NewSubjectHandler(subjectRepo)

	r := chi.NewRouter()
	r.Route("/api", func(r chi.Router) {
		r.Post("/register", authH.Register)
		r.Post("/login", authH.Login)
		r.Get("/subjects", subjH.GetAll)
		r.Get("/leaderboard", authH.GetLeaderboard)

		r.Group(func(r chi.Router) {
			r.Use(authmw.AuthRequired(secret))
			r.Get("/profile", authH.GetProfile)
			r.Patch("/profile", authH.UpdateProfile)
			r.Post("/subjects", subjH.Create)
			r.Patch("/subjects/{id}", subjH.Update)
			r.Delete("/subjects/{id}", subjH.Delete)
		})
	})

	return r, pool
}

func TestValidationUnitCases(t *testing.T) {
	r, pool := setupTestRouter(t)
	defer pool.Close()

	t.Run("Регистрация с не-физтеховской почтой отклоняется (400)", func(t *testing.T) {
		body := `{"username":"Иван","email":"ivan@gmail.com","password":"password123"}`
		req := httptest.NewRequest(http.MethodPost, "/api/register", bytes.NewBufferString(body))
		rr := httptest.NewRecorder()
		r.ServeHTTP(rr, req)

		if rr.Code != http.StatusBadRequest {
			t.Errorf("ожидался код 400, получен %d", rr.Code)
		}
	})

	t.Run("Регистрация с коротким паролем отклоняется (400)", func(t *testing.T) {
		body := `{"username":"Иван","email":"ivan@phystech.edu","password":"123"}`
		req := httptest.NewRequest(http.MethodPost, "/api/register", bytes.NewBufferString(body))
		rr := httptest.NewRecorder()
		r.ServeHTTP(rr, req)

		if rr.Code != http.StatusBadRequest {
			t.Errorf("ожидался код 400, получен %d", rr.Code)
		}
	})
}

func TestFullBackendCRUDLifecycle(t *testing.T) {
	r, pool := setupTestRouter(t)
	defer pool.Close()

	testEmail := fmt.Sprintf("autotest_%d@phystech.edu", time.Now().UnixNano())
	defer func() {
		_, _ = pool.Exec(context.Background(), `DELETE FROM users WHERE email = $1`, testEmail)
	}()

	// 1. POST /api/register
	regBody := fmt.Sprintf(`{"username":"Тест Студент","email":"%s","password":"secretPassword"}`, testEmail)
	req := httptest.NewRequest(http.MethodPost, "/api/register", bytes.NewBufferString(regBody))
	rr := httptest.NewRecorder()
	r.ServeHTTP(rr, req)

	if rr.Code != http.StatusCreated {
		t.Fatalf("ожидался 201 при регистрации, получен %d: %s", rr.Code, rr.Body.String())
	}

	var authResp models.AuthResponse
	_ = json.Unmarshal(rr.Body.Bytes(), &authResp)
	token := authResp.Token

	// 2. PATCH /api/profile (неверный факультет -> 400)
	badProfile := `{"course":2,"faculty":"МГУ"}`
	req = httptest.NewRequest(http.MethodPatch, "/api/profile", bytes.NewBufferString(badProfile))
	req.Header.Set("Authorization", "Bearer "+token)
	rr = httptest.NewRecorder()
	r.ServeHTTP(rr, req)
	if rr.Code != http.StatusBadRequest {
		t.Errorf("ожидался 400 для неверного факультета, получен %d", rr.Code)
	}

	// 3. PATCH /api/profile (валидные курс и факультет + новое имя -> 200)
	goodProfile := `{"username":"Обновлённый Студент","course":2,"faculty":"ВШПИ","bio":"Люблю алгоритмы"}`
	req = httptest.NewRequest(http.MethodPatch, "/api/profile", bytes.NewBufferString(goodProfile))
	req.Header.Set("Authorization", "Bearer "+token)
	rr = httptest.NewRecorder()
	r.ServeHTTP(rr, req)
	if rr.Code != http.StatusOK {
		t.Fatalf("ожидался 200 при обновлении профиля, получен %d: %s", rr.Code, rr.Body.String())
	}

	// 4. POST /api/subjects (чужой курс -> 403 Forbidden)
	wrongSubj := `{"faculty":"ФПМИ","course":"4 курс","name":"Матан","goal":"Экзамен"}`
	req = httptest.NewRequest(http.MethodPost, "/api/subjects", bytes.NewBufferString(wrongSubj))
	req.Header.Set("Authorization", "Bearer "+token)
	rr = httptest.NewRecorder()
	r.ServeHTTP(rr, req)
	if rr.Code != http.StatusForbidden {
		t.Errorf("ожидался 403 при попытке создать папку на чужом курсе, получен %d", rr.Code)
	}

	// 5. POST /api/subjects (свой факультет ВШПИ и 2 курс -> 201 Created)
	okSubj := `{"faculty":"ВШПИ","course":"2 курс","name":"Алгоритмы и структуры данных","goal":"Семинары"}`
	req = httptest.NewRequest(http.MethodPost, "/api/subjects", bytes.NewBufferString(okSubj))
	req.Header.Set("Authorization", "Bearer "+token)
	rr = httptest.NewRecorder()
	r.ServeHTTP(rr, req)
	if rr.Code != http.StatusCreated {
		t.Fatalf("ожидался 201 при создании папки, получен %d: %s", rr.Code, rr.Body.String())
	}

	var createdSubj models.SubjectResponse
	_ = json.Unmarshal(rr.Body.Bytes(), &createdSubj)

	// 6. GET /api/leaderboard -> 200
	req = httptest.NewRequest(http.MethodGet, "/api/leaderboard", nil)
	rr = httptest.NewRecorder()
	r.ServeHTTP(rr, req)
	if rr.Code != http.StatusOK {
		t.Errorf("ожидался 200 для таблицы лидеров, получен %d", rr.Code)
	}

	// 7. DELETE /api/subjects/{id} -> 200
	req = httptest.NewRequest(http.MethodDelete, "/api/subjects/"+createdSubj.ID, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	rr = httptest.NewRecorder()
	r.ServeHTTP(rr, req)
	if rr.Code != http.StatusOK {
		t.Errorf("ожидался 200 при удалении папки, получен %d", rr.Code)
	}
}
