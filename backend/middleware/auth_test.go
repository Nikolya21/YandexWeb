package middleware_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"yandexWeb/middleware"
	"yandexWeb/utils"
)

func TestAuthRequiredMiddleware(t *testing.T) {
	secret := []byte("test_jwt_secret_key")

	protectedHandler := middleware.AuthRequired(secret)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		uid, ok := r.Context().Value(middleware.UserIDKey).(int)
		if !ok || uid != 42 {
			t.Fatalf("ожидался userID=42 в контексте, получено: %v", uid)
		}
		w.WriteHeader(http.StatusOK)
	}))

	t.Run("Без токена возвращает 401", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/profile", nil)
		rr := httptest.NewRecorder()
		protectedHandler.ServeHTTP(rr, req)

		if rr.Code != http.StatusUnauthorized {
			t.Errorf("ожидался статус 401, получен %d", rr.Code)
		}
	})

	t.Run("Невалидный токен возвращает 401", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/profile", nil)
		req.Header.Set("Authorization", "Bearer invalid.token.here")
		rr := httptest.NewRecorder()
		protectedHandler.ServeHTTP(rr, req)

		if rr.Code != http.StatusUnauthorized {
			t.Errorf("ожидался статус 401, получен %d", rr.Code)
		}
	})

	t.Run("Валидный JWT пропускает запрос и кладет userID в контекст", func(t *testing.T) {
		token, err := utils.GenerateJWT(42, "student@phystech.edu", secret)
		if err != nil {
			t.Fatalf("ошибка генерации JWT: %v", err)
		}

		req := httptest.NewRequest(http.MethodGet, "/api/profile", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rr := httptest.NewRecorder()
		protectedHandler.ServeHTTP(rr, req)

		if rr.Code != http.StatusOK {
			t.Errorf("ожидался статус 200, получен %d", rr.Code)
		}
	})
}
