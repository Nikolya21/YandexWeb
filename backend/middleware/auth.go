package middleware

import (
	"context"
	"net/http"
	"strings"

	"yandexWeb/utils"

	"github.com/golang-jwt/jwt/v5"
)

type contextKey string

const UserIDKey contextKey = "user_id"

func AuthRequired(jwtSecret []byte) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
				utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Требуется авторизация"})
				return
			}

			tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
			token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (any, error) {
				if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
					return nil, jwt.ErrSignatureInvalid
				}
				return jwtSecret, nil
			})

			if err != nil || !token.Valid {
				utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Недействительный или просроченный токен"})
				return
			}

			claims, ok := token.Claims.(jwt.MapClaims)
			if !ok {
				utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Ошибка чтения данных токена"})
				return
			}

			userIDFloat, ok := claims["user_id"].(float64)
			if !ok {
				utils.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "Некорректный ID пользователя в токене"})
				return
			}

			ctx := context.WithValue(r.Context(), UserIDKey, int(userIDFloat))
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}
