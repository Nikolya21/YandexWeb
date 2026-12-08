package config

import (
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Port                string
	DatabaseURL         string
	JWTSecret           []byte
	CORSOrigins         []string
	MinioEndpoint       string
	MinioAccessKey      string
	MinioSecretKey      string
	MinioBucket         string
	TelegramBotToken    string
	TelegramBotUsername string
	BotAPISecret        string
}

func Load() *Config {
	_ = godotenv.Load(".env", "../.env")

	getEnv := func(key, fallback string) string {
		if val := os.Getenv(key); val != "" {
			return val
		}
		return fallback
	}

	return &Config{
		Port:                getEnv("PORT", "8080"),
		DatabaseURL:         getEnv("DATABASE_URL", "postgres://campus_admin:super_secret_password@localhost:5432/campusnode?sslmode=disable"),
		JWTSecret:           []byte(getEnv("JWT_SECRET", "default_dev_secret")),
		CORSOrigins:         strings.Split(getEnv("CORS_ORIGINS", "http://localhost:5173"), ","),
		MinioEndpoint:       getEnv("MINIO_ENDPOINT", "localhost:9000"),
		MinioAccessKey:      getEnv("MINIO_ACCESS_KEY", "minio_admin"),
		MinioSecretKey:      getEnv("MINIO_SECRET_KEY", "minio_secret_password"),
		MinioBucket:         getEnv("MINIO_BUCKET", "campusnode-files"),
		TelegramBotToken:    getEnv("TELEGRAM_BOT_TOKEN", ""),
		TelegramBotUsername: getEnv("TELEGRAM_BOT_USERNAME", "campusnode_bot"),
		BotAPISecret:        getEnv("BOT_API_SECRET", "super_secret_bot_bridge_key_2026"),
	}
}
