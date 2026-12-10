package main

import (
	"context"
	"log"
	"net/http"

	"yandexWeb/config"
	"yandexWeb/handlers"
	authmw "yandexWeb/middleware"
	"yandexWeb/repository"
	"yandexWeb/storage"
	"yandexWeb/utils"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

func main() {
	cfg := config.Load()

	pool, err := pgxpool.New(context.Background(), cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("Не удалось подключиться к PostgreSQL: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(context.Background()); err != nil {
		log.Fatalf("База данных недоступна: %v", err)
	}
	log.Println("Успешное подключение к PostgreSQL!")

	// Инициализируем подключение к MinIO (автоматически создаст бакет, если его нет)
	fileStorage, err := storage.NewFileStorage(
		cfg.MinioEndpoint,
		cfg.MinioAccessKey,
		cfg.MinioSecretKey,
		cfg.MinioBucket,
	)
	if err != nil {
		log.Fatalf("Не удалось подключиться к MinIO: %v", err)
	}
	log.Println("Успешное подключение к MinIO!")

	// Инициализируем слой репозиториев (работа с PostgreSQL)
	userRepo := repository.NewUserRepository(pool)
	subjectRepo := repository.NewSubjectRepository(pool)

	// Инициализируем слой HTTP-обработчиков (валидация и бизнес-логика)
	authHandler := handlers.NewAuthHandler(userRepo, cfg.JWTSecret)
	subjectHandler := handlers.NewSubjectHandler(subjectRepo)
	materialHandler := handlers.NewMaterialHandler(pool, fileStorage, cfg.JWTSecret, cfg.TelegramBotToken)
	botHandler := handlers.NewBotHandler(pool, fileStorage, cfg.TelegramBotUsername, cfg.BotAPISecret)

	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.CORSOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: true,
	}))

	// Корневой health-check эндпоинт для проверки доступности сервера
	r.Get("/", func(w http.ResponseWriter, r *http.Request) {
		utils.WriteJSON(w, http.StatusOK, map[string]string{
			"status":  "ok",
			"service": "CampusNode API",
		})
	})

	r.Handle("/metrics", promhttp.Handler())

	r.Route("/api", func(r chi.Router) {
		// Публичные маршруты
		r.Post("/register", authHandler.Register)
		r.Post("/login", authHandler.Login)
		r.Get("/subjects", subjectHandler.GetAll)
		r.Get("/materials", materialHandler.GetAll)
		r.Get("/materials/{id}/download", materialHandler.Download)
		r.Post("/materials/{id}/feedback/{type}", materialHandler.AddFeedback)
		r.Get("/leaderboard", authHandler.GetLeaderboard)

		// Защищенные маршруты (требуют JWT-токен)
		r.Group(func(r chi.Router) {
			r.Use(authmw.AuthRequired(cfg.JWTSecret))

			r.Get("/profile", authHandler.GetProfile)
			r.Patch("/profile", authHandler.UpdateProfile)

			r.Post("/subjects", subjectHandler.Create)
			r.Patch("/subjects/{id}", subjectHandler.Update)
			r.Delete("/subjects/{id}", subjectHandler.Delete)

			r.Post("/materials", materialHandler.Upload)
			r.Post("/materials/{id}/star", materialHandler.ToggleStar)
			r.Delete("/materials/{id}", materialHandler.Delete)

			r.Post("/auth/telegram-link", botHandler.GenerateLinkCode)
		})

		// Внутренние маршруты для Python-бота
		r.Route("/bot", func(r chi.Router) {
			r.Use(botHandler.BotAuthRequired)
			r.Post("/link", botHandler.LinkAccount)
			r.Get("/users/{chatId}/subjects", botHandler.GetUserSubjects)
			r.Post("/upload", botHandler.UploadFromBot)
		})
	})

	log.Printf("Go-сервер запущен на http://localhost:%s\n", cfg.Port)
	if err := http.ListenAndServe(":"+cfg.Port, r); err != nil {
		log.Fatal(err)
	}
}
